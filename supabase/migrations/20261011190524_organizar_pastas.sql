-- Capa e sequência pertencem à pasta; os membros continuam em obras.serie.
-- Defaults preservam todas as pastas, tokens e regras de publicação existentes.
alter table public.colecoes
  add column if not exists capa_url text,
  add column if not exists ordem_obras uuid[] not null default '{}';

alter table public.colecoes
  add constraint colecoes_capa_url_valida check (
    capa_url is null or (length(capa_url) <= 2048 and capa_url ~ '^https?://[^[:space:]]+$')
  ),
  add constraint colecoes_ordem_valida check (
    coalesce(array_ndims(ordem_obras), 1) = 1 and cardinality(ordem_obras) <= 20000
  );

-- A transação inteira usa a identidade do chamador e a RLS existente.
-- Não recebe user_id do navegador e não tem SECURITY DEFINER.
create or replace function public.mover_obras_pasta(obras_ids uuid[], destino text)
returns jsonb language plpgsql security invoker set search_path = ''
as $$
declare
  dono uuid := auth.uid();
  pasta text := nullif(destino, '');
  resultado jsonb;
begin
  if dono is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  if pasta is not null and not exists (
    select 1 from public.colecoes c where c.user_id = dono and c.nome = pasta
  ) then raise exception 'Pasta de destino não encontrada.' using errcode = '22023'; end if;
  with movidas as (
    update public.obras o set serie = pasta
    where o.user_id = dono and o.id = any(obras_ids)
    returning o.id, o.serie, o.updated_at
  )
  select coalesce(jsonb_agg(to_jsonb(m)), '[]'::jsonb) into resultado from movidas m;
  return resultado;
end;
$$;
revoke all on function public.mover_obras_pasta(uuid[], text) from public, anon;
grant execute on function public.mover_obras_pasta(uuid[], text) to authenticated;

-- As portas de leitura mantêm os mesmos campos, autorização e tokens.
-- Apenas a ordenação passa a respeitar a escolha do dono.
create or replace function public.colecao_publica(share uuid)
returns table (
  id uuid, name text, chapter numeric, status text, favorite boolean,
  rating numeric, cover_url text, last_chapter numeric, first_chapter numeric,
  tipo text, updated_at timestamptz, colecao text, dono text
)
language sql stable security definer set search_path = ''
as $$
  select o.id, o.name, o.chapter, o.status, o.favorite, o.rating, o.cover_url,
    o.last_chapter, o.first_chapter, o.tipo, o.updated_at, c.nome,
    coalesce(u.raw_user_meta_data ->> 'display_name', 'Leitor')
  from public.colecoes c
  join public.obras o on o.user_id = c.user_id and o.serie = c.nome
  join auth.users u on u.id = c.user_id
  where c.share_id = share and c.visibilidade = 'link'
    and not (o.tags @> array['_arquivada']::text[])
  order by array_position(c.ordem_obras, o.id) nulls last, o.name, o.id
$$;

create or replace function public.lista_do_perfil(dono uuid, lista text)
returns table (
  id uuid, name text, chapter numeric, status text, favorite boolean,
  rating numeric, cover_url text, last_chapter numeric, first_chapter numeric,
  tipo text, updated_at timestamptz, colecao text
)
language sql stable security definer set search_path = ''
as $$
  select o.id, o.name, o.chapter, o.status, o.favorite, o.rating, o.cover_url,
    o.last_chapter, o.first_chapter, o.tipo, o.updated_at, c.nome
  from public.colecoes c
  join public.obras o on o.user_id = c.user_id and o.serie = c.nome
  where c.user_id = dono and c.nome = lista and c.visibilidade = 'perfil'
    and not (o.tags @> array['_arquivada']::text[])
    and public.pode_ver_estante(dono)
  order by array_position(c.ordem_obras, o.id) nulls last, o.name, o.id
$$;

create or replace function public.listas_do_perfil(dono uuid)
returns table (nome text, itens int, capas text[])
language sql stable security definer set search_path = ''
as $$
  select c.nome, count(*)::int,
    case when c.capa_url is not null then array[c.capa_url]
    else (array_agg(o.cover_url order by array_position(c.ordem_obras, o.id) nulls last, o.name, o.id)
      filter (where o.cover_url is not null))[1:4] end
  from public.colecoes c
  join public.obras o on o.user_id = c.user_id and o.serie = c.nome
  where c.user_id = dono and c.visibilidade = 'perfil'
    and not (o.tags @> array['_arquivada']::text[])
    and public.pode_ver_estante(dono)
  group by c.nome, c.capa_url, c.ordem_obras
  having count(*) >= 2
  order by c.nome
$$;

revoke all on function public.colecao_publica(uuid) from public;
grant execute on function public.colecao_publica(uuid) to anon, authenticated;
revoke all on function public.lista_do_perfil(uuid, text), public.listas_do_perfil(uuid) from public, anon;
grant execute on function public.lista_do_perfil(uuid, text), public.listas_do_perfil(uuid) to authenticated;
