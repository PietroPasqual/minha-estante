-- ============================================================
--  O catálogo passa a conhecer o TMDB e o IMDb
--
--  PARA REVISAR E RODAR no editor SQL do painel.
--
--  ⚠️ Este NÃO bloqueia nada. Sem ele, a busca de série, dorama e filme
--  funciona igual — o que não acontece é a obra ficar VINCULADA ao
--  catálogo canônico, que é o que vai permitir comparar estantes por
--  identidade em vez de adivinhar pelo nome.
--
--  Depende do supabase/midias.sql, que você já rodou.
--
--  ---------- o que muda ----------
--  A `vincular_midia` aceitava quatro chaves: anilist, mangadex, mal e
--  mangaupdates — as fontes de mangá e anime. Série ocidental, dorama e
--  filme não existem em nenhuma delas; a identidade deles é o id do
--  TMDB, e o do IMDb como segunda chave.
--
--  Sem isto, uma série vinda do TMDB chegaria na função com
--  `{"tmdb": "1668"}` e seria RECUSADA por "nenhum id externo
--  conhecido" — a obra salvaria normal, só sem vínculo.
-- ============================================================


-- ------------------------------------------------------------
-- 1) Índices únicos para as chaves novas
-- ------------------------------------------------------------
-- Mesmo padrão das outras quatro: índice de expressão, parcial, para
-- garantir que duas contas escolhendo a mesma série apontem para a
-- MESMA linha do catálogo.
create unique index if not exists midias_tmdb_unico
  on public.midias ((ids_externos ->> 'tmdb'))
  where ids_externos ? 'tmdb';

create unique index if not exists midias_imdb_unico
  on public.midias ((ids_externos ->> 'imdb'))
  where ids_externos ? 'imdb';


-- ------------------------------------------------------------
-- 2) A função passa a aceitar as duas chaves
-- ------------------------------------------------------------
-- Só o corpo muda: a assinatura é a mesma, então `create or replace`
-- dá conta e nenhum `grant` precisa ser refeito.
--
-- As regras continuam as mesmas, e vale repetir por que elas existem:
-- quem manda título e sinopse é o NAVEGADOR, então o id é conferido mas
-- o conteúdo não. Por isso PRIMEIRO QUE ESCREVE GANHA — linha existente
-- nunca tem o conteúdo trocado, só pode GANHAR um id que ainda não
-- tinha. É assim que a linha criada pelo TMDB aprende o id do IMDb.

create or replace function public.vincular_midia(
  p_ids       jsonb,
  p_tipo      text,
  p_titulo    text,
  p_titulo_alt text[]  default '{}',
  p_sinopse   text     default null,
  p_capa_url  text     default null,
  p_generos   text[]   default '{}',
  p_ano       integer  default null,
  p_temporada text     default null,
  p_adulto    boolean  default false,
  p_fonte     text     default null
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_id      uuid;
  v_ids     jsonb;
  v_titulo  text;
begin
  if auth.uid() is null then
    raise exception 'precisa estar autenticado';
  end if;

  if p_ids is null or jsonb_typeof(p_ids) <> 'object' or p_ids = '{}'::jsonb then
    raise exception 'sem id externo, não dá para catalogar';
  end if;

  -- As SEIS chaves conhecidas agora. Todas viram texto: em jsonb, 1668 e
  -- "1668" são valores diferentes e passariam pelo índice único como se
  -- fossem duas obras.
  select coalesce(jsonb_object_agg(chave, valor), '{}'::jsonb)
    into v_ids
    from (
      select k as chave, trim(both from (p_ids ->> k)) as valor
        from unnest(array['anilist', 'mangadex', 'mal', 'mangaupdates', 'tmdb', 'imdb']) as k
       where p_ids ? k and coalesce(trim(both from (p_ids ->> k)), '') <> ''
    ) limpos;

  if v_ids = '{}'::jsonb then
    raise exception 'nenhum id externo conhecido veio na chamada';
  end if;

  -- Já existe? Basta bater UMA chave — é o que junta a série vinda do
  -- TMDB com a mesma obra que um dia chegue por outra fonte.
  select m.id into v_id
    from public.midias m
   where (v_ids ? 'anilist'      and m.ids_externos ->> 'anilist'      = v_ids ->> 'anilist')
      or (v_ids ? 'mangadex'     and m.ids_externos ->> 'mangadex'     = v_ids ->> 'mangadex')
      or (v_ids ? 'mal'          and m.ids_externos ->> 'mal'          = v_ids ->> 'mal')
      or (v_ids ? 'mangaupdates' and m.ids_externos ->> 'mangaupdates' = v_ids ->> 'mangaupdates')
      or (v_ids ? 'tmdb'         and m.ids_externos ->> 'tmdb'         = v_ids ->> 'tmdb')
      or (v_ids ? 'imdb'         and m.ids_externos ->> 'imdb'         = v_ids ->> 'imdb')
   limit 1;

  if v_id is not null then
    update public.midias
       set ids_externos = v_ids || ids_externos,
           atualizado_em = now()
     where id = v_id
       and ids_externos <> (v_ids || ids_externos);
    return v_id;
  end if;

  v_titulo := left(trim(both from coalesce(p_titulo, '')), 300);
  if v_titulo = '' then
    raise exception 'título vazio';
  end if;

  insert into public.midias (
    tipo, titulo, titulo_alt, sinopse, capa_url, generos,
    ano, temporada_lancamento, adulto, ids_externos, fonte
  ) values (
    case when p_tipo in ('manga','serie','dorama','anime','filme','livro')
         then p_tipo else 'manga' end,
    v_titulo,
    (select coalesce(array_agg(x), '{}')
       from unnest(coalesce(p_titulo_alt, '{}')) with ordinality t(x, n) where n <= 10),
    left(nullif(trim(both from coalesce(p_sinopse, '')), ''), 5000),
    left(nullif(trim(both from coalesce(p_capa_url, '')), ''), 2000),
    (select coalesce(array_agg(x), '{}')
       from unnest(coalesce(p_generos, '{}')) with ordinality t(x, n) where n <= 12),
    case when p_ano between 1000 and 2200 then p_ano else null end,
    case when p_temporada in ('WINTER','SPRING','SUMMER','FALL') then p_temporada else null end,
    coalesce(p_adulto, false),
    v_ids,
    left(nullif(trim(both from coalesce(p_fonte, '')), ''), 40)
  )
  returning id into v_id;

  return v_id;

exception when unique_violation then
  select m.id into v_id
    from public.midias m
   where (v_ids ? 'anilist'      and m.ids_externos ->> 'anilist'      = v_ids ->> 'anilist')
      or (v_ids ? 'mangadex'     and m.ids_externos ->> 'mangadex'     = v_ids ->> 'mangadex')
      or (v_ids ? 'mal'          and m.ids_externos ->> 'mal'          = v_ids ->> 'mal')
      or (v_ids ? 'mangaupdates' and m.ids_externos ->> 'mangaupdates' = v_ids ->> 'mangaupdates')
      or (v_ids ? 'tmdb'         and m.ids_externos ->> 'tmdb'         = v_ids ->> 'tmdb')
      or (v_ids ? 'imdb'         and m.ids_externos ->> 'imdb'         = v_ids ->> 'imdb')
   limit 1;
  return v_id;
end;
$function$;


-- ------------------------------------------------------------
-- 3) Relatório
-- ------------------------------------------------------------
select
  (select count(*) from pg_indexes
    where schemaname = 'public' and tablename = 'midias'
      and indexname in ('midias_tmdb_unico', 'midias_imdb_unico'))        as indices_novos,
  (select position('tmdb' in pg_get_functiondef(p.oid)) > 0
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'vincular_midia' limit 1)  as funcao_conhece_tmdb,
  (select count(*) from public.midias)                                    as obras_no_catalogo;
