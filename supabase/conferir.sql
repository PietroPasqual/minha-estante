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
