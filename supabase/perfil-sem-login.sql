-- ============================================================
--  O perfil pelo endereço, sem conta: estanty.com.br/<nick>
--
--  RODADO EM PRODUÇÃO em 05/12/2026 (migração `perfil_sem_login`).
--
--  PARA REVISAR E RODAR no editor SQL do painel. Depende do
--  `bloqueio.sql` (a `ha_bloqueio`), do `estante-visivel.sql` (a coluna
--  `estante_visivel`) e do `perfil-fase-2-nivel.sql` (`mostrar_nivel`).
--  Idempotente. Não muda dado nenhum: só cria duas funções de leitura e
--  diz quem pode chamá-las.
--
--  ---------- o que muda ----------
--  Quem abre estanty.com.br/pietro SEM conta passa a ver o perfil como
--  um amigo veria a vitrine — só leitura, sem entrar na conta de
--  ninguém. Antes disso, o endereço mostrava a porta de entrada.
--
--  ---------- quem aparece, e o quê ----------
--  O app já pergunta isso à pessoa, em Configurações → Privacidade, e
--  a resposta aqui é a MESMA, sem opção nova:
--
--    "Quem pode ver seu perfil"   = Qualquer pessoa  → o cabeçalho abre
--                                    (nome, @, foto, bio, título, cor,
--                                    moldura, insígnias, status)
--                                   Amigos / Só eu   → não abre: a
--                                    resposta é a mesma de "não existe"
--    "Quem pode ver sua estante"  = Qualquer pessoa  → a estante, os
--                                    destaques e o nível abrem junto
--                                   Amigos / Só eu   → só o cabeçalho
--
--  Os dois controles nascem diferentes, e é o ponto: o perfil nasce em
--  "Qualquer pessoa" (visibilidade-publica-padrao.sql) e a estante em
--  "Amigos" (estante-visivel.sql). Então, sem ninguém mexer em nada, o
--  visitante vê quem a pessoa é, e NÃO o que ela lê. Abrir a estante
--  para estranhos é sempre uma escolha explícita.
--
--  ---------- o que NUNCA sai daqui ----------
--  - A anotação, pública ou não. O `notas-no-perfil.sql` decidiu que a
--    nota pública é para quem tem conta, e a decisão continua valendo.
--  - O `user_id` como campo. O visitante pede pelo @nick e recebe pelo
--    @nick. A exceção é a FOTO: o endereço público dela traz a pasta da
--    conta (`avatars/<user_id>/...`), porque o Storage separa os arquivos
--    assim. É o mesmo endereço que o app já mostra a quem tem conta, e
--    sem sessão o id não abre nada (nenhuma função do visitante recebe
--    `user_id`). Medido em 05/12/2026: o id só aparecia no `avatar_url`.
--  - A obra arquivada (a mesma regra do link `?share=`).
--  - `midia_id`, `link`, `serie`, `resenha`: a tela não mostra, então
--    não desce para o navegador.
--
--  ---------- por que security definer ----------
--  O visitante não tem sessão, e a RLS de `perfis` e de `obras` exige
--  uma. Ensinar a RLS o caso "público" abriria a LINHA inteira; a
--  função responde "estas colunas deste perfil" sem dar acesso à tabela
--  — o mesmo desenho da `estante_publica` e da `estante_do_perfil`.
--
--  ---------- o bloqueio ----------
--  Quem chama com sessão e bloqueou (ou foi bloqueado por) o dono do
--  @nick recebe a resposta de "não existe", como no `buscar_por_nick`.
--  Sem sessão a `ha_bloqueio` responde falso: o visitante anônimo não
--  tem quem bloquear. É a mesma régua do link `?share=`.
-- ============================================================


-- ------------------------------------------------------------
-- 1) perfil_por_nick — o cabeçalho, e o resumo da estante se ela abrir
-- ------------------------------------------------------------
-- jsonb, como a `aparencia_publica`: uma chave nova amanhã não exige
-- trocar o tipo de retorno, e o app antigo ignora a chave que não
-- conhece.
--
-- `totais` são os quatro da `estatisticas_publicas` (capítulos,
-- episódios, páginas, minutos) — o nível é contado no app a partir
-- deles, com a mesma régua do perfil de dentro. Vêm nulos com a
-- estante fechada: o nível é a soma do que a pessoa leu, e é o que a
-- estante fechada protege.
create or replace function public.perfil_por_nick(nick text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select jsonb_build_object(
    'nick',           p.username,
    'nome',           coalesce(nullif(pg_catalog.btrim(p.display_name), ''), p.username),
    'avatar_url',     p.avatar_url,
    'bio',            p.bio,
    'titulo',         p.titulo,
    'cor_destaque',   p.cor_destaque,
    'moldura',        p.moldura,
    'moldura_cor',    p.moldura_cor,
    'insignias',      p.insignias,
    'mostrar_nivel',  p.mostrar_nivel,
    -- O status vence no banco, como na `aparencia_publica`: nulo em
    -- `status_expira_em` é "para sempre".
    'status_emoji',   case
                        when p.status_expira_em is null or p.status_expira_em > now()
                        then p.status_emoji
                      end,
    'status_texto',   case
                        when p.status_expira_em is null or p.status_expira_em > now()
                        then p.status_texto
                      end,
    'estante_aberta', e.aberta,
    'destaques',      case when e.aberta then p.destaques end,
    'totais',         case when e.aberta then (
      select jsonb_build_object(
        'capitulos', coalesce(sum(l.delta) filter (where o.tipo = 'manga'), 0),
        'episodios', coalesce(sum(l.delta) filter (where o.tipo in ('anime', 'serie', 'dorama')), 0),
        'paginas',   coalesce(sum(l.delta) filter (where o.tipo = 'livro'), 0),
        'minutos',   coalesce(sum(l.delta) filter (where o.tipo = 'filme'), 0)
      )
        from public.leituras l
        join public.obras o on o.id = l.obra_id
       where l.user_id = p.user_id
    ) end
  )
    from public.perfis p
   cross join lateral (
     select coalesce(p.estante_visivel, 'amigos') = 'publico' as aberta
   ) e
   where lower(p.username) = lower(pg_catalog.btrim(nick))
     and p.visibilidade = 'publico'
     and not public.ha_bloqueio(auth.uid(), p.user_id)
   limit 1
$function$;


-- ------------------------------------------------------------
-- 2) estante_por_nick — a estante, só com os dois controles abertos
-- ------------------------------------------------------------
-- As colunas que o cartão da estante pública desenha, e nenhuma outra.
-- A condição dos dois controles se repete aqui de propósito, em vez de
-- confiar que o app só chama esta função quando a de cima disse
-- `estante_aberta`: quem chama a API direto não passa pela tela.
create or replace function public.estante_por_nick(nick text)
returns table (
  id uuid, name text, chapter numeric, last_chapter numeric, status text,
  tipo text, cover_url text, favorite boolean, rating numeric, tags text[],
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    o.id, o.name, o.chapter, o.last_chapter, o.status,
    o.tipo, o.cover_url, o.favorite, o.rating, o.tags,
    o.updated_at
    from public.perfis p
    join public.obras o on o.user_id = p.user_id
   where lower(p.username) = lower(pg_catalog.btrim(nick))
     and p.visibilidade = 'publico'
     and coalesce(p.estante_visivel, 'amigos') = 'publico'
     and not public.ha_bloqueio(auth.uid(), p.user_id)
     -- NULL é nenhuma tag, não obra arquivada (ver estante_publica).
     and not coalesce(o.tags @> array['_arquivada']::text[], false)
   order by o.updated_at desc
$function$;


-- ------------------------------------------------------------
-- 3) Quem pode chamar: o visitante e quem tem conta
-- ------------------------------------------------------------
-- O padrão da matriz (definer-privilegio-minimo.sql): tira de todos e
-- só então devolve. `revoke ... from public` sozinho NÃO tira o `anon`,
-- que o Supabase concede direto ao papel (ver fechar-anon.sql).
--
-- A matriz também as classifica como `visitante`; a repetição aqui é
-- para este arquivo valer sozinho em produção, onde a matriz já rodou
-- antes de as funções existirem.
revoke all on function public.perfil_por_nick(text)  from public, anon, authenticated;
revoke all on function public.estante_por_nick(text) from public, anon, authenticated;
grant execute on function public.perfil_por_nick(text)  to anon, authenticated;
grant execute on function public.estante_por_nick(text) to anon, authenticated;


-- ------------------------------------------------------------
-- 4) Relatório
-- ------------------------------------------------------------
-- Não muda nada; só mostra. Esperado: as duas com `anon_executa` e
-- `logado_executa` verdadeiros e `search_path=""`; e os números dizem
-- quantos perfis o endereço abre — e quantos com a estante junto.
select
  p.oid::regprocedure::text                                 as funcao,
  has_function_privilege('anon', p.oid, 'EXECUTE')          as anon_executa,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as logado_executa,
  coalesce(array_to_string(p.proconfig, ','), '(mutável)')  as search_path,
  (select count(*) from public.perfis
    where visibilidade = 'publico' and username is not null)  as perfis_que_abrem,
  (select count(*) from public.perfis
    where visibilidade = 'publico' and estante_visivel = 'publico'
      and username is not null)                               as com_a_estante
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in ('perfil_por_nick', 'estante_por_nick');

-- ---------- para desfazer ----------
--   drop function if exists public.perfil_por_nick(text);
--   drop function if exists public.estante_por_nick(text);
-- O app publicado volta sozinho à porta de entrada: sem a função, o
-- endereço mostra "Entre para ver o perfil de @x", como antes.
