-- ============================================================
--  Amizade exige convite e consentimento do destinatário (DB-1)
--
--  PARA REVISAR E RODAR no editor SQL, DEPOIS de bloqueio.sql.
--  Idempotente e transacional. Não muda nem apaga amizades existentes.
--  O app continua usando INSERT de convite, UPDATE de status e DELETE.
--  Não execute a instalação inteira contra produção.
--
--  Um status padrão não impede INSERT explícito de 'aceita'. E uma
--  política que só confere `para` deixa trocar o autor do convite.
--  A RLS autoriza as linhas; o gatilho compara OLD e NEW para impedir
--  a troca de identidade que uma política sozinha não pode detectar.
-- ============================================================

begin;
set local lock_timeout = '5s';

alter table public.amizades enable row level security;

drop policy if exists "usuario pode convidar" on public.amizades;
create policy "usuario pode convidar" on public.amizades
  for insert to authenticated
  with check (
    (select auth.uid()) = amizades.de
    and amizades.status = 'pendente'
    and not public.ha_bloqueio(amizades.de, amizades.para)
  );

drop policy if exists "destinatario pode aceitar" on public.amizades;
create policy "destinatario pode aceitar" on public.amizades
  for update to authenticated
  using (
    (select auth.uid()) = amizades.para
    and amizades.status = 'pendente'
    and not public.ha_bloqueio(amizades.de, amizades.para)
  )
  with check (
    (select auth.uid()) = amizades.para
    and amizades.status = 'aceita'
    and not public.ha_bloqueio(amizades.de, amizades.para)
  );

create or replace function public.amizades_validar_aceite()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.de is distinct from old.de
     or new.para is distinct from old.para
     or new.created_at is distinct from old.created_at then
    raise exception using errcode = '23514',
      message = 'a identidade do convite nao pode mudar';
  end if;

  if old.status is distinct from 'pendente'
     or new.status is distinct from 'aceita'
     or auth.uid() is distinct from old.para
     or public.ha_bloqueio(old.de, old.para) then
    raise exception using errcode = '23514',
      message = 'somente o destinatario pode aceitar um convite pendente sem bloqueio';
  end if;

  return new;
end;
$$;

-- Função de gatilho, não uma RPC. A execução pelo gatilho independe do
-- EXECUTE do cliente; INVOKER evita acrescentar um bypass de RLS.
revoke all on function public.amizades_validar_aceite()
  from public, anon, authenticated, service_role;

drop trigger if exists amizades_validar_aceite on public.amizades;
create trigger amizades_validar_aceite
  before update on public.amizades
  for each row execute function public.amizades_validar_aceite();

-- SELECT/DELETE não mudam: os participantes ainda leem o convite,
-- recusam/cancelam e desfazem amizade. bloquear() continua apagando o
-- laço, com os gatilhos de depoimentos que já existiam.
commit;
