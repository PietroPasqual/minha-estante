-- ============================================================
--  Avisos de mudança para o Realtime próprio (reserva/api/src/realtime.mjs).
--
--  O gatilho só manda um recado curto por NOTIFY: tabela, operação, id e —
--  no DELETE — a linha antiga (para decidir quem é o dono). O conteúdo que
--  vai ao navegador é relido pelo gateway COM O PAPEL de cada inscrito, de
--  modo que a RLS decide quem vê o quê. NOTIFY tem teto de ~8 KB; por isso
--  o recado não leva a linha nova.
-- ============================================================
create schema if not exists interno;

create or replace function interno.avisar_mudanca() returns trigger
  language plpgsql security invoker as $$
declare
  _id  text;
  _msg jsonb;
begin
  _id := case when tg_op = 'DELETE' then (to_jsonb(old) ->> 'id') else (to_jsonb(new) ->> 'id') end;
  _msg := jsonb_build_object('t', tg_table_name, 'op', tg_op, 'id', _id);
  if tg_op = 'DELETE' then
    -- só o necessário para o gateway achar o dono; nada de conteúdo
    _msg := _msg || jsonb_build_object('old', jsonb_build_object(
      'id', to_jsonb(old) -> 'id', 'user_id', to_jsonb(old) -> 'user_id'));
  end if;
  perform pg_notify('estanty_mudanca', _msg::text);
  return null; -- gatilho AFTER: o retorno é ignorado
end $$;

do $$
declare t text;
begin
  foreach t in array array['obras', 'mensagens', 'grupo_mensagens'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists estanty_mudanca on public.%I', t);
      execute format(
        'create trigger estanty_mudanca after insert or update or delete on public.%I
           for each row execute function interno.avisar_mudanca()', t);
    end if;
  end loop;
end $$;
