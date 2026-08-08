-- ============================================================
--  A nota que os OUTROS usuários deram — a média do Estanty
--
--  Hoje a sugestão de LIVRO mostra o ★ da comunidade do AniList e a de
--  MANGÁ não mostra nada, porque o MangaDex não devolve pontuação. Em
--  vez de ir buscar nota emprestada lá fora a cada tecla, este arquivo
--  usa o que o app já tem: `obras.rating` é a nota de cada pessoa, e
--  `obras.midia_id` liga a obra ao catálogo compartilhado.
--
--  ---------- por que precisa de `security definer` ----------
--  A RLS de `obras` está certa e não vai mudar: estante alheia não se
--  lê. Uma média, porém, não é a estante de ninguém — é um número sobre
--  um conjunto. `security definer` é justamente a porta para "posso
--  responder ISTO sem deixar ler AQUILO".
--
--  ---------- o mínimo mora DENTRO da função ----------
--  E isso é o ponto principal deste arquivo. Se o mínimo ficasse no
--  cliente, qualquer um poderia chamar a função direto (a chave anon é
--  pública por natureza) e ler a nota de uma obra avaliada por UMA
--  pessoa só — que, num catálogo pequeno, é a nota daquela pessoa,
--  identificável por quem souber quem tem a obra.
--
--  Com o `having` aqui, não existe chamada que devolva menos que o
--  mínimo. O cliente não tem como pedir diferente.
--
--  ---------- como rodar ----------
--  Cole no SQL Editor do painel do Supabase e execute. Pode rodar mais
--  de uma vez. No fim sai um relatório dizendo quem pode chamar.
-- ============================================================


-- ------------------------------------------------------------
-- 1) O mínimo de notas para a média existir
-- ------------------------------------------------------------
-- Três, e não cinco como o histograma pessoal (lib/estatisticas.js).
-- São perguntas diferentes: lá é "a régua DELA é estável?", e três notas
-- da mesma pessoa não dizem nada sobre isso. Aqui é "o que as pessoas
-- acharam?", e três pessoas já é uma resposta — enquanto cinco, num
-- catálogo que está começando, deixaria a linha vazia em quase tudo e o
-- recurso não existiria na prática.
--
-- Abaixo de três também é onde mora o risco de identificar alguém: com
-- uma nota só, a "média" É a nota de uma pessoa.


-- ------------------------------------------------------------
-- 2) A função
-- ------------------------------------------------------------
-- Recebe uma LISTA de mídias e devolve uma linha por mídia que passou do
-- mínimo. Em lista porque a tela pergunta por várias de uma vez (as
-- sugestões, os cards): uma chamada por obra seria uma ida ao banco por
-- linha desenhada.
--
-- `stable` e não `volatile`: não escreve nada, e assim o Postgres pode
-- reaproveitar o resultado dentro da mesma consulta.
--
-- `set search_path = ''` obriga tudo aqui dentro a ser qualificado. Numa
-- função `security definer` isso não é estilo: sem isso, um schema
-- plantado na frente do `public` faria `obras` resolver para outra
-- tabela — com os privilégios do dono da função.
create or replace function public.notas_da_comunidade(midias uuid[])
returns table (midia_id uuid, media numeric, n integer)
language sql
security definer
stable
set search_path = ''
as $$
  select o.midia_id,
         round(avg(o.rating)::numeric, 1) as media,
         count(*)::int                    as n
    from public.obras o
     -- ---------- o teto de 50 mora aqui dentro ----------
     -- Sem ele, uma chamada com dezenas de milhares de ids varreria a
     -- tabela inteira. A tela nunca pede mais que as cinco sugestões ou
     -- os cards de uma página.
     --
     -- Fatiar o array é melhor que uma SEGUNDA função com parâmetro de
     -- teto: tentei assim primeiro e o Postgres recusou — com
     -- `default`, `notas_da_comunidade(uuid[])` e
     -- `notas_da_comunidade(uuid[], int)` ficam ambíguas na chamada de
     -- um argumento só ("function is not unique"). Uma assinatura só,
     -- e o limite não é negociável pelo cliente.
   where o.midia_id = any (midias[1:50])
     -- Zero não é nota zero, é "não avaliei" — a mesma regra que
     -- lib/estatisticas.js aplica no app inteiro. Se entrasse na conta,
     -- uma obra que dez pessoas têm e duas avaliaram viraria média 1.8.
     and o.rating is not null
     and o.rating > 0
   group by o.midia_id
  having count(*) >= 3
$$;

-- ------------------------------------------------------------
-- 3) Quem pode chamar
-- ------------------------------------------------------------
-- `revoke ... from public` NÃO fecha o `anon`. O Supabase configura
-- `alter default privileges ... grant execute on functions to anon,
-- authenticated`, e esse direito é concedido DIRETAMENTE ao papel — não
-- através do PUBLIC. Foi um erro real deste repositório, medido e
-- corrigido no supabase/fechar-anon.sql; aqui já nasce certo.
--
-- Por que fechar para o visitante: a média é sobre o que os usuários do
-- app leram e avaliaram. Não é dado público, e link público de estante
-- não precisa dela.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = 'notas_da_comunidade'
  loop
    execute format('revoke execute on function %s from anon',   f.assinatura);
    execute format('revoke execute on function %s from public', f.assinatura);
    execute format('grant  execute on function %s to authenticated', f.assinatura);
    raise notice 'fechada para anon: %', f.assinatura;
  end loop;
end $$;


-- ------------------------------------------------------------
-- 4) Relatório
-- ------------------------------------------------------------
-- Não muda nada; só mostra. A função tem de aparecer com
-- `anon_pode = false` e `logado_pode = true`.
select p.oid::regprocedure                                  as funcao,
       has_function_privilege('anon', p.oid, 'EXECUTE')          as anon_pode,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as logado_pode
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname = 'notas_da_comunidade'
 order by 1;
