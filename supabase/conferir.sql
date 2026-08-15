-- ============================================================
--  conferir.sql — o que já está no banco e o que falta
--
--  Cole no editor SQL do painel e rode. NÃO MUDA NADA: só lê o
--  catálogo de sistema do Postgres e diz, em português, o que ainda
--  precisa ser aplicado.
--
--  Serve para não rodar arquivo à toa nem ficar na dúvida se aquele
--  SQL de semanas atrás chegou a ser executado.
-- ============================================================

with itens as (

  select
    'obras.volumes (mapa de volumes)'          as item,
    'supabase/volumes.sql'                     as arquivo,
    exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'obras'
               and column_name = 'volumes')    as pronto

  union all select
    'tabela erros (erros de produção)',
    'supabase/erros.sql',
    to_regclass('public.erros') is not null

  union all select
    'erros: política de INSERT',
    'supabase/erros.sql',
    exists (select 1 from pg_policies
             where schemaname = 'public' and tablename = 'erros' and cmd = 'INSERT')

  union all select
    'status "Em pausa" aceito em obras.status',
    'supabase/status-em-pausa.sql',
    coalesce((select position('em_pausa' in pg_get_constraintdef(oid)) > 0
                from pg_constraint
               where conrelid = 'public.obras'::regclass
                 and conname = 'obras_status_check'), false)

  union all select
    'tabela midias (catálogo canônico)',
    'supabase/midias.sql',
    to_regclass('public.midias') is not null

  union all select
    'obras.midia_id (vínculo com o catálogo)',
    'supabase/midias.sql',
    exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'obras'
               and column_name = 'midia_id')

  union all select
    'função vincular_midia (porta de escrita)',
    'supabase/midias.sql',
    exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'vincular_midia')

  union all select
    'midias: índices únicos por fonte externa',
    'supabase/midias.sql',
    (select count(*) from pg_indexes
      where schemaname = 'public' and tablename = 'midias'
        and indexname like '%_unico') >= 4

  union all select
    'catálogo aceita as chaves tmdb/imdb',
    'supabase/midias-tmdb.sql',
    coalesce((select position('tmdb' in pg_get_functiondef(p.oid)) > 0
                from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'public' and p.proname = 'vincular_midia'
               limit 1), false)

  union all select
    'estante_publica() sem vazar `notes`',
    'supabase/rodar-tudo.sql',
    coalesce((select position('notes' in pg_get_functiondef(p.oid)) = 0
                from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'public' and p.proname = 'estante_publica'
               limit 1), false)

  -- ============================================================
  --  os que este arquivo não conhecia
  -- ============================================================
  --  A lista acima parou de crescer junto com a pasta: doze `.sql`
  --  entraram depois e nenhum chegou aqui. O efeito é o pior possível
  --  para um arquivo cuja razão de existir é "não ficar na dúvida" —
  --  ele respondia "está tudo aplicado" olhando só um pedaço.
  --
  --  Cada bloco abaixo procura o OBJETO que o arquivo cria, não o nome
  --  do arquivo: rodar duas vezes, rodar em outra ordem ou rodar o
  --  conteúdo colado à mão dá o mesmo resultado.

  union all select
    'tabela colecoes (listas públicas)',
    'supabase/listas-publicas.sql',
    to_regclass('public.colecoes') is not null

  union all select
    'função colecao_publica (o link da lista)',
    'supabase/listas-publicas.sql',
    exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'colecao_publica')

  union all select
    'tabela buscas (cache da busca de capítulo)',
    'supabase/busca-cache.sql',
    to_regclass('public.buscas') is not null

  union all select
    'função busca_em_cache (não repete na API)',
    'supabase/busca-cache.sql',
    exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'busca_em_cache')

  union all select
    'função notas_da_comunidade',
    'supabase/notas-comunidade.sql',
    exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'notas_da_comunidade')

  union all select
    'tabela seguidores',
    'supabase/seguidores.sql',
    to_regclass('public.seguidores') is not null

  union all select
    'tabela comentarios',
    'supabase/comentarios.sql',
    to_regclass('public.comentarios') is not null

  union all select
    'obras.resenha (a resenha e o aviso de spoiler)',
    'supabase/resenhas.sql',
    exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'obras'
               and column_name = 'resenha')

  union all select
    'obras.finalizacoes (quantas vezes terminou)',
    'supabase/finalizacoes.sql',
    exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'obras'
               and column_name = 'finalizacoes')

  union all select
    'perfis.titulo',
    'supabase/titulo-perfil.sql',
    exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'perfis'
               and column_name = 'titulo')

  -- Aqui o que se confere é o VALOR PADRÃO, e não a existência da
  -- coluna: quem cria `visibilidade` é o seguidores.sql, e este arquivo
  -- só troca o padrão de 'amigos' para 'publico'.
  union all select
    'perfis.visibilidade nasce pública',
    'supabase/visibilidade-publica-padrao.sql',
    coalesce((select column_default like '%publico%'
                from information_schema.columns
               where table_schema = 'public' and table_name = 'perfis'
                 and column_name = 'visibilidade'), false)

  -- Este é ao contrário: o certo é a política NÃO existir. O
  -- feed-desligado.sql derrubou a leitura pública das atividades, e um
  -- `create policy` que a devolvesse por engano é o que se procura.
  union all select
    'feed continua desligado (política pública fora)',
    'supabase/feed-desligado.sql',
    not exists (select 1 from pg_policies
                 where schemaname = 'public' and tablename = 'atividades'
                   and policyname = 'atividade publica e publica')
)

select
  case when pronto then '✅ já está' else '❌ FALTA' end as situacao,
  item,
  case when pronto then '—' else arquivo end            as rode_este_arquivo
from itens
order by pronto, item;

-- ---------- releituras.sql ----------
select 'releituras.sql' as arquivo,
  case when exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'obras' and column_name = 'releituras'
  ) then 'aplicado' else 'FALTA RODAR' end as situacao;


-- ============================================================
--  o que NÃO entra na lista de cima, e por quê
-- ============================================================
--  Os dois blocos abaixo saem separados de propósito. Se entrassem
--  junto, apareceriam como "❌ FALTA" e o arquivo passaria a pedir
--  coisa que não é para rodar hoje — que é o jeito mais rápido de
--  alguém parar de confiar nele.


-- ---------- chat-em-escala.sql: só quando doer ----------
-- O arquivo tem o número medido: com 50 mil mensagens numa conversa, a
-- consulta de hoje lê as 50 mil para mostrar 100 (19,9 ms); com a
-- coluna e o índice, lê 100 (0,069 ms) e PARA de crescer.
--
-- Não é para rodar antes da hora, e a razão não é medo: o índice só
-- serve depois que o `listarMensagens` (app-react/src/services/
-- chatService.js) passar a filtrar por `conversa` em vez do OU. Rodar
-- só o SQL deixa um índice que ninguém usa e um custo de escrita a
-- mais em toda mensagem nova.
--
-- A régua: conversas passando de alguns MILHARES de mensagens. Abaixo
-- disso o app está bem, e isso foi medido, não estimado.
select
  'chat-em-escala.sql'                                       as arquivo,
  case when exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'mensagens'
                       and column_name = 'conversa')
       then 'aplicado' else 'ainda não — e está certo assim' end as situacao,
  (select count(*) from public.mensagens)                    as mensagens_hoje,
  (select coalesce(max(c), 0) from (
     select count(*) as c from public.mensagens
      group by least(de, para), greatest(de, para)) t)        as maior_conversa,
  'rode quando `maior_conversa` passar de alguns milhares'    as regua;


-- ---------- os que não deixam marca ----------
-- `limpar-capas-mangadex.sql` e `limpar-storage.sql` são faxina: um
-- `update`/`delete` que roda, resolve e não muda esquema nenhum. Não há
-- o que conferir — rodar de novo é sempre seguro, e não rodar nunca não
-- quebra nada.
--
-- `auditoria.sql` e `crescimento.sql` são leitura pura, pelo mesmo
-- motivo.
--
-- `sondar-rls.mjs` não é SQL: roda no terminal, com duas contas, e
-- tenta ENTRAR em vez de ler o catálogo. Ver o cabeçalho dele.
select 'faxina e leitura (limpar-*, auditoria, crescimento) não têm estado para conferir' as nota;
