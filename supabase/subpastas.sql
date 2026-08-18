-- ============================================================
-- Pastas hierárquicas — migração aditiva
--
-- NÃO remove nem reescreve `obras.serie`: listas públicas existentes
-- continuam usando esse campo durante a transição. A navegação privada
-- passa a usar `obras.pasta_id` e a tabela `pastas`.
-- ============================================================

create table if not exists public.pastas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome text not null,
  parent_id uuid,
  origem_serie text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pastas_id_user_unique unique (id, user_id),
  constraint pastas_nome_valido check (char_length(btrim(nome)) between 1 and 80),
  constraint pastas_parent_diferente check (parent_id is null or parent_id <> id),
  constraint pastas_parent_owner_fk foreign key (parent_id, user_id)
    references public.pastas(id, user_id) on delete restrict
);

comment on table public.pastas is
  'Hierarquia privada da estante. `origem_serie` preserva a ligação de pastas migradas com listas públicas antigas.';
comment on column public.pastas.parent_id is
  'Pai da pasta, sempre da mesma conta pela FK composta. NULL representa a raiz.';
comment on column public.pastas.origem_serie is
  'Nome legado usado somente para manter os controles de publicação existentes durante a migração.';

create unique index if not exists pastas_irma_nome_unico
  on public.pastas (
    user_id,
    coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid),
    lower(regexp_replace(btrim(nome), '\s+', ' ', 'g'))
  );
create index if not exists pastas_user_parent_idx on public.pastas(user_id, parent_id);

alter table public.obras add column if not exists pasta_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'obras_pasta_id_fkey'
  ) then
    alter table public.obras
      add constraint obras_pasta_id_fkey foreign key (pasta_id)
      references public.pastas(id) on delete set null;
  end if;
end $$;

create index if not exists obras_pasta_id_idx on public.obras(pasta_id);
comment on column public.obras.pasta_id is
  'Pasta hierárquica privada. `serie` permanece para compatibilidade com listas públicas durante a transição.';

-- Impede ciclos e limita a árvore a oito níveis, incluindo toda a
-- subárvore quando uma pasta existente é movida.
create or replace function public.validar_hierarquia_pasta()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  profundidade_ancestral integer := 0;
  altura_subarvore integer := 1;
  encontrou_ciclo boolean := false;
begin
  if new.parent_id is null then
    return new;
  end if;

  with recursive ancestrais as (
    select p.id, p.parent_id, 1 as nivel
      from public.pastas p
     where p.id = new.parent_id and p.user_id = new.user_id
    union all
    select p.id, p.parent_id, a.nivel + 1
      from public.pastas p
      join ancestrais a on a.parent_id = p.id
     where a.nivel < 9 and p.user_id = new.user_id
  )
  select coalesce(max(nivel), 0), coalesce(bool_or(id = new.id), false)
    into profundidade_ancestral, encontrou_ciclo
    from ancestrais;

  if encontrou_ciclo then
    raise exception 'ciclo de pastas não permitido' using errcode = 'P0001';
  end if;

  if tg_op = 'UPDATE' then
    with recursive descendentes as (
      select p.id, 1 as nivel from public.pastas p where p.id = new.id
      union all
      select p.id, d.nivel + 1
        from public.pastas p
        join descendentes d on p.parent_id = d.id
       where d.nivel < 9
    )
    select coalesce(max(nivel), 1) into altura_subarvore from descendentes;
  end if;

  if profundidade_ancestral + altura_subarvore > 8 then
    raise exception 'a hierarquia aceita no máximo 8 níveis' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists pastas_validar_hierarquia on public.pastas;
create trigger pastas_validar_hierarquia
  before insert or update of parent_id on public.pastas
  for each row execute function public.validar_hierarquia_pasta();

create or replace function public.carimbar_pasta_updated_at()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists pastas_updated_at on public.pastas;
create trigger pastas_updated_at
  before update on public.pastas
  for each row execute function public.carimbar_pasta_updated_at();

alter table public.pastas enable row level security;
revoke all on public.pastas from anon;
grant select, insert, update, delete on public.pastas to authenticated;

drop policy if exists "pastas: dono le" on public.pastas;
drop policy if exists "pastas: dono cria" on public.pastas;
drop policy if exists "pastas: dono altera" on public.pastas;
drop policy if exists "pastas: dono exclui" on public.pastas;

create policy "pastas: dono le" on public.pastas for select
  using (user_id = auth.uid());
create policy "pastas: dono cria" on public.pastas for insert
  with check (user_id = auth.uid());
create policy "pastas: dono altera" on public.pastas for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "pastas: dono exclui" on public.pastas for delete
  using (user_id = auth.uid());

-- Migra cada nome legado para uma pasta raiz. Variações apenas de caixa
-- e espaços convergem para uma pasta, mas o valor original de `serie`
-- em cada obra permanece intocado.
insert into public.pastas (user_id, nome, origem_serie)
select
  o.user_id,
  min(btrim(o.serie)) as nome,
  min(o.serie) as origem_serie
from public.obras o
where o.serie is not null and btrim(o.serie) <> ''
group by o.user_id, lower(regexp_replace(btrim(o.serie), '\s+', ' ', 'g'))
on conflict do nothing;

update public.obras o
   set pasta_id = p.id
  from public.pastas p
 where o.pasta_id is null
   and o.serie is not null
   and p.user_id = o.user_id
   and p.parent_id is null
   and lower(regexp_replace(btrim(p.nome), '\s+', ' ', 'g')) =
       lower(regexp_replace(btrim(o.serie), '\s+', ' ', 'g'));

-- Exclusão explícita: nunca apaga obra. O cliente precisa escolher entre
-- subir o conteúdo um nível ou deixar toda a subárvore sem pasta.
create or replace function public.excluir_pasta(pasta_alvo uuid, destino text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  pasta_pai uuid;
  removidas integer;
begin
  if uid is null then
    raise exception 'autenticação necessária' using errcode = '42501';
  end if;
  if destino not in ('pai', 'sem_pasta') then
    raise exception 'destino de exclusão inválido' using errcode = '22023';
  end if;

  select parent_id into pasta_pai
    from public.pastas
   where id = pasta_alvo and user_id = uid;
  if not found then
    raise exception 'pasta não encontrada' using errcode = '42501';
  end if;

  if destino = 'pai' then
    update public.obras
       set pasta_id = pasta_pai
     where user_id = uid and pasta_id = pasta_alvo;
    update public.pastas
       set parent_id = pasta_pai
     where user_id = uid and parent_id = pasta_alvo;
    delete from public.pastas where id = pasta_alvo and user_id = uid;
  else
    with recursive arvore as (
      select id from public.pastas where id = pasta_alvo and user_id = uid
      union all
      select p.id from public.pastas p join arvore a on p.parent_id = a.id
       where p.user_id = uid
    )
    update public.obras set pasta_id = null
     where user_id = uid and pasta_id in (select id from arvore);

    -- A FK entre pai e filha é RESTRICT para impedir exclusão acidental
    -- fora desta RPC. Por isso a árvore é removida das folhas para a
    -- raiz, em vez de depender da ordem interna de um DELETE em lote.
    loop
      with recursive arvore as (
        select id from public.pastas where id = pasta_alvo and user_id = uid
        union all
        select p.id from public.pastas p join arvore a on p.parent_id = a.id
         where p.user_id = uid
      )
      delete from public.pastas p
       where p.user_id = uid
         and p.id in (select id from arvore)
         and not exists (select 1 from public.pastas filha where filha.parent_id = p.id);

      get diagnostics removidas = row_count;
      exit when not exists (
        select 1 from public.pastas where id = pasta_alvo and user_id = uid
      );
      if removidas = 0 then
        raise exception 'não foi possível esvaziar a árvore de pastas' using errcode = 'P0001';
      end if;
    end loop;
  end if;
end;
$$;

revoke all on function public.excluir_pasta(uuid, text) from public, anon, authenticated;
grant execute on function public.excluir_pasta(uuid, text) to authenticated;

notify pgrst, 'reload schema';

-- Relatório de conferência. Os resultados esperados estão abaixo.
select
  (select count(*) from information_schema.tables
    where table_schema = 'public' and table_name = 'pastas') as tabela_pastas,
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'obras' and column_name = 'pasta_id') as coluna_obras,
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'pastas') as politicas_rls,
  (select count(*) from pg_trigger
    where tgname in ('pastas_validar_hierarquia', 'pastas_updated_at') and not tgisinternal) as gatilhos,
  (select count(*) from public.obras where serie is not null and pasta_id is null) as legadas_sem_vinculo;

-- Esperado: tabela_pastas 1, coluna_obras 1, politicas_rls 4,
-- gatilhos 2 e legadas_sem_vinculo 0.
--
-- Reversão (somente se a funcionalidade ainda não estiver em uso):
--   alter table public.obras drop constraint if exists obras_pasta_id_fkey;
--   alter table public.obras drop column if exists pasta_id;
--   drop function if exists public.excluir_pasta(uuid, text);
--   drop table if exists public.pastas;
-- `serie`, `colecoes` e os links públicos não são tocados pela reversão.
