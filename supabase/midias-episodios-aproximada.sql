-- ============================================================
--  Busca reversa APROXIMADA no índice global de episódios
--
--  PARA REVISAR E RODAR no editor SQL do painel, DEPOIS do
--  midias-episodios.sql. Pode rodar mais de uma vez.
--
--  ---------- por que ----------
--  A Netflix publica `T1:E4 - Vidas Duplas`; o TMDB em pt-BR pode ter
--  `Vidas Dúplices`, ou `Vidas duplas (Parte 1)`. A busca exata
--  (`buscar_episodio_reverso`) não acha, e a série fica sem nome. Com a
--  temporada e o episódio publicados, a posição já separa quase tudo: o
--  que falta é um título PARECIDO. Trigramas (`pg_trgm`) medem isso.
--
--  ---------- o que ela NÃO faz ----------
--  Não responde sem temporada e episódio: só o título parecido, sem a
--  posição, casaria episódio de série errada (o Crunchyroll fica com a
--  busca exata). E não decide nada: devolve os candidatos com a
--  `semelhanca`, e quem aceita ou recusa é o app (casarPorCatalogo.ts),
--  que exige a duração batendo e uma série só.
--
--  Mesmas regras da exata: `security invoker`, só conta logada, e a
--  tabela continua sem escrita para cliente nenhum.
-- ============================================================

create schema if not exists extensions;
-- Se a extensão já existe em outro schema (o `public`, por exemplo), ela é
-- trazida para `extensions`, que é onde a função a procura. Nada do
-- projeto usa `pg_trgm` hoje, então a mudança não tem quem quebrar.
do $$
begin
  if exists (
    select 1 from pg_extension e join pg_namespace n on n.oid = e.extnamespace
     where e.extname = 'pg_trgm' and n.nspname <> 'extensions'
  ) then
    alter extension pg_trgm set schema extensions;
  else
    create extension if not exists pg_trgm with schema extensions;
  end if;
end
$$;
-- A função roda com os direitos de quem chama (`security invoker`), então
-- quem chama precisa enxergar o schema. No Supabase isso já vem dado; numa
-- instalação limpa, não.
grant usage on schema extensions to authenticated;

create or replace function public.buscar_episodio_reverso_aproximado(
  p_titulo_norm text,
  p_temporada   integer default null,
  p_episodio    integer default null,
  p_duracao_min integer default null
)
returns table (
  tmdb_id       text,
  serie_nome_pt text,
  serie_nome_en text,
  serie_tipo    text,
  temporada     integer,
  episodio      integer,
  nome_pt       text,
  nome_en       text,
  duracao_min   integer,
  semelhanca    real
)
language sql
stable
security invoker
set search_path = ''
as $$
  select c.tmdb_id, c.serie_nome_pt, c.serie_nome_en, c.serie_tipo,
         c.temporada, c.episodio, c.nome_pt, c.nome_en, c.duracao_min,
         c.semelhanca
  from (
    select e.*,
           greatest(
             extensions.similarity(e.nome_pt_norm, p_titulo_norm),
             coalesce(extensions.similarity(e.nome_en_norm, p_titulo_norm), 0)
           ) as semelhanca
    from public.midias_episodios e
    where p_temporada is not null
      and p_episodio  is not null
      and length(p_titulo_norm) between 4 and 300
      and p_titulo_norm ~ '^[a-z0-9 ]+$'
      -- O índice (temporada, episodio, nome_pt_norm) corta pela posição;
      -- a semelhança só é medida no que sobra.
      and e.temporada = p_temporada
      and e.episodio  = p_episodio
      and (
        p_duracao_min is null
        or e.duracao_min is null
        or abs(e.duracao_min - p_duracao_min) <= 3
      )
  ) c
  where c.semelhanca >= 0.4
  order by c.semelhanca desc, c.atualizado_em desc
  limit 5
$$;

revoke all on function public.buscar_episodio_reverso_aproximado(text, integer, integer, integer)
  from public, anon;
grant execute on function public.buscar_episodio_reverso_aproximado(text, integer, integer, integer)
  to authenticated;

-- Conferência: deve mostrar a extensão no schema `extensions` e a função.
select e.extname, n.nspname as schema
  from pg_extension e join pg_namespace n on n.oid = e.extnamespace
 where e.extname = 'pg_trgm';
select p.proname
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname = 'buscar_episodio_reverso_aproximado';
