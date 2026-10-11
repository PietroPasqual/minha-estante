-- Cache compartilhado: escolhas são pistas, nunca prova de identidade.
-- Aplicar depois de catalogo-com-fronteira.sql e limites-de-uso.sql.
-- Preserva assinaturas, limites, permissões e dados. Não apaga linhas.
-- Read/write usam o MESMO predicado. Referências antigas inválidas deixam
-- de ser servidas imediatamente; o merge também deixa de carregá-las adiante.
-- Correspondência estrita: prefixos e homônimos são cache miss; os provedores
-- continuam resolvendo esses casos. Não muda a normalização pública do app.

begin;

-- Equivalente ao normalizar do helpers.js: NFD, remove diacríticos,
-- conserva ASCII/espaco, colapsa espaços. UTF-8 é pré-requisito do projeto.
create or replace function interno.normalizar_busca_cache(t text)
returns text language sql immutable parallel safe set search_path = ''
as $function$
  select pg_catalog.btrim(pg_catalog.regexp_replace(
    pg_catalog.regexp_replace(
      pg_catalog.regexp_replace(pg_catalog.normalize(pg_catalog.lower(coalesce(t, '')), 'NFD'),
                               U&'[\0300-\036f]', '', 'g'),
      '[^a-z0-9 ]', ' ', 'g'),
    ' +', ' ', 'g'));
$function$;

create or replace function interno.busca_titulo_confere(termo text, titulo text, alternativos text[])
returns boolean language sql immutable parallel safe set search_path = ''
as $function$
  select coalesce(termo <> '' and (
    termo = interno.normalizar_busca_cache(titulo)
    or exists (select 1 from pg_catalog.unnest(coalesce(alternativos, '{}')) a(t)
                where termo = interno.normalizar_busca_cache(a.t))
  ), false);
$function$;

revoke all on function interno.normalizar_busca_cache(text) from public, anon, authenticated;
revoke all on function interno.busca_titulo_confere(text, text, text[]) from public, anon, authenticated;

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

  -- Só as que correspondem ao tipo e título/alias, sem repetir. A ordem
  -- é uma preferência colaborativa, nunca prova de relevância.
  select array_agg(x.id order by x.pos)
    into v_validos
    from (
      select u.id, min(u.pos) as pos
        from pg_catalog.unnest(p_midias) with ordinality as u(id, pos)
       where u.id is not null
         and exists (select 1 from public.midias m where m.id = u.id
           and m.tipo = p_tipo
           and interno.busca_titulo_confere(p_termo, m.titulo, m.titulo_alt))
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
                    where exists (select 1 from public.midias m where m.id = a.id
                      and m.tipo = p_tipo
                      and interno.busca_titulo_confere(p_termo, m.titulo, m.titulo_alt))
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

-- Mesmo retorno da RPC antiga: clientes antigos recebem a proteção também.
-- A escolha recente de outra pessoa não decide entre dois homônimos.
-- Procura até DOIS candidatos em TODO o catálogo, não apenas nos IDs
-- enviados pelo cliente; só um candidato permite um total automático.
create or replace function public.busca_em_cache(
  p_termo text, p_tipo text, p_dias integer default 7
)
returns table (
  id uuid, titulo text, titulo_alt text[], sinopse text, capa_url text,
  generos text[], ano integer, adulto boolean, ids_externos jsonb,
  total integer, pub text
)
language sql stable security definer set search_path = ''
as $function$
  with candidatos as materialized (
    select m.id from public.midias m
     where m.tipo = p_tipo
       and interno.busca_titulo_confere(p_termo, m.titulo, m.titulo_alt)
     limit 2
  )
  select m.id, m.titulo, m.titulo_alt, m.sinopse, m.capa_url,
         m.generos, m.ano, m.adulto, m.ids_externos, m.total, m.pub
    from public.buscas b
    join pg_catalog.unnest(b.midias) with ordinality as x(mid, pos) on true
    join public.midias m on m.id = x.mid
   where b.termo = p_termo and b.tipo = p_tipo
     and b.em > pg_catalog.now() - pg_catalog.make_interval(days => greatest(1, coalesce(p_dias, 7)))
     and m.tipo = p_tipo
     and interno.busca_titulo_confere(p_termo, m.titulo, m.titulo_alt)
     and (select count(*) from candidatos) = 1
   order by x.pos;
$function$;

revoke all on function public.registrar_busca(text, text, uuid[]) from public, anon, authenticated;
revoke all on function public.busca_em_cache(text, text, integer) from public, anon, authenticated;
grant execute on function public.registrar_busca(text, text, uuid[]) to authenticated;
grant execute on function public.busca_em_cache(text, text, integer) to authenticated;

insert into interno.marcos (nome) values ('busca_cache_com_integridade') on conflict do nothing;
commit;
