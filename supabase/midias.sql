-- ============================================================
--  midias — o catálogo canônico, compartilhado entre todas as contas
--
--  PARA REVISAR E RODAR no editor SQL do painel do Supabase.
--  Roda inteiro de uma vez. É idempotente: rodar duas vezes não
--  estraga nada.
--
--  ---------- o problema ----------
--  Hoje `obras` mistura duas coisas na mesma linha: o que a OBRA é
--  (nome, capa, total, situação da publicação) e o que EU fiz com ela
--  (capítulo, nota, status, tags, anotação). Por causa disso:
--
--    - "Solo Leveling" na minha estante e na do meu amigo são duas
--      linhas sem nenhuma relação; a trilha e o ranking precisam de
--      `lib/helpers.js → normalizar()` para adivinhar equivalência;
--    - não dá para ter gênero, sinopse ou página da obra;
--    - toda busca repete uma requisição que outra pessoa já fez ontem.
--
--  ---------- o que NÃO muda ----------
--  `obras.midia_id` é NULLABLE e nasce nula em todas as linhas que já
--  existem. Obra sem `midia_id` continua funcionando exatamente como
--  hoje. Isso não é opcional: é o que garante que ninguém perca nada.
--  Nenhuma linha de ninguém é alterada por este arquivo.
-- ============================================================


-- ------------------------------------------------------------
-- 1) A tabela
-- ------------------------------------------------------------
-- As colunas são só as que o app JÁ SABE PREENCHER hoje
-- (`lib/catalogo.js` produz exatamente estes campos a partir das duas
-- fontes). Autor, banner e nota externa ficam de fora de propósito: a
-- query de sugestão não pede esses campos, e coluna que nasce sem
-- ninguém escrevendo nela é o erro que este repositório já cometeu uma
-- vez — `pub_status` existiu por anos assim.

create table if not exists public.midias (
  id                   uuid        not null default gen_random_uuid(),
  tipo                 text        not null default 'manga',
  titulo               text        not null,
  titulo_alt           text[]      not null default '{}',   -- romaji, nativo, sinônimos
  sinopse              text,                                -- já limpa de HTML pelo app
  capa_url             text,
  generos              text[]      not null default '{}',   -- em inglês, como vêm do catálogo
  ano                  integer,
  temporada_lancamento text,                                -- WINTER|SPRING|SUMMER|FALL
  adulto               boolean     not null default false,
  ids_externos         jsonb       not null default '{}',
  -- quem escreveu esta linha primeiro. Serve para saber a procedência
  -- e, mais tarde, para decidir quem pode atualizar o quê.
  fonte                text,
  atualizado_em        timestamptz not null default now(),
  criado_em            timestamptz not null default now()
);

alter table public.midias
  drop constraint if exists midias_pkey cascade;
alter table public.midias
  add constraint midias_pkey primary key (id);

-- Os mesmos seis tipos de `obras`. Um sétimo aqui viraria catálogo que
-- a estante não sabe mostrar.
alter table public.midias drop constraint if exists midias_tipo_check;
alter table public.midias
  add constraint midias_tipo_check
  check (tipo in ('manga', 'serie', 'dorama', 'anime', 'filme', 'livro'));

-- Tamanhos. Não é implicância: como QUALQUER conta escreve nesta tabela
-- e TODAS leem, um título de 2 MB é problema de todo mundo.
alter table public.midias drop constraint if exists midias_titulo_check;
alter table public.midias
  add constraint midias_titulo_check
  check (char_length(titulo) between 1 and 300);

alter table public.midias drop constraint if exists midias_sinopse_check;
alter table public.midias
  add constraint midias_sinopse_check
  check (sinopse is null or char_length(sinopse) <= 5000);

alter table public.midias drop constraint if exists midias_capa_check;
alter table public.midias
  add constraint midias_capa_check
  check (capa_url is null or char_length(capa_url) <= 2000);

-- Listas também precisam de teto. O app corta em 12 e 10, mas o app é
-- justamente a parte em que não dá para confiar: um cliente adulterado
-- mandaria dez mil gêneros, e a linha é lida por todo mundo.
alter table public.midias drop constraint if exists midias_generos_check;
alter table public.midias
  add constraint midias_generos_check
  check (coalesce(array_length(generos, 1), 0) <= 12);

alter table public.midias drop constraint if exists midias_titulo_alt_check;
alter table public.midias
  add constraint midias_titulo_alt_check
  check (coalesce(array_length(titulo_alt, 1), 0) <= 10);

alter table public.midias drop constraint if exists midias_ano_check;
alter table public.midias
  add constraint midias_ano_check
  check (ano is null or ano between 1000 and 2200);

alter table public.midias drop constraint if exists midias_temporada_check;
alter table public.midias
  add constraint midias_temporada_check
  check (temporada_lancamento is null
         or temporada_lancamento in ('WINTER', 'SPRING', 'SUMMER', 'FALL'));

-- ---------- a trava que sustenta o resto ----------
-- `ids_externos` precisa ser um OBJETO e todo valor dentro dele
-- precisa ser TEXTO.
--
-- O motivo não é elegância. Em jsonb, 105778 e "105778" são valores
-- diferentes: passariam pelo índice único abaixo como se fossem duas
-- obras, e o catálogo canônico nasceria duplicado — justamente o
-- problema que ele existe para resolver. O app já normaliza tudo para
-- string em `lib/catalogo.js → idExterno()`, com teste; isto aqui é a
-- segunda tranca, no lugar onde nenhum cliente adulterado passa.
alter table public.midias drop constraint if exists midias_ids_objeto_check;
alter table public.midias
  add constraint midias_ids_objeto_check
  check (jsonb_typeof(ids_externos) = 'object');

alter table public.midias drop constraint if exists midias_ids_texto_check;
alter table public.midias
  add constraint midias_ids_texto_check
  check (not jsonb_path_exists(ids_externos, '$.* ? (@.type() != "string")'));

-- Chave vazia também não serve: `{"anilist": ""}` casaria com qualquer
-- outra entrada vazia e juntaria obras que não têm nada a ver.
alter table public.midias drop constraint if exists midias_ids_vazio_check;
alter table public.midias
  add constraint midias_ids_vazio_check
  check (not jsonb_path_exists(ids_externos, '$.* ? (@ == "")'));


-- ------------------------------------------------------------
-- 2) Índices
-- ------------------------------------------------------------
-- Um índice único de EXPRESSÃO por fonte. É o que garante que duas
-- contas escolhendo o mesmo resultado do AniList apontem para a MESMA
-- linha.
--
-- O `where` não é obrigatório (NULL não conflita em índice único no
-- Postgres) mas mantém o índice pequeno: só entra quem tem aquela
-- chave.
create unique index if not exists midias_anilist_unico
  on public.midias ((ids_externos ->> 'anilist'))
  where ids_externos ? 'anilist';

create unique index if not exists midias_mangadex_unico
  on public.midias ((ids_externos ->> 'mangadex'))
  where ids_externos ? 'mangadex';

create unique index if not exists midias_mal_unico
  on public.midias ((ids_externos ->> 'mal'))
  where ids_externos ? 'mal';

create unique index if not exists midias_mangaupdates_unico
  on public.midias ((ids_externos ->> 'mangaupdates'))
  where ids_externos ? 'mangaupdates';

-- Busca por gênero (B3) e por título alternativo (achar "Shingeki no
-- Kyojin" digitando "Attack on Titan").
create index if not exists midias_generos_gin on public.midias using gin (generos);
create index if not exists midias_titulo_alt_gin on public.midias using gin (titulo_alt);
create index if not exists midias_ids_gin on public.midias using gin (ids_externos);


-- ------------------------------------------------------------
-- 3) A ligação com `obras`
-- ------------------------------------------------------------
-- NULLABLE, sem default, sem migração automática. A vinculação é
-- preguiçosa: acontece quando a pessoa escolhe uma sugestão no
-- formulário, e só aí.
--
-- `on delete set null` e não `cascade`: se uma linha do catálogo for
-- removida, a obra da pessoa continua na estante, só perde o vínculo.
-- Catálogo some, estante fica.
alter table public.obras
  add column if not exists midia_id uuid;

alter table public.obras drop constraint if exists obras_midia_id_fkey;
alter table public.obras
  add constraint obras_midia_id_fkey foreign key (midia_id)
    references public.midias(id) on delete set null;

create index if not exists obras_midia_id_idx on public.obras (midia_id)
  where midia_id is not null;


-- ------------------------------------------------------------
-- 4) RLS
-- ------------------------------------------------------------
-- Ler: qualquer pessoa com conta. É catálogo público — sinopse, gênero
-- e capa não são segredo de ninguém.
--
-- `anon` NÃO lê. A estante pública (`?share=`) não usa o catálogo por
-- ora, e abrir leitura para quem não tem conta é uma decisão que dá
-- para tomar depois; fechar de volta, não.
--
-- Escrever: NINGUÉM, direto. Não existe policy de insert, update ou
-- delete — só a função da seção 5, que roda como dona da tabela.
alter table public.midias enable row level security;

drop policy if exists "catalogo: leitura para quem tem conta" on public.midias;
create policy "catalogo: leitura para quem tem conta"
  on public.midias for select to authenticated using (true);

-- Segunda tranca, e não é enfeite. O Supabase dá `grant all` em
-- public para `anon` e `authenticated` por padrão — hoje quem barra a
-- escrita é só a ausência de policy. Se alguém criar uma policy
-- permissiva por engano daqui a seis meses, este revoke continua de
-- pé. E o erro fica claro ("permission denied") em vez de a escrita
-- sumir em silêncio, que é o que a RLS sozinha faz num UPDATE.
revoke insert, update, delete, truncate on public.midias from anon, authenticated;


-- ------------------------------------------------------------
-- 5) vincular_midia() — a única porta de escrita
-- ------------------------------------------------------------
-- Recebe o que o app achou no catálogo externo, devolve o uuid da
-- linha correspondente — criando se não existir — e o app guarda esse
-- uuid em `obras.midia_id`.
--
-- ---------- a regra de escrita, dita sem enfeite ----------
-- Quem manda o título, a sinopse e os gêneros para cá é o NAVEGADOR.
-- Um cliente adulterado pode chamar esta função com um id externo
-- legítimo e o conteúdo que quiser. O id é conferido; o conteúdo, não.
-- E como a tabela é compartilhada, isso é escrita de uma pessoa
-- aparecendo na tela das outras — a primeira vez que isso acontece
-- neste app.
--
-- A regra escolhida é PRIMEIRO QUE ESCREVE GANHA: linha que já existe
-- nunca tem o conteúdo alterado por esta função. O estrago fica preso a
-- obra ainda não catalogada, e some no dia em que o metadado passar a
-- ser buscado no servidor (uma Edge Function) em vez de vir do cliente.
--
-- A única coisa que uma chamada posterior pode fazer numa linha
-- existente é ACRESCENTAR um id externo que ainda não estava lá — é
-- assim que uma linha criada a partir do MangaDex aprende o id do
-- AniList. Chave que já existe nunca é sobrescrita.
--
-- Sem nenhum id externo, não grava. É o que impede o catálogo de virar
-- depósito de texto digitado à mão.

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

  -- Sem id externo verificável não há catálogo: é exatamente o texto
  -- digitado à mão que esta função existe para não aceitar.
  if p_ids is null or jsonb_typeof(p_ids) <> 'object' or p_ids = '{}'::jsonb then
    raise exception 'sem id externo, não dá para catalogar';
  end if;

  -- Só as quatro chaves conhecidas, e todas viram texto. Um cliente
  -- mandando 105778 como NÚMERO não pode criar uma segunda linha.
  select coalesce(jsonb_object_agg(chave, valor), '{}'::jsonb)
    into v_ids
    from (
      select k as chave, trim(both from (p_ids ->> k)) as valor
        from unnest(array['anilist', 'mangadex', 'mal', 'mangaupdates']) as k
       where p_ids ? k and coalesce(trim(both from (p_ids ->> k)), '') <> ''
    ) limpos;

  if v_ids = '{}'::jsonb then
    raise exception 'nenhum id externo conhecido veio na chamada';
  end if;

  -- Já existe? Basta bater UMA chave — é o que junta a linha vinda do
  -- MangaDex com a mesma obra vinda do AniList.
  select m.id into v_id
    from public.midias m
   where (v_ids ? 'anilist'      and m.ids_externos ->> 'anilist'      = v_ids ->> 'anilist')
      or (v_ids ? 'mangadex'     and m.ids_externos ->> 'mangadex'     = v_ids ->> 'mangadex')
      or (v_ids ? 'mal'          and m.ids_externos ->> 'mal'          = v_ids ->> 'mal')
      or (v_ids ? 'mangaupdates' and m.ids_externos ->> 'mangaupdates' = v_ids ->> 'mangaupdates')
   limit 1;

  if v_id is not null then
    -- Só acrescenta chave ausente. `||` com os novos à ESQUERDA faz os
    -- valores já gravados vencerem em caso de conflito.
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
    -- corta em vez de recusar: uma lista comprida demais é motivo para
    -- ignorar o excesso, não para a pessoa não conseguir catalogar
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

-- Duas pessoas catalogando a MESMA obra no mesmo instante: uma das
-- duas esbarra no índice único. Não é erro para mostrar na tela — a
-- linha existe, é só devolvê-la.
exception when unique_violation then
  select m.id into v_id
    from public.midias m
   where (v_ids ? 'anilist'      and m.ids_externos ->> 'anilist'      = v_ids ->> 'anilist')
      or (v_ids ? 'mangadex'     and m.ids_externos ->> 'mangadex'     = v_ids ->> 'mangadex')
      or (v_ids ? 'mal'          and m.ids_externos ->> 'mal'          = v_ids ->> 'mal')
      or (v_ids ? 'mangaupdates' and m.ids_externos ->> 'mangaupdates' = v_ids ->> 'mangaupdates')
   limit 1;
  return v_id;
end;
$function$;

-- SECURITY DEFINER roda com os poderes de quem criou a função. O
-- `revoke from public` antes do grant é o que impede `anon` de chamar:
-- sem ele, a função nasce executável por todo mundo.
revoke all on function public.vincular_midia(jsonb, text, text, text[], text, text, text[], integer, text, boolean, text) from public;
grant execute on function public.vincular_midia(jsonb, text, text, text[], text, text, text[], integer, text, boolean, text) to authenticated;


-- ------------------------------------------------------------
-- 6) Relatório — o que ficou de pé
-- ------------------------------------------------------------
select
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'midias')                as colunas_midias,
  (select count(*) from pg_indexes
    where schemaname = 'public' and tablename = 'midias')                   as indices_midias,
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'midias')                   as politicas_midias,
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'obras'
      and column_name = 'midia_id')                                         as obras_tem_midia_id,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'vincular_midia')            as funcao_criada,
  (select count(*) from public.obras where midia_id is not null)            as obras_ja_vinculadas;
