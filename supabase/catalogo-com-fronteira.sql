-- ============================================================
--  O catálogo compartilhado ganha uma fronteira: uma conta sozinha não
--  decide mais o que aparece para todas
--
--  PARA REVISAR E RODAR no editor SQL do painel, DEPOIS do
--  `limites-de-uso.sql` (que cria `interno.consumir_limite`).
--  Idempotente. Não apaga linha de `midias` nem de `buscas`; não muda o
--  tipo de retorno de nenhuma função, então o app publicado continua
--  funcionando antes, durante e depois.
--
--  ---------- os quatro problemas, medidos num Postgres 16 local ----------
--  1. `registrar_total`: qualquer conta mandava `p_total = 99999` e a
--     regra MAIOR GANHA deixava o número lá para sempre. Esse total é o
--     que a conferida diária de TODO MUNDO lê pelo cache
--     (`capitulosService.lerDoCatalogo`), e o app nunca rebaixa um total
--     (`aplicarConferida`). Uma chamada estragava a obra de todos.
--  2. `registrar_busca`: "último que escreve ganha". Uma conta apontava
--     "one piece" para qualquer linha do catálogo, e a leitura do cache
--     não conferia o título (a busca na rede confere).
--  3. `vincular_midia`: criação sem limite, capa com QUALQUER URL, id em
--     qualquer formato, e "acrescentar id" a uma linha existente sem
--     trava nenhuma — dá para sequestrar um id que ainda não tem dono.
--  4. Um defeito sem atacante nenhum: o MAL numera anime e mangá em
--     sequências SEPARADAS, e o TMDB numera filme e série em sequências
--     separadas. A chave era uma só. Reproduzido: o mangá "Monster"
--     (MAL 1) foi ligado ao anime "Cowboy Bebop" (MAL 1), e um filme de
--     TMDB 1399 à série de TMDB 1399. Com o item 1 por cima, o total de
--     capítulos de uma obra virava o total de episódios da outra.
--
--  ---------- por que no banco, e não numa Edge Function ----------
--  A fronteira ideal é o servidor buscar a fonte (AniList, MangaDex,
--  TMDB) e gravar o que ELA diz. Foi avaliado e fica como próximo passo
--  (docs/SECURITY-PRODUCTION-CHECKLIST.md): o total de uma obra em
--  lançamento não vem de uma fonte só — o app cruza MangaDex, feed do
--  MangaDex, AniList e MangaUpdates (`capitulosService`), e refazer isso
--  no servidor é reescrever a busca de capítulos sem ter como testá-la
--  contra as APIs de verdade. Seria trocar um risco de integridade por
--  um risco de regressão na função principal do app.
--
--  O que dá para garantir aqui, sem rede:
--    - UMA conta não move o total: ele passa a ser o que DUAS contas
--      confirmam (votos, um por conta, seção 3);
--    - o cache mescla em vez de sobrescrever, e o termo precisa ter a
--      forma exata que o app produz (seção 5);
--    - catálogo: limite por conta, formato de id por fonte, capa só de
--      host conhecido, id separado por classe, e o registro de quem
--      criou e de quem acrescentou id (seção 4);
--    - `vezes_buscada` e `buscada_em` deixam de ser legíveis pela API
--      (seção 7): são telemetria, e nenhuma tela as usa.
--
--  Nada disso lê ou grava dado pessoal novo além de "a conta X votou
--  no total da obra Y" — que é o mesmo fato que `obras.midia_id` já
--  guarda — e do registro de quem mexeu no catálogo. As duas coisas
--  moram em `interno`, fora da API.
-- ============================================================


-- ------------------------------------------------------------
-- 1) Regras pequenas, num lugar só
-- ------------------------------------------------------------
-- A classe separa as sequências de id que a mesma chave compartilhava.
-- `anilist`, `mangadex`, `mangaupdates` e `imdb` são únicos na fonte
-- inteira; `mal` e `tmdb` não.
--
-- A MESMA expressão aparece escrita por extenso nos índices da seção 2
-- (índice não deve depender de função que alguém pode trocar depois).
create or replace function interno.classe_do_id(p_chave text, p_tipo text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $function$
  select case p_chave
           when 'mal'  then case when p_tipo in ('manga', 'livro') then 'manga' else 'anime' end
           when 'tmdb' then case when p_tipo = 'filme' then 'filme' else 'tv' end
           else 'global'
         end
$function$;

-- O formato de cada id, como as fontes o emitem e como o
-- `lib/catalogo.js` o normaliza (texto, sem espaço). Id fora do formato
-- é DESCARTADO, não recusado: se sobrar outro id válido, a obra ainda é
-- catalogada — e se não sobrar, o app salva a obra sem vínculo, que é o
-- estado de toda obra antiga.
create or replace function interno.id_externo_ok(p_chave text, p_valor text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $function$
  select coalesce(case p_chave
           when 'anilist'      then p_valor ~ '^[0-9]{1,9}$'
           when 'mal'          then p_valor ~ '^[0-9]{1,9}$'
           when 'tmdb'         then p_valor ~ '^[0-9]{1,9}$'
           when 'imdb'         then p_valor ~ '^tt[0-9]{5,10}$'
           when 'mangadex'     then p_valor ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
           -- o MangaUpdates tem o id numérico antigo e o base36 novo
           when 'mangaupdates' then p_valor ~* '^[0-9a-z]{1,20}$'
           else false
         end, false)
$function$;

-- ---------- a capa só vem de onde as fontes servem capa ----------
-- A `capa_url` de `midias` aparece na tela de QUEM NÃO a escolheu (a
-- ficha da descoberta, o "em alta", a importação que completa capa pelo
-- catálogo). Com URL livre, uma conta punha um pixel de rastreio — ou
-- uma imagem ofensiva — no cartão de todo mundo que tivesse a obra.
--
-- A lista é a dos hosts que o próprio app usa para capa: AniList
-- (`coverImage`), TMDB (`image.tmdb.org`), Open Library e MangaUpdates.
-- URL de outro lugar vira NULA: a obra entra no catálogo sem capa, e a
-- capa da ESTANTE da pessoa (`obras.cover_url`) não é afetada — ela é
-- gravada à parte.
--
-- O MangaDex (`uploads.mangadex.org`) estava na lista e saiu em
-- 26/09/2026: fora do site dele, ele responde um cartão "You can read
-- this at MangaDex" no lugar da imagem. Ver catalogo-capa-sem-mangadex.sql,
-- que troca as capas já gravadas — e a mesma definição mora lá, para
-- repetir este arquivo não trazer o MangaDex de volta.
create or replace function interno.capa_confiavel(p_url text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $function$
  select case
           when p_url is null or char_length(p_url) > 2000 then null
           when p_url !~* '^https://[^/?#@\s]+(/|$)' then null
           when lower(substring(p_url from '^https://([^/?#:]+)')) ~
                '^(s[0-9]+\.anilist\.co|img\.anili\.st|image\.tmdb\.org|covers\.openlibrary\.org|cdn\.mangaupdates\.com|www\.mangaupdates\.com)$'
             then p_url
           else null
         end
$function$;

revoke all on function interno.classe_do_id(text, text)   from public, anon, authenticated;
revoke all on function interno.id_externo_ok(text, text)  from public, anon, authenticated;
revoke all on function interno.capa_confiavel(text)       from public, anon, authenticated;


-- ------------------------------------------------------------
-- 2) Os índices únicos de `mal` e `tmdb` passam a ser por classe
-- ------------------------------------------------------------
-- O novo é criado ANTES de o velho sair, e não pode falhar: o velho
-- garante que cada id aparece uma vez só no catálogo inteiro, então
-- aparece no máximo uma vez por classe. Sem janela sem índice.
--
-- As linhas que JÁ foram juntadas errado pelo defeito continuam como
-- estão: separar exige saber qual das obras cada pessoa quis, e isso só
-- a fonte responde. O relatório da seção 9 lista as suspeitas.
create unique index if not exists midias_mal_por_classe_unico
  on public.midias (
    (case when tipo in ('manga', 'livro') then 'manga' else 'anime' end),
    (ids_externos ->> 'mal')
  )
  where ids_externos ? 'mal';
drop index if exists public.midias_mal_unico;

create unique index if not exists midias_tmdb_por_classe_unico
  on public.midias (
    (case when tipo = 'filme' then 'filme' else 'tv' end),
    (ids_externos ->> 'tmdb')
  )
  where ids_externos ? 'tmdb';
drop index if exists public.midias_tmdb_unico;


-- ------------------------------------------------------------
-- 3) Os votos do total, e o registro de quem mexeu no catálogo
-- ------------------------------------------------------------
-- Um voto por conta por obra (chave primária): a mesma conta votando
-- mil vezes troca o próprio voto, não soma mil.
create table if not exists interno.catalogo_votos (
  midia_id uuid        not null references public.midias(id) on delete cascade,
  user_id  uuid        not null references auth.users(id)    on delete cascade,
  total    integer,
  pub      text,
  em       timestamptz not null default now(),
  primary key (midia_id, user_id),
  constraint catalogo_votos_total_check check (total is null or total between 1 and 99999),
  constraint catalogo_votos_pub_check
    check (pub is null or pub in ('lancamento', 'finalizada', 'pausada'))
);
create index if not exists catalogo_votos_recentes_idx
  on interno.catalogo_votos (midia_id, em desc);
alter table interno.catalogo_votos enable row level security;
revoke all on interno.catalogo_votos from public, anon, authenticated;

-- O "log mínimo de abuso" do catálogo: quem criou cada linha e quem
-- acrescentou id a uma linha existente. É o que permite, depois,
-- encontrar e desfazer o que uma conta mal-intencionada fez. Não guarda
-- nada que a pessoa digitou além dos próprios ids externos.
--
-- `midia_id ... on delete set null`: apagar a linha falsa do catálogo
-- não pode apagar junto o rastro de quem a criou. `user_id ... on
-- delete set null`: apagar a conta tira o nome do registro.
create table if not exists interno.catalogo_log (
  id       bigint generated always as identity primary key,
  midia_id uuid        references public.midias(id) on delete set null,
  user_id  uuid        references auth.users(id)    on delete set null,
  acao     text        not null,
  detalhe  jsonb       not null default '{}'::jsonb,
  em       timestamptz not null default now(),
  constraint catalogo_log_acao_check check (acao in ('criou', 'acrescentou')),
  constraint catalogo_log_detalhe_check check (char_length(detalhe::text) <= 2000)
);
create index if not exists catalogo_log_quem_idx on interno.catalogo_log (user_id, em desc);
create index if not exists catalogo_log_em_idx   on interno.catalogo_log (em);
alter table interno.catalogo_log enable row level security;
revoke all on interno.catalogo_log from public, anon, authenticated;


-- ------------------------------------------------------------
-- 4) vincular_midia — a mesma porta, com trava
-- ------------------------------------------------------------
-- A busca de linha existente virou função própria porque é usada duas
-- vezes (o caminho normal e a corrida do `unique_violation`), e duas
-- cópias de uma regra de identidade divergem na primeira edição.
--
-- ---------- a ordem de preferência ----------
-- Antes era `limit 1` sobre um OR: com dois ids apontando para duas
-- linhas diferentes, a escolha era do planejador. Agora é fixa, do id
-- mais confiável para o menos: AniList e MangaDex identificam a obra
-- sozinhos; TMDB, IMDb e MangaUpdates também, e o MAL por último (é o
-- id que mais chega por tabela de ligação de outra fonte).
--
-- `@>` e não `->> =`: é o que deixa o índice GIN `midias_ids_gin`
-- responder, em vez de varrer a tabela a cada chamada.
create or replace function interno.midia_por_ids(p_ids jsonb, p_tipo text)
returns uuid
language sql
stable
set search_path = ''
as $function$
  select m.id
    from public.midias m
   where (p_ids ? 'anilist'
          and m.ids_externos @> pg_catalog.jsonb_build_object('anilist', p_ids ->> 'anilist'))
      or (p_ids ? 'mangadex'
          and m.ids_externos @> pg_catalog.jsonb_build_object('mangadex', p_ids ->> 'mangadex'))
      or (p_ids ? 'tmdb'
          and m.ids_externos @> pg_catalog.jsonb_build_object('tmdb', p_ids ->> 'tmdb')
          and interno.classe_do_id('tmdb', m.tipo) = interno.classe_do_id('tmdb', p_tipo))
      or (p_ids ? 'imdb'
          and m.ids_externos @> pg_catalog.jsonb_build_object('imdb', p_ids ->> 'imdb'))
      or (p_ids ? 'mangaupdates'
          and m.ids_externos @> pg_catalog.jsonb_build_object('mangaupdates', p_ids ->> 'mangaupdates'))
      or (p_ids ? 'mal'
          and m.ids_externos @> pg_catalog.jsonb_build_object('mal', p_ids ->> 'mal')
          and interno.classe_do_id('mal', m.tipo) = interno.classe_do_id('mal', p_tipo))
   order by case
              when m.ids_externos ->> 'anilist'      = p_ids ->> 'anilist'      then 1
              when m.ids_externos ->> 'mangadex'     = p_ids ->> 'mangadex'     then 2
              when m.ids_externos ->> 'tmdb'         = p_ids ->> 'tmdb'         then 3
              when m.ids_externos ->> 'imdb'         = p_ids ->> 'imdb'         then 4
              when m.ids_externos ->> 'mangaupdates' = p_ids ->> 'mangaupdates' then 5
              else 6
            end,
            m.criado_em,
            m.id
   limit 1
$function$;

revoke all on function interno.midia_por_ids(jsonb, text) from public, anon, authenticated;

-- ---------- os limites, e por que estes números ----------
--   vincular_midia       300/hora  toda chamada, inclusive as que só
--                                  reconhecem obra já catalogada.
--                                  Quem adiciona obra à mão não chega
--                                  perto; um laço chega em segundos.
--   catalogo_criar        60/hora  linhas NOVAS no catálogo.
--   catalogo_criar_dia   300/dia
--   catalogo_acrescentar  30/hora  ids acrescentados a linha existente
--                                  — é a porta do sequestro de id.
-- Estourou: devolve NULL, que o `midiasService.vincular` já trata como
-- "sem vínculo" — a obra salva do mesmo jeito.
create or replace function public.vincular_midia(
  p_ids        jsonb,
  p_tipo       text,
  p_titulo     text,
  p_titulo_alt text[]  default '{}',
  p_sinopse    text    default null,
  p_capa_url   text    default null,
  p_generos    text[]  default '{}',
  p_ano        integer default null,
  p_temporada  text    default null,
  p_adulto     boolean default false,
  p_fonte      text    default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid    uuid := auth.uid();
  v_tipo   text;
  v_ids    jsonb;
  v_id     uuid;
  v_linha  record;
  v_novas  jsonb;
  v_titulo text;
begin
  if v_uid is null then
    raise exception 'precisa estar autenticado' using errcode = '42501';
  end if;

  if p_ids is null or pg_catalog.jsonb_typeof(p_ids) <> 'object' or p_ids = '{}'::jsonb then
    raise exception 'sem id externo, não dá para catalogar';
  end if;

  if not interno.consumir_limite(v_uid, 'vincular_midia', 300, interval '1 hour') then
    return null;
  end if;

  v_tipo := case when p_tipo in ('manga', 'serie', 'dorama', 'anime', 'filme', 'livro')
                 then p_tipo else 'manga' end;

  -- As seis chaves conhecidas, como TEXTO (em jsonb, 1668 e "1668" são
  -- valores diferentes), e só as que têm o formato da fonte.
  select coalesce(pg_catalog.jsonb_object_agg(chave, valor), '{}'::jsonb)
    into v_ids
    from (
      select k as chave, pg_catalog.btrim(p_ids ->> k) as valor
        from pg_catalog.unnest(array['anilist', 'mangadex', 'mal', 'mangaupdates', 'tmdb', 'imdb']) as k
       where p_ids ? k
         and pg_catalog.jsonb_typeof(p_ids -> k) in ('string', 'number')
         and interno.id_externo_ok(k, pg_catalog.btrim(p_ids ->> k))
    ) limpos;

  if v_ids = '{}'::jsonb then
    raise exception 'nenhum id externo conhecido veio na chamada';
  end if;

  -- ---------- já existe ----------
  v_id := interno.midia_por_ids(v_ids, v_tipo);
  if v_id is not null then
    select m.tipo, m.ids_externos into v_linha from public.midias m where m.id = v_id;

    -- Só chaves que a linha ainda não tem, e `mal`/`tmdb` só da MESMA
    -- classe: um id de anime não entra numa linha de mangá.
    select coalesce(pg_catalog.jsonb_object_agg(e.key, e.value), '{}'::jsonb)
      into v_novas
      from pg_catalog.jsonb_each(v_ids) e
     where not (v_linha.ids_externos ? e.key)
       and interno.classe_do_id(e.key, v_linha.tipo) = interno.classe_do_id(e.key, v_tipo);

    if v_novas <> '{}'::jsonb
       and interno.consumir_limite(v_uid, 'catalogo_acrescentar', 30, interval '1 hour') then
      begin
        update public.midias
           set ids_externos  = v_novas || ids_externos,
               atualizado_em = pg_catalog.now()
         where id = v_id;
        insert into interno.catalogo_log (midia_id, user_id, acao, detalhe)
        values (v_id, v_uid, 'acrescentou', v_novas);
      exception when unique_violation then
        -- O id "novo" já é de OUTRA linha. Não mescla: devolve a linha
        -- achada, como antes, e as duas continuam separadas.
        null;
      end;
    end if;

    return v_id;
  end if;

  -- ---------- linha nova ----------
  if not interno.consumir_limite(v_uid, 'catalogo_criar', 60, interval '1 hour')
     or not interno.consumir_limite(v_uid, 'catalogo_criar_dia', 300, interval '1 day') then
    return null;
  end if;

  v_titulo := left(pg_catalog.btrim(coalesce(p_titulo, '')), 300);
  if v_titulo = '' then
    raise exception 'título vazio';
  end if;

  begin
    insert into public.midias (
      tipo, titulo, titulo_alt, sinopse, capa_url, generos,
      ano, temporada_lancamento, adulto, ids_externos, fonte
    ) values (
      v_tipo,
      v_titulo,
      -- Corta em vez de recusar, e agora também o TAMANHO de cada item:
      -- a trava da tabela conta itens, e dez títulos de 1 MB passavam.
      (select coalesce(array_agg(left(pg_catalog.btrim(x), 300) order by n), '{}')
         from pg_catalog.unnest(coalesce(p_titulo_alt, '{}')) with ordinality t(x, n)
        where n <= 10 and x is not null and pg_catalog.btrim(x) <> ''),
      left(nullif(pg_catalog.btrim(coalesce(p_sinopse, '')), ''), 5000),
      interno.capa_confiavel(nullif(pg_catalog.btrim(coalesce(p_capa_url, '')), '')),
      (select coalesce(array_agg(left(pg_catalog.btrim(x), 60) order by n), '{}')
         from pg_catalog.unnest(coalesce(p_generos, '{}')) with ordinality t(x, n)
        where n <= 12 and x is not null and pg_catalog.btrim(x) <> ''),
      case when p_ano between 1000 and 2200 then p_ano end,
      case when p_temporada in ('WINTER', 'SPRING', 'SUMMER', 'FALL') then p_temporada end,
      coalesce(p_adulto, false),
      v_ids,
      case when p_fonte in ('anilist', 'mangadex', 'tmdb', 'mangaupdates', 'openlibrary')
           then p_fonte end
    )
    returning id into v_id;
  exception when unique_violation then
    -- Duas pessoas catalogando a mesma obra no mesmo instante: uma
    -- esbarra no índice único. A linha existe — é só devolvê-la.
    return interno.midia_por_ids(v_ids, v_tipo);
  end;

  insert into interno.catalogo_log (midia_id, user_id, acao, detalhe)
  values (v_id, v_uid, 'criou', v_ids);

  return v_id;
end;
$function$;


-- ------------------------------------------------------------
-- 5) registrar_total — o total que DUAS contas confirmam
-- ------------------------------------------------------------
-- ---------- a regra ----------
-- Cada conta tem um voto por obra (o último número que ela viu na
-- fonte). O total servido é o SEGUNDO MAIOR voto recente, com uma folga
-- de 2 acima dele quando a obra não está finalizada:
--
--     total = menor(maior voto, segundo maior voto + folga)
--
--   - uma conta sozinha manda 99999: o segundo maior é de outra pessoa,
--     e o total sobe no máximo 2. Não acumula: o voto dela é um só, e o
--     "segundo maior" nunca é o dela;
--   - capítulo novo saiu e uma pessoa escolheu a sugestão: sobe na hora
--     (+1, +2), como na regra antiga — é o caso da semana normal;
--   - um salto maior (temporada nova, obra que ficou meses sem ninguém
--     escolher) espera a segunda conta confirmar;
--   - obra finalizada não tem folga: número de obra terminada não
--     cresce, e dois capítulos fantasmas numa obra que acabou ficariam
--     para sempre na estante de quem a tem (o app não rebaixa total);
--   - com um voto só, o total NÃO muda. A obra continua servindo o que
--     já tinha — ou nada, e aí a busca vai à rede, que é o caminho de
--     sempre.
--
-- ---------- e o `pub` ----------
-- A situação (lançamento/finalizada/pausada) MUDA de verdade, e não é
-- monotônica: vale o valor que aparece em pelo menos 2 dos 3 votos mais
-- recentes. Uma conta não vira sozinha "finalizada" numa obra que ainda
-- sai toda semana.
--
-- ---------- o que muda de comportamento, dito sem enfeite ----------
-- A regra antiga era "maior ganha", instantânea. Esta pode atrasar um
-- salto grande até a segunda confirmação; em troca, uma conta não
-- estraga a conferida de todo mundo. E ela desce quando as duas contas
-- mais altas dizem menos — que é como um total envenenado ANTES desta
-- migração se conserta sozinho.
create or replace function public.registrar_total(
  p_midia uuid,
  p_total integer default null,
  p_pub   text    default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid    uuid := auth.uid();
  v_total  integer;
  v_pub    text;
  v_top1   integer;
  v_top2   integer;
  v_folga  integer;
  v_novo   integer;
  v_pub_ok text;
begin
  if v_uid is null then
    raise exception 'precisa estar autenticado' using errcode = '42501';
  end if;

  -- Fora da faixa vira "não sei", como antes (o update antigo só não
  -- casava). Zero não é total de nada: o app nem o manda.
  v_total := case when p_total between 1 and 99999 then p_total end;
  v_pub   := case when p_pub in ('lancamento', 'finalizada', 'pausada') then p_pub end;
  if v_total is null and v_pub is null then
    return;
  end if;

  if p_midia is null or not exists (select 1 from public.midias m where m.id = p_midia) then
    return;
  end if;

  if not interno.consumir_limite(v_uid, 'registrar_total', 60, interval '1 hour') then
    return;
  end if;

  -- O voto da conta. Mandar só `pub` não apaga o total que ela votou
  -- antes, e vice-versa.
  insert into interno.catalogo_votos as v (midia_id, user_id, total, pub, em)
  values (p_midia, v_uid, v_total, v_pub, pg_catalog.now())
  on conflict (midia_id, user_id) do update
     set total = coalesce(excluded.total, v.total),
         pub   = coalesce(excluded.pub, v.pub),
         em    = excluded.em;

  -- ---------- pub: 2 dos 3 votos mais recentes ----------
  select x.pub into v_pub_ok
    from (
      select v.pub
        from interno.catalogo_votos v
       where v.midia_id = p_midia
         and v.pub is not null
         and v.em > pg_catalog.now() - interval '180 days'
       order by v.em desc
       limit 3
    ) x
   group by x.pub
  having count(*) >= 2
   limit 1;

  if v_pub_ok is not null then
    update public.midias
       set pub = v_pub_ok, atualizado_em = pg_catalog.now()
     where id = p_midia and pub is distinct from v_pub_ok;
  end if;

  -- ---------- total: o segundo maior, com folga ----------
  select max(t.total) filter (where t.pos = 1),
         max(t.total) filter (where t.pos = 2)
    into v_top1, v_top2
    from (
      select v.total, row_number() over (order by v.total desc) as pos
        from interno.catalogo_votos v
       where v.midia_id = p_midia
         and v.total is not null
         and v.em > pg_catalog.now() - interval '180 days'
    ) t
   where t.pos <= 2;

  if v_top2 is null then
    return;  -- um voto só: não muda nada
  end if;

  select case when m.pub = 'finalizada' then 0 else 2 end
    into v_folga
    from public.midias m
   where m.id = p_midia;

  v_novo := least(v_top1, v_top2 + v_folga);

  update public.midias
     set total = v_novo, atualizado_em = pg_catalog.now()
   where id = p_midia and total is distinct from v_novo;
end;
$function$;


-- ------------------------------------------------------------
-- 6) registrar_busca — mescla em vez de sobrescrever
-- ------------------------------------------------------------
-- ---------- o termo tem a forma que o app produz, e só ela ----------
-- O `termoDeBusca` do app (lib/buscaCache.js -> helpers.normalizar)
-- devolve minúsculas sem acento, [a-z0-9], palavras separadas por UM
-- espaço. Qualquer outra coisa não veio do app: é descartada em
-- silêncio. NÃO é filtro de palavra nem de semântica — é a mesma forma
-- que o cliente honesto sempre manda, então nenhum termo legítimo é
-- recusado.
--
-- ---------- mesclar, e não sobrescrever ----------
-- Antes, a última escolha substituía a lista inteira: uma conta
-- apontava "one piece" para outra obra e a certa sumia do cache. Agora
-- a escolha nova entra NA FRENTE e as anteriores continuam atrás (até
-- 5). Quem lê pega a primeira que confere (o app passa a conferir o
-- título, como a busca na rede já fazia — capitulosService e
-- importService). Um apontamento errado não apaga mais o certo.
--
-- O que NÃO dá para provar aqui é que a obra escolhida "corresponde" ao
-- termo: o AniList acha "Shingeki no Kyojin" digitando "attack on
-- titan", e nenhuma regra de texto no banco reproduz isso sem recusar
-- busca legítima. Essa conferência mora na LEITURA, no aparelho de
-- quem lê — que o atacante não controla.
-- Uma reaplicação do arquivo de transição não desfaz a integridade já instalada.
do $proteger_cache$
begin
  if not exists (select 1 from interno.marcos where nome = 'busca_cache_com_integridade') then
    execute $definicao$
create or replace function public.registrar_busca(
  p_termo  text,
  p_tipo   text,
  p_midias uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid    uuid := auth.uid();
  v_validos uuid[];
begin
  if v_uid is null then
    raise exception 'precisa estar autenticado' using errcode = '42501';
  end if;

  if p_termo is null
     or char_length(p_termo) not between 3 and 200
     or p_termo !~ '^[a-z0-9]+( [a-z0-9]+)*$' then
    return;
  end if;
  if p_tipo is null or p_tipo not in ('manga', 'serie', 'dorama', 'anime', 'filme', 'livro') then
    return;
  end if;
  if p_midias is null or cardinality(p_midias) = 0 or cardinality(p_midias) > 20 then
    return;
  end if;

  if not interno.consumir_limite(v_uid, 'registrar_busca', 60, interval '1 hour') then
    return;
  end if;

  -- Só as que existem, sem repetir, na ordem em que vieram (a ordem é a
  -- relevância da busca).
  select array_agg(x.id order by x.pos)
    into v_validos
    from (
      select u.id, min(u.pos) as pos
        from pg_catalog.unnest(p_midias) with ordinality as u(id, pos)
       where u.id is not null
         and exists (select 1 from public.midias m where m.id = u.id)
       group by u.id
    ) x;

  if v_validos is null then
    return;
  end if;

  insert into public.buscas as b (termo, tipo, midias)
  values (p_termo, p_tipo, v_validos[1:5])
  on conflict (termo, tipo) do update
     set midias = (
           select array_agg(y.id order by y.ordem)
             from (
               select z.id, min(z.ordem) as ordem
                 from (
                   select n.id, n.pos as ordem
                     from pg_catalog.unnest(excluded.midias) with ordinality as n(id, pos)
                   union all
                   select a.id, 100 + a.pos
                     from pg_catalog.unnest(b.midias) with ordinality as a(id, pos)
                 ) z
                group by z.id
                order by min(z.ordem)
                limit 5
             ) y
         ),
         vezes = b.vezes + 1,
         em    = pg_catalog.now();
end;
$function$;
$definicao$;
  end if;
end;
$proteger_cache$;


-- ------------------------------------------------------------
-- 7) marcar_busca, busca_em_cache e o que a API lê de `midias`
-- ------------------------------------------------------------
-- `vezes_buscada` não aparece em tela nenhuma (conferido: nenhum
-- `select` do app a pede, e o `populares-de-sempre.sql` decidiu não
-- usá-la). É telemetria. Proporcional: sessão obrigatória e teto por
-- hora, sem tabela de deduplicação.
create or replace function public.marcar_busca(p_midia uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'precisa estar autenticado' using errcode = '42501';
  end if;
  if p_midia is null
     or not interno.consumir_limite(v_uid, 'marcar_busca', 60, interval '1 hour') then
    return;
  end if;

  update public.midias
     set vezes_buscada = vezes_buscada + 1,
         buscada_em    = pg_catalog.now()
   where id = p_midia;
end;
$function$;

-- A `busca_em_cache` não muda de corpo — todos os nomes já são
-- qualificados (`public.buscas`, `public.midias`), e o resto é do
-- `pg_catalog`, que é sempre consultado. Só o `search_path` fica vazio.
alter function public.busca_em_cache(text, text, integer) set search_path = '';

-- ---------- o que a API lê de `midias` ----------
-- A política "catalogo: leitura para quem tem conta" continua: o
-- catálogo é público para quem tem login (título, capa, sinopse). O que
-- sai do alcance é a telemetria — `vezes_buscada` e `buscada_em`, que
-- revelariam "o que as pessoas procuram" — e `fonte`. O app pede as
-- colunas por nome (midiasService: CAMPOS_DA_FICHA e "id,
-- ids_externos"), nunca `*`.
revoke select on public.midias from anon, authenticated;
grant select (id, tipo, titulo, titulo_alt, sinopse, capa_url, generos, ano,
              temporada_lancamento, adulto, ids_externos, total, pub,
              atualizado_em, criado_em)
  on public.midias to authenticated;

-- A escrita direta continua fechada (era assim desde o midias.sql; uma
-- instalação limpa não roda aquele arquivo, então fica repetido aqui).
revoke insert, update, delete, truncate on public.midias from anon, authenticated;


-- ------------------------------------------------------------
-- 8) Quem pode chamar
-- ------------------------------------------------------------
-- O padrão pedido: tira de todo mundo e devolve só a quem precisa. O
-- `revoke from anon` é o que importa no Supabase — o privilégio padrão
-- dá EXECUTE direto ao `anon`, e tirar do PUBLIC não o alcança (ver o
-- cabeçalho do fechar-anon.sql).
--
-- ---------- depois do corte, as duas primeiras ficam fechadas ----------
-- `vincular_midia` e `registrar_total` saem do navegador no
-- `catalogo-corte.sql`, quando a gravação passa a ser da Edge Function
-- `catalogo-verificado`. Rodar este arquivo de novo depois disso não as
-- reabre: o corte deixa o marco `catalogo_so_servidor` em
-- `interno.marcos` (criada no limites-de-uso.sql), e ele é lido aqui.
do $$
declare
  f text;
  v_cortado boolean := false;
begin
  -- Com guarda: um banco que rodou uma versão anterior do
  -- limites-de-uso.sql não tem a tabela, e não passou pelo corte.
  if to_regclass('interno.marcos') is not null then
    execute 'select exists (select 1 from interno.marcos where nome = $1)'
      into v_cortado using 'catalogo_so_servidor';
  end if;

  foreach f in array array[
    'public.vincular_midia(jsonb, text, text, text[], text, text, text[], integer, text, boolean, text)',
    'public.registrar_total(uuid, integer, text)',
    'public.registrar_busca(text, text, uuid[])',
    'public.marcar_busca(uuid)',
    'public.busca_em_cache(text, text, integer)'
  ] loop
    execute format('revoke all on function %s from public', f);
    execute format('revoke all on function %s from anon', f);
    execute format('revoke all on function %s from authenticated', f);
    if v_cortado and (f like 'public.vincular_midia(%' or f like 'public.registrar_total(%') then
      raise notice 'depois do corte, continua só no servidor: %', f;
    else
      execute format('grant execute on function %s to authenticated', f);
    end if;
  end loop;
end $$;


-- ------------------------------------------------------------
-- 9) Faxina agendada (opcional) e conferência
-- ------------------------------------------------------------
-- Votos com mais de um ano não pesam em nada (a regra olha 180 dias) e
-- o registro guarda 180 dias. Sem `pg_cron`, avisa e segue.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule(
      'interno-catalogo-faxina',
      '47 4 * * *',
      $cmd$
        delete from interno.catalogo_votos where em < now() - interval '365 days';
        delete from interno.catalogo_log   where em < now() - interval '180 days';
      $cmd$
    );
    raise notice 'interno-catalogo-faxina agendada (47 4 * * *)';
  else
    raise notice 'pg_cron NÃO instalado: votos e registro do catálogo sem faxina agendada';
  end if;
end $$;

-- Esperado: indices_por_classe 2, indices_antigos 0, anon_executa 0,
-- logado_executa 5 (3 depois do catalogo-corte.sql), telemetria_legivel
-- false, escrita_direta false.
select
  (select count(*) from pg_indexes where schemaname = 'public'
      and indexname in ('midias_mal_por_classe_unico', 'midias_tmdb_por_classe_unico'))
                                                                       as indices_por_classe,
  (select count(*) from pg_indexes where schemaname = 'public'
      and indexname in ('midias_mal_unico', 'midias_tmdb_unico'))      as indices_antigos,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('vincular_midia', 'registrar_total', 'registrar_busca',
                        'marcar_busca', 'busca_em_cache')
      and has_function_privilege('anon', p.oid, 'EXECUTE'))           as anon_executa,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('vincular_midia', 'registrar_total', 'registrar_busca',
                        'marcar_busca', 'busca_em_cache')
      and has_function_privilege('authenticated', p.oid, 'EXECUTE'))  as logado_executa,
  has_column_privilege('authenticated', 'public.midias', 'vezes_buscada', 'SELECT')
                                                                       as telemetria_legivel,
  has_table_privilege('authenticated', 'public.midias', 'INSERT')
    or has_table_privilege('authenticated', 'public.midias', 'UPDATE') as escrita_direta;

-- ---------- as linhas que o defeito do MAL/TMDB pode ter juntado ----------
-- Só leitura. Uma linha de `midias` para a qual pessoas guardaram obras
-- de CLASSES diferentes (anime e mangá, filme e série) é suspeita:
--
--   select m.id, m.tipo, m.titulo, m.ids_externos,
--          array_agg(distinct o.tipo) as tipos_nas_estantes
--     from public.midias m join public.obras o on o.midia_id = m.id
--    where m.ids_externos ?| array['mal', 'tmdb']
--    group by m.id
--   having count(distinct case when o.tipo in ('manga','livro') then 'manga'
--                              when o.tipo = 'filme' then 'filme'
--                              else 'tv' end) > 1;
--
-- ---------- para desfazer ----------
-- As funções voltam ao corpo de `midias-tmdb.sql` (vincular_midia) e de
-- `busca-cache.sql` (registrar_total, registrar_busca, marcar_busca):
-- rode as seções correspondentes daqueles arquivos e depois
--   alter function public.busca_em_cache(text, text, integer) set search_path = 'public';
--   grant select on public.midias to authenticated;
--   create unique index if not exists midias_mal_unico
--     on public.midias ((ids_externos ->> 'mal')) where ids_externos ? 'mal';
--   create unique index if not exists midias_tmdb_unico
--     on public.midias ((ids_externos ->> 'tmdb')) where ids_externos ? 'tmdb';
--   -- (os dois índices antigos só voltam se nenhuma obra nova tiver
--   --  usado o mesmo id em classes diferentes — que é justamente o que
--   --  a correção permite)
--   drop function if exists interno.midia_por_ids(jsonb, text);
--   drop function if exists interno.capa_confiavel(text);
--   drop function if exists interno.id_externo_ok(text, text);
--   drop function if exists interno.classe_do_id(text, text);
--   drop table if exists interno.catalogo_votos;   -- só votos, nada do catálogo
--   drop table if exists interno.catalogo_log;
--   drop index if exists public.midias_mal_por_classe_unico;
--   drop index if exists public.midias_tmdb_por_classe_unico;
