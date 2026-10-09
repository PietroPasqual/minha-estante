-- ============================================================
--  A anotação pertence ao dono da obra, não só ao autor da linha (DB-2)
--
--  PARA REVISAR E RODAR no editor SQL, depois de notas-no-perfil.sql.
--  Idempotente e transacional. Não corrige nem apaga conteúdo.
--  O UPSERT do app continua usando a chave `obra_id`.
--
--  PREVOO: se houver anotação associada à obra de outra conta, aborta
--  sem mudar o esquema ou as linhas. A exceção mostra somente o total.
--  A resolução de cada caso exige revisão separada, com autorização;
--  não transfira notas nem as apague automaticamente.
-- ============================================================

begin;
set local lock_timeout = '5s';

-- Fecha a janela entre a conferência e a FK. Em uso, o lock pode
-- expirar: a transação aborta inteira e pode ser tentada em outra
-- janela. Sem CONCURRENTLY porque tudo precisa reverter junto.
lock table public.obras, public.obras_notas in share row exclusive mode;

do $$
declare
  divergentes bigint;
begin
  select count(*) into divergentes
    from public.obras_notas n
    left join public.obras o on o.id = n.obra_id and o.user_id = n.user_id
   where o.id is null;
  if divergentes <> 0 then
    raise exception using errcode = '23514',
      message = format('DB-2: %s anotacao(oes) sem vinculo com o dono da obra; nenhuma alteracao aplicada', divergentes),
      hint = 'Revise as associacoes em procedimento separado. Este arquivo nao apaga nem transfere notas.';
  end if;
end;
$$;

-- PostgreSQL exige uma chave única que contenha exatamente as colunas
-- referenciadas. O PK existente em obras(id) e o PK de notas(obra_id)
-- continuam: nenhuma mudança na API nem no onConflict do cliente.
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.obras'::regclass
       and conname = 'obras_id_user_id_key'
  ) then
    alter table public.obras
      add constraint obras_id_user_id_key unique (id, user_id);
  elsif not exists (
    select 1 from pg_constraint c
     where c.conrelid = 'public.obras'::regclass
       and c.conname = 'obras_id_user_id_key'
       and c.contype = 'u' and not c.condeferrable
       and c.conkey = array[
         (select attnum from pg_attribute where attrelid = c.conrelid and attname = 'id'),
         (select attnum from pg_attribute where attrelid = c.conrelid and attname = 'user_id')
       ]::smallint[]
  ) then
    raise exception 'DB-2: obras_id_user_id_key existente tem definicao diferente; nenhuma alteracao aplicada';
  end if;

  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.obras_notas'::regclass
       and conname = 'obras_notas_obra_dono_fkey'
  ) then
    alter table public.obras_notas
      add constraint obras_notas_obra_dono_fkey
      foreign key (obra_id, user_id) references public.obras (id, user_id)
      on delete cascade;
  elsif not exists (
    select 1 from pg_constraint c
     where c.conrelid = 'public.obras_notas'::regclass
       and c.conname = 'obras_notas_obra_dono_fkey'
       and c.contype = 'f' and not c.condeferrable
       and c.confrelid = 'public.obras'::regclass
       and c.confdeltype = 'c' and c.confupdtype = 'a'
       and c.conkey = array[
         (select attnum from pg_attribute where attrelid = c.conrelid and attname = 'obra_id'),
         (select attnum from pg_attribute where attrelid = c.conrelid and attname = 'user_id')
       ]::smallint[]
       and c.confkey = array[
         (select attnum from pg_attribute where attrelid = c.confrelid and attname = 'id'),
         (select attnum from pg_attribute where attrelid = c.confrelid and attname = 'user_id')
       ]::smallint[]
  ) then
    raise exception 'DB-2: obras_notas_obra_dono_fkey existente tem definicao diferente; nenhuma alteracao aplicada';
  end if;
end;
$$;

alter table public.obras_notas validate constraint obras_notas_obra_dono_fkey;
alter table public.obras_notas enable row level security;

-- São guardas RESTRITIVAS: somam-se com AND às políticas de dono que
-- já existem. Reaplicar uma política antiga permissiva não abre esta
-- fronteira. O SELECT da subconsulta também obedece à RLS de obras.
drop policy if exists "nota exige obra propria ao inserir" on public.obras_notas;
create policy "nota exige obra propria ao inserir" on public.obras_notas
  as restrictive for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.obras o
       where o.id = obras_notas.obra_id and o.user_id = obras_notas.user_id
    )
  );

drop policy if exists "nota exige obra propria ao atualizar" on public.obras_notas;
create policy "nota exige obra propria ao atualizar" on public.obras_notas
  as restrictive for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.obras o
       where o.id = obras_notas.obra_id and o.user_id = obras_notas.user_id
    )
  );

commit;
