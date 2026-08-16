-- ============================================================
--  gerar-esquema-atual.sql — refaz o RETRATO do banco
--
--  Cole no editor SQL do painel e rode. NÃO MUDA NADA: só lê o
--  catálogo do Postgres. O resultado é UMA célula de texto com o
--  conteúdo inteiro do `supabase/esquema-atual.sql` — copie e cole
--  por cima do arquivo.
--
--  ---------- por que gerar, e não escrever à mão ----------
--  O `esquema-atual.sql` é o arquivo que qualquer pessoa lê para
--  entender o banco, e o valor dele é ser FIEL. Um retrato escrito à
--  mão a partir das migrações assume que todas foram aplicadas — e
--  esse é justamente o palpite que o `conferir.sql` existe para não
--  precisar dar. Aqui a fonte é o banco, não a intenção.
--
--  ---------- por que é UM comando só ----------
--  O editor do painel mostra o resultado do ÚLTIMO comando. Este
--  arquivo é um `select` só, com um valor só: seja qual for a aba que
--  o painel abrir, o que aparece é o retrato inteiro.
--
--  Se preferir o dump do próprio Postgres, sem intermediário:
--      npx supabase db dump -f supabase/esquema.sql --schema public
--  Ele é mais completo e menos legível — este aqui sai no formato que
--  o arquivo já tem, com os comentários de seção.
-- ============================================================

with

-- ---------- as tabelas, com as colunas alinhadas ----------
-- O alinhamento não é enfeite: o arquivo é lido por gente, e uma
-- coluna nova fora de lugar é a primeira coisa que se nota.
colunas as (
  select
    c.oid,
    c.relname,
    max(length(a.attname)) over (partition by c.oid)                as larg_nome,
    max(length(format_type(a.atttypid, a.atttypmod))) over (partition by c.oid) as larg_tipo,
    a.attnum,
    a.attname,
    format_type(a.atttypid, a.atttypmod)                            as tipo,
    a.attnotnull                                                    as obrigatoria,
    pg_get_expr(d.adbin, d.adrelid)                                 as padrao
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  join pg_attribute a on a.attrelid = c.oid
  left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
  where n.nspname = 'public'
    and c.relkind = 'r'
    and a.attnum > 0
    and not a.attisdropped
),

linhas_de_coluna as (
  select
    oid,
    relname,
    string_agg(
      '  ' || rpad(attname, larg_nome) ||
      ' '  || rpad(tipo, larg_tipo) ||
      case when obrigatoria then ' not null' else '' end ||
      case when padrao is not null then ' default ' || padrao else '' end,
      E',\n' order by attnum
    ) as corpo
  from colunas
  group by oid, relname, larg_nome, larg_tipo
),

tabelas as (
  select
    l.relname,
    'create table if not exists public.' || l.relname || E' (\n' || l.corpo || E'\n);' ||
    case when c.relrowsecurity then '' else E'\n-- ATENÇÃO: esta tabela está SEM RLS.' end
      as texto
  from linhas_de_coluna l
  join pg_class c on c.oid = l.oid
),

-- ---------- chaves, constraints e índices ----------
-- `pg_get_constraintdef` devolve o texto que o próprio Postgres usaria
-- para recriar: nada de remontar `check` na mão e errar um parêntese.
--
-- Em DUAS passadas, e isso não é organização: uma chave estrangeira só
-- pode apontar para coluna que JÁ tem chave primária ou única. Numa
-- passada só, em ordem alfabética, a FK de `curtidas` chegava antes da
-- PK de `obras` e o arquivo gerado não recriava o banco — provado
-- recriando num banco vazio, que é o único jeito de descobrir isso.
restricoes as (
  select
    case when co.contype in ('p', 'u') then 1 else 2 end as passada,
    cl.relname,
    'alter table public.' || cl.relname ||
    E'\n  add constraint ' || co.conname || ' ' || pg_get_constraintdef(co.oid) || ';' as texto
  from pg_constraint co
  join pg_class cl on cl.oid = co.conrelid
  join pg_namespace n on n.oid = cl.relnamespace
  where n.nspname = 'public'
),

-- Só os índices que NÃO nascem de uma constraint: os outros já saíram
-- na seção de cima, e repeti-los faria o arquivo mentir sobre quantos
-- índices existem.
indices as (
  select
    i.tablename as relname,
    string_agg(i.indexdef || ';', E'\n' order by i.indexname) as texto
  from pg_indexes i
  where i.schemaname = 'public'
    and not exists (
      select 1
      from pg_constraint co
      join pg_class cl on cl.oid = co.conrelid
      join pg_namespace n on n.oid = cl.relnamespace
      where n.nspname = 'public' and cl.relname = i.tablename and co.conname = i.indexname
    )
  group by i.tablename
),

-- ---------- funções ----------
funcoes as (
  select string_agg(pg_get_functiondef(p.oid) || ';', E'\n\n' order by p.proname) as texto
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prokind = 'f'
),

-- ---------- o que costuma passar despercebido ----------
-- Gatilho e publicação não aparecem em `create table`, e as duas coisas
-- mudam o comportamento do banco sem estar escritas em lugar nenhum.
gatilhos as (
  select coalesce(string_agg(
    '-- ' || cl.relname || '.' || t.tgname || ': ' || pg_get_triggerdef(t.oid),
    E'\n' order by cl.relname, t.tgname), '-- Nenhum gatilho em public.') as texto
  from pg_trigger t
  join pg_class cl on cl.oid = t.tgrelid
  join pg_namespace n on n.oid = cl.relnamespace
  where n.nspname = 'public' and not t.tgisinternal
),

realtime as (
  select coalesce(
    '-- Publicadas no supabase_realtime: ' ||
    string_agg(tablename, ', ' order by tablename),
    '-- Nenhuma tabela publicada no supabase_realtime.') as texto
  from pg_publication_tables where pubname = 'supabase_realtime'
),

extensoes as (
  select '-- Extensões: ' || string_agg(extname, ', ' order by extname) as texto
  from pg_extension
),

sem_rls as (
  select coalesce(
    '-- SEM RLS: ' || string_agg(c.relname, ', ' order by c.relname),
    '-- Todas as tabelas de public estão com RLS ligada.') as texto
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
)

select
  '-- ============================================================' || E'\n' ||
  '--  RETRATO das tabelas e funções em produção — ' || to_char(current_date, 'YYYY-MM-DD') || E'\n' ||
  '--' || E'\n' ||
  '--  GERADO por supabase/gerar-esquema-atual.sql, lendo o catálogo do' || E'\n' ||
  '--  Postgres. Não edite à mão: rode o gerador de novo.' || E'\n' ||
  '--' || E'\n' ||
  '--  Para um dump do próprio Postgres, sem intermediário:' || E'\n' ||
  '--      npx supabase db dump -f supabase/esquema.sql --schema public' || E'\n' ||
  '-- ============================================================' || E'\n\n\n' ||

  '-- ============================================================' || E'\n' ||
  '--  Tabelas' || E'\n' ||
  '-- ============================================================' || E'\n\n' ||
  (select string_agg(texto, E'\n\n' order by relname) from tabelas) || E'\n\n\n' ||

  '-- ============================================================' || E'\n' ||
  '--  Chaves, constraints e índices' || E'\n' ||
  '--  Na ordem em que podem ser aplicados: primárias e únicas, os' || E'\n' ||
  '--  índices, e só então as estrangeiras e os checks.' || E'\n' ||
  '-- ============================================================' || E'\n\n' ||
  (select string_agg(texto, E'\n' order by relname, texto) from restricoes where passada = 1) ||
    E'\n\n' ||
  coalesce((select string_agg(texto, E'\n' order by relname) from indices) || E'\n\n', '') ||
  (select string_agg(texto, E'\n' order by relname, texto) from restricoes where passada = 2) ||
    E'\n\n\n' ||

  '-- ============================================================' || E'\n' ||
  '--  Funções (RPCs)' || E'\n' ||
  '-- ============================================================' || E'\n\n' ||
  coalesce((select texto from funcoes), '-- Nenhuma função em public.') || E'\n\n\n' ||

  '-- ============================================================' || E'\n' ||
  '--  Gatilhos, publicação, extensões e RLS' || E'\n' ||
  '-- ============================================================' || E'\n\n' ||
  (select texto from gatilhos) || E'\n\n' ||
  (select texto from realtime) || E'\n\n' ||
  (select texto from extensoes) || E'\n\n' ||
  (select texto from sem_rls) || E'\n'
  as esquema;
