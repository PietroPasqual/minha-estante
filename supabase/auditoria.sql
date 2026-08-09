-- ============================================================
--  Auditoria de acesso — quem alcança o quê
--
--  NÃO MUDA NADA. São quatro consultas de leitura; dá para rodar a
--  qualquer hora, com o app no ar, sem risco.
--
--  ---------- para que serve ----------
--  O app cresceu por partes, e cada `.sql` desta pasta abriu ou fechou
--  alguma coisa. O risco não é uma política errada — é uma política
--  ESQUECIDA: tabela nova sem RLS, função `security definer` que nasceu
--  aberta ao visitante, coluna privada num `select` público.
--
--  Nada disso aparece usando o app. Aparece aqui.
--
--  ---------- a armadilha que já mordeu este repositório ----------
--  `revoke ... from public` NÃO fecha o `anon`. O Supabase concede
--  EXECUTE diretamente ao papel `anon`, não através do PUBLIC — então
--  revogar do PUBLIC deixa a porta aberta e dá a sensação de ter
--  fechado. Foi corrigido no supabase/fechar-anon.sql, e é justamente o
--  tipo de coisa que o relatório 2 mostra.
--
--  ---------- como ler ----------
--  Cada consulta abaixo diz, na frente, o que é ESPERADO. Se todas as
--  linhas baterem com o esperado, não há nada a fazer.
-- ============================================================


-- ------------------------------------------------------------
-- 1) Tabelas sem RLS, ou com RLS e sem política
-- ------------------------------------------------------------
-- ESPERADO: nenhuma linha.
--
-- São dois defeitos diferentes e os dois entram aqui:
--
--   rls_ligada = false   a tabela está aberta para quem tiver a chave
--                        anon — que é pública por natureza.
--   politicas = 0        pior de enxergar: a RLS está LIGADA e não há
--                        política nenhuma, então a tabela nega tudo em
--                        silêncio. O app não dá erro; ele só devolve
--                        lista vazia para sempre.
select c.relname                                   as tabela,
       c.relrowsecurity                            as rls_ligada,
       count(p.polname)                            as politicas,
       case
         when not c.relrowsecurity then 'SEM RLS — qualquer um lê'
         else 'RLS ligada e sem política — nega tudo em silêncio'
       end                                         as problema
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  left join pg_policy p on p.polrelid = c.oid
 where n.nspname = 'public'
   and c.relkind = 'r'
 group by c.relname, c.relrowsecurity
having not c.relrowsecurity or count(p.polname) = 0
 order by 1;


-- ------------------------------------------------------------
-- 2) Funções que o VISITANTE pode chamar
-- ------------------------------------------------------------
-- ESPERADO: só o que é de link público.
--
-- Hoje isso deve ser apenas as funções das listas e estantes públicas —
-- que existem justamente para quem não tem conta. Qualquer outra coisa
-- aqui merece um olhar: `security definer` roda com os privilégios do
-- DONO, então uma função aberta ao anon é uma porta que passa por cima
-- da RLS.
--
-- A coluna `definer` é a que importa: função `invoker` aberta ao anon
-- ainda esbarra na RLS; `definer` não esbarra em nada.
select p.proname                                        as funcao,
       pg_get_function_identity_arguments(p.oid)        as argumentos,
       p.prosecdef                                      as definer,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_pode,
       coalesce(
         (select string_agg(cfg, ', ')
            from unnest(p.proconfig) cfg
           where cfg like 'search_path%'),
         '(sem search_path fixo)'
       )                                                as search_path
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and has_function_privilege('anon', p.oid, 'EXECUTE')
 order by p.prosecdef desc, p.proname;


-- ------------------------------------------------------------
-- 3) `security definer` sem search_path fixo
-- ------------------------------------------------------------
-- ESPERADO: nenhuma linha.
--
-- Numa função `security definer`, `set search_path = ''` não é estilo:
-- sem ele, um schema plantado na frente do `public` faz `obras`
-- resolver para OUTRA tabela — e a função roda isso com os privilégios
-- do dono. É a diferença entre uma função que responde uma média e uma
-- função que lê o que quiserem mandar ela ler.
select p.proname                                 as funcao,
       pg_get_function_identity_arguments(p.oid) as argumentos,
       'security definer sem search_path fixo'   as problema
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.prosecdef
   and (p.proconfig is null
        or not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%'))
 order by 1;


-- ------------------------------------------------------------
-- 4) Retrato das políticas, para conferir com o olho
-- ------------------------------------------------------------
-- Não há "esperado" automático aqui: é a lista do que cada papel pode
-- fazer em cada tabela, para você bater com a sua intenção.
--
-- O que procurar: um `USING (true)` numa tabela que não é pública, e
-- qualquer política de UPDATE/DELETE cujo `USING` não amarre
-- `auth.uid()`. As duas coisas deixam mexer na linha dos outros.
select c.relname                       as tabela,
       p.polname                       as politica,
       case p.polcmd when 'r' then 'SELECT' when 'a' then 'INSERT'
                     when 'w' then 'UPDATE' when 'd' then 'DELETE'
                     else 'ALL' end    as operacao,
       coalesce(
         (select string_agg(r.rolname, ', ' order by r.rolname)
            from unnest(p.polroles) pr
            join pg_roles r on r.oid = pr),
         'todos'
       )                               as papeis,
       pg_get_expr(p.polqual, p.polrelid)      as usando,
       pg_get_expr(p.polwithcheck, p.polrelid) as com_check
  from pg_policy p
  join pg_class c on c.oid = p.polrelid
  join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public'
 order by c.relname, p.polname;
