-- ============================================================
--  O catálogo sem capa do MangaDex
--
--  Pode rodar antes ou depois de publicar a Edge Function nova. Antes:
--  a função velha ainda manda a URL do MangaDex, e o banco passa a
--  descartá-la (a obra entra sem capa). Depois: a função já manda a do
--  AniList. Nos dois casos nenhuma capa do MangaDex entra de novo.
--
--  ---------- o que aconteceu ----------
--  O `uploads.mangadex.org` responde, quando a imagem é pedida de outro
--  site, com um cartão escrito "You can read this at MangaDex" — status
--  200, e nada no navegador acusa. Em 26/09/2026 o Jujutsu Kaisen das
--  "Populares de sempre" aparecia assim.
--
--  O app antigo já não gravava essa capa (`capaQueCarrega`, em
--  app-react/src/lib/sugestoes.js), e as estantes estão limpas (ver
--  `limpar-capas-mangadex.sql`). Mas a gravação do catálogo passou para
--  a Edge Function `catalogo-verificado` em 24/09, e ela montava a URL
--  do MangaDex para toda obra que vinha dele — e a `capa_confiavel`
--  deste banco aceitava esse host. Resultado: 32 das 227 obras do
--  catálogo com o cartão, 25 delas gravadas nos três dias seguintes.
--
--  ---------- o que este arquivo faz ----------
--    1. a `interno.capa_confiavel` deixa de aceitar `uploads.mangadex.org`
--       (a gravação verificada passa toda capa por ela, e ao refazer
--       uma linha descarta a capa antiga que não passar);
--    2. guarda as capas atuais do MangaDex em
--       `interno.capas_trocadas_mangadex`, para dar para desfazer;
--    3. troca cada uma pela capa do AniList DAQUELA obra, quando alguém
--       já tem a obra na estante com ela; senão, por nulo (o app desenha
--       a inicial, e a próxima conferência do servidor traz a do AniList).
--
--  ---------- por que só a capa do próprio id no AniList ----------
--  A capa de uma estante é um endereço que a pessoa pode colar. O host
--  do AniList também serve AVATARES de usuário, então "é do AniList" não
--  basta. O nome do arquivo de capa do AniList traz o id da obra
--  (`.../media/manga/cover/large/bx101517-xxxx.jpg`); só entra a URL
--  cujo id é o `ids_externos->>'anilist'` da própria linha. Havendo
--  várias, vence a mais usada, e o empate se resolve pela ordem do texto
--  (para rodar duas vezes e dar o mesmo resultado).
--
--  ---------- desfazer ----------
--  No fim do arquivo, comentado. Ele devolve as URLs antigas e a
--  `capa_confiavel` com o MangaDex — não tem por que usar, a não ser que
--  o cartão deixe de existir.
--
--  Idempotente: rodar de novo não acha capa do MangaDex para trocar, e a
--  cópia não é sobrescrita.
-- ============================================================

do $$
begin
  if to_regprocedure('interno.capa_confiavel(text)') is null then
    raise exception 'falta interno.capa_confiavel: rode antes o catalogo-com-fronteira.sql';
  end if;
end $$;


-- ------------------------------------------------------------
-- 1) A regra de host, sem o MangaDex
-- ------------------------------------------------------------
-- Mesma assinatura e mesmas marcas (`immutable`, `search_path` vazio):
-- quem a chama não muda. `create or replace` mantém dono e grants, e o
-- `revoke` repete o do arquivo de origem para o caso de alguém ter
-- mexido no meio.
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

revoke all on function interno.capa_confiavel(text) from public, anon, authenticated;


-- ------------------------------------------------------------
-- 2) A cópia do que vai ser trocado
-- ------------------------------------------------------------
-- No `interno`, que o PostgREST não expõe; sem grant para ninguém do
-- app, e com RLS ligada sem política, como as outras tabelas daqui.
create table if not exists interno.capas_trocadas_mangadex (
  midia_id    uuid        primary key references public.midias(id) on delete cascade,
  capa_antiga text        not null,
  capa_nova   text,
  trocada_em  timestamptz not null default pg_catalog.now()
);

alter table interno.capas_trocadas_mangadex enable row level security;
revoke all on table interno.capas_trocadas_mangadex from public, anon, authenticated;


-- ------------------------------------------------------------
-- 3) A troca
-- ------------------------------------------------------------
-- Um comando só: a cópia e a troca saem da mesma lista, e não há janela
-- em que uma linha foi trocada sem ter sido copiada.
with alvo as (
  select m.id,
         m.capa_url as antiga,
         (select o.cover_url
            from public.obras o
           where o.midia_id = m.id
             and m.ids_externos ->> 'anilist' ~ '^[1-9][0-9]{0,8}$'
             and o.cover_url ~ (
                   '^https://s[0-9]+\.anilist\.co/file/anilistcdn/media/manga/cover/(large|medium|extralarge)/(bx|nx)?'
                   || (m.ids_externos ->> 'anilist')
                   || '-[A-Za-z0-9]+\.(jpg|jpeg|png|webp)$')
           group by o.cover_url
           order by count(*) desc, o.cover_url
           limit 1) as nova
    from public.midias m
   where m.capa_url ~* '^https://uploads\.mangadex\.org/'
),
copia as (
  insert into interno.capas_trocadas_mangadex (midia_id, capa_antiga, capa_nova)
  select id, antiga, nova from alvo
  on conflict (midia_id) do nothing
  returning midia_id
)
update public.midias m
   set capa_url      = a.nova,
       atualizado_em = pg_catalog.now()
  from alvo a
 where m.id = a.id;


-- ------------------------------------------------------------
-- 4) Relatório
-- ------------------------------------------------------------
-- ESPERADO: capa_mangadex_restante 0; mangadex_aceito false;
-- anilist_aceito true; cópia com o número de linhas trocadas.
select
  (select count(*) from public.midias
    where capa_url ~* 'uploads\.mangadex\.org')                        as capa_mangadex_restante,
  interno.capa_confiavel('https://uploads.mangadex.org/covers/x/y.jpg') is not null as mangadex_aceito,
  interno.capa_confiavel('https://s4.anilist.co/file/anilistcdn/media/manga/cover/large/bx1-a.jpg') is not null as anilist_aceito,
  (select count(*) from interno.capas_trocadas_mangadex)                     as linhas_na_copia,
  (select count(*) from interno.capas_trocadas_mangadex where capa_nova is not null) as com_capa_do_anilist,
  (select count(*) from interno.capas_trocadas_mangadex where capa_nova is null)     as sem_capa_por_ora;


-- ------------------------------------------------------------
-- Desfazer (comentado de propósito)
-- ------------------------------------------------------------
-- update public.midias m
--    set capa_url = c.capa_antiga, atualizado_em = pg_catalog.now()
--   from interno.capas_trocadas_mangadex c
--  where m.id = c.midia_id
--    and m.capa_url is not distinct from c.capa_nova;
--
-- e, para o MangaDex voltar a ser aceito, rode de novo a seção 1 do
-- `catalogo-com-fronteira.sql` (a `capa_confiavel` original).
