-- A pasta conserva o leque original. A escolha indica quais obras
-- aparecem nele e não interfere na sequência de leitura.
alter table public.colecoes
  add column if not exists capas_obras uuid[] not null default '{}';
alter table public.colecoes
  add constraint colecoes_capas_obras_validas check (
    coalesce(array_ndims(capas_obras), 1) = 1 and cardinality(capas_obras) <= 3
  );

-- Conserva a autorização e o formato da prévia do perfil. Os IDs
-- escolhidos que saíram da pasta ou foram arquivados são ignorados.
create or replace function public.listas_do_perfil(dono uuid)
returns table (nome text, itens int, capas text[])
language sql stable security definer set search_path = ''
as $$
  select c.nome, count(*)::int,
    (array_agg(o.cover_url order by
      array_position(c.capas_obras, o.id) nulls last,
      array_position(c.ordem_obras, o.id) nulls last, o.name, o.id)
      filter (where o.cover_url is not null))[1:4]
  from public.colecoes c
  join public.obras o on o.user_id = c.user_id and o.serie = c.nome
  where c.user_id = dono and c.visibilidade = 'perfil'
    and not (o.tags @> array['_arquivada']::text[])
    and public.pode_ver_estante(dono)
  group by c.nome, c.capas_obras, c.ordem_obras
  having count(*) >= 2
  order by c.nome
$$;
revoke all on function public.listas_do_perfil(uuid) from public, anon;
grant execute on function public.listas_do_perfil(uuid) to authenticated;
