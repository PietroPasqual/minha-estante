-- ============================================================
--  DB-1 / DB-2: provas adversariais E os caminhos legítimos do app
--  Somente num Postgres descartável, depois de instalar.sh.
--  psql "$DB" -v ON_ERROR_STOP=1 -f este-arquivo.sql
--  Cada falha levanta exceção. Todas as linhas e helpers revertem.
-- ============================================================
begin;

create function pg_temp.recusa(comando text, estados text[]) returns void
language plpgsql security invoker as $$
begin
  begin
    execute comando;
  exception when others then
    if sqlstate = any(estados) then return; end if;
    raise; -- erro de sintaxe/permissão inesperado não vale como prova
  end;
  raise exception 'DB-1/DB-2: comando indevido passou: %', comando;
end;
$$;

create function pg_temp.nao_altera(comando text) returns void
language plpgsql security invoker as $$
declare n bigint;
begin
  execute comando;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'DB-1/DB-2: mudou % linha(s): %', n, comando; end if;
end;
$$;

insert into auth.users (id) values
  ('d1000000-0000-0000-0000-000000000001'),
  ('d1000000-0000-0000-0000-000000000002'),
  ('d1000000-0000-0000-0000-000000000003');
insert into public.perfis (user_id, display_name, username, estante_visivel) values
  ('d1000000-0000-0000-0000-000000000001', 'Prova A', 'prova_d1a', 'amigos'),
  ('d1000000-0000-0000-0000-000000000002', 'Prova B', 'prova_d1b', 'amigos'),
  ('d1000000-0000-0000-0000-000000000003', 'Prova C', 'prova_d1c', 'publico');
insert into public.obras (id, user_id, name) values
  ('d2000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'Obra A'),
  ('d2000000-0000-0000-0000-000000000002', 'd1000000-0000-0000-0000-000000000002', 'Obra B'),
  ('d2000000-0000-0000-0000-000000000003', 'd1000000-0000-0000-0000-000000000003', 'Obra C'),
  ('d2000000-0000-0000-0000-000000000004', 'd1000000-0000-0000-0000-000000000001', 'Outra obra A');
-- Só a preparação privilegiada representa uma amizade já existente.
-- Os novos convites/aceites abaixo usam a mesma role e API do cliente.
insert into public.amizades (de, para, status) values
  ('d1000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000003', 'aceita');

do $$
declare
  a uuid := 'd1000000-0000-0000-0000-000000000001';
  b uuid := 'd1000000-0000-0000-0000-000000000002';
  c uuid := 'd1000000-0000-0000-0000-000000000003';
  convite uuid;
  alteracao text;
  n bigint;
begin
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', a::text, true);

  -- INSERT explícito não pode escolher aceita, nem se passar por B.
  perform pg_temp.recusa(format(
    'insert into public.amizades (de, para, status) values (%L, %L, ''aceita'')', a, b), array['42501']);
  perform pg_temp.recusa(format(
    'insert into public.amizades (de, para) values (%L, %L)', b, c), array['42501']);
  insert into public.amizades (de, para) values (a, b) returning id into convite;
  if (select status from public.amizades where id = convite) <> 'pendente' then
    raise exception 'DB-1: convite normal nao nasceu pendente';
  end if;

  perform pg_temp.recusa(format(
    'insert into public.amizades (de, para) values (%L, %L)', a, b), array['23505']);
  perform pg_temp.nao_altera(format(
    'update public.amizades set status = ''aceita'' where id = %L', convite));

  -- UPSERT não é um atalho para o remetente aceitar o próprio convite.
  perform pg_temp.recusa(format(
    'insert into public.amizades (id, de, para) values (%L, %L, %L)
     on conflict (id) do update set status = ''aceita''', convite, a, b), array['42501']);

  perform set_config('request.jwt.claim.sub', c::text, true);
  perform pg_temp.nao_altera(format(
    'update public.amizades set status = ''aceita'' where id = %L', convite));
  perform pg_temp.nao_altera(format('delete from public.amizades where id = %L', convite));

  perform set_config('request.jwt.claim.sub', b::text, true);
  if public.pode_ver_estante(a) then raise exception 'DB-1: pendente deu acesso de amigo'; end if;
  perform pg_temp.recusa(format(
    'insert into public.amizades (de, para) values (%L, %L)', b, a), array['23505']);

  -- Cada campo imutável, incluindo o ataque de substituir de por C.
  foreach alteracao in array array[
    format('de = %L', c), format('para = %L', c),
    'id = gen_random_uuid()', 'created_at = created_at + interval ''1 second'''
  ] loop
    perform pg_temp.recusa(format(
      'update public.amizades set status = ''aceita'', %s where id = %L', alteracao, convite),
      array['23514']);
  end loop;
  perform pg_temp.recusa(format(
    'update public.amizades set status = ''pendente'' where id = %L', convite), array['23514']);
  perform pg_temp.recusa(format(
    'insert into public.amizades (id, de, para, status) values (%L, %L, %L, ''aceita'')
     on conflict (id) do update set de = excluded.de, status = excluded.status', convite, b, c),
    array['42501']);

  -- O UPDATE idêntico ao socialService continua aceitando.
  update public.amizades set status = 'aceita' where id = convite;
  get diagnostics n = row_count;
  if n <> 1 or not public.pode_ver_estante(a) then
    raise exception 'DB-1: destinatario nao conseguiu aceitar/acessar a estante';
  end if;
  -- Aceite repetido ou reabertura de aceita são zero linhas (RLS).
  perform pg_temp.nao_altera(format(
    'update public.amizades set status = ''aceita'' where id = %L', convite));
  perform pg_temp.nao_altera(format(
    'update public.amizades set status = ''pendente'' where id = %L', convite));

  -- Os dois lados podem desfazer. Destinatário também recusa pendente.
  delete from public.amizades where id = convite;
  if not found then raise exception 'DB-1: destinatario nao desfez amizade'; end if;
  perform set_config('request.jwt.claim.sub', a::text, true);
  insert into public.amizades (de, para) values (a, b) returning id into convite;
  perform set_config('request.jwt.claim.sub', b::text, true);
  delete from public.amizades where id = convite;
  if not found then raise exception 'DB-1: destinatario nao recusou convite'; end if;
  perform set_config('request.jwt.claim.sub', a::text, true);
  insert into public.amizades (de, para) values (a, b) returning id into convite;
  delete from public.amizades where id = convite;
  if not found then raise exception 'DB-1: remetente nao cancelou convite'; end if;
  insert into public.amizades (de, para) values (a, b) returning id into convite;
  perform set_config('request.jwt.claim.sub', b::text, true);
  update public.amizades set status = 'aceita' where id = convite;
  perform set_config('request.jwt.claim.sub', a::text, true);
  delete from public.amizades where id = convite;
  if not found then raise exception 'DB-1: remetente nao desfez amizade'; end if;

  -- Bloquear desfaz a aceita e impede recriação nos DOIS sentidos.
  insert into public.amizades (de, para) values (a, b) returning id into convite;
  perform set_config('request.jwt.claim.sub', b::text, true);
  update public.amizades set status = 'aceita' where id = convite;
  perform public.bloquear(a);
  if exists (select 1 from public.amizades where id = convite) then
    raise exception 'DB-1: bloquear deixou a amizade';
  end if;
  perform pg_temp.recusa(format(
    'insert into public.amizades (de, para) values (%L, %L)', b, a), array['42501']);
  perform set_config('request.jwt.claim.sub', a::text, true);
  perform pg_temp.recusa(format(
    'insert into public.amizades (de, para) values (%L, %L)', a, b), array['42501']);

  -- Linha antiga/inconsistente de convite: mesmo existindo não aceita.
  reset role;
  insert into public.amizades (de, para) values (a, b) returning id into convite;
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', b::text, true);
  perform pg_temp.nao_altera(format(
    'update public.amizades set status = ''aceita'' where id = %L', convite));
  if (select status from public.amizades where id = convite) <> 'pendente' then
    raise exception 'DB-1: convite bloqueado virou aceita';
  end if;
  reset role;
end;
$$;

do $$
declare
  a uuid := 'd1000000-0000-0000-0000-000000000001';
  b uuid := 'd1000000-0000-0000-0000-000000000002';
  oa uuid := 'd2000000-0000-0000-0000-000000000001';
  ob uuid := 'd2000000-0000-0000-0000-000000000002';
  oc uuid := 'd2000000-0000-0000-0000-000000000003';
  oa2 uuid := 'd2000000-0000-0000-0000-000000000004';
begin
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', a::text, true);

  -- Alvo privado e alvo legível pela conta: visibilidade não é autoria.
  if not exists (select 1 from public.obras where id = oc) then
    raise exception 'DB-2: fixture precisa de obra alheia visivel para A';
  end if;
  perform pg_temp.recusa(format(
    'insert into public.obras_notas (obra_id, user_id, texto) values (%L, %L, ''plantada'')', ob, a),
    array['42501']);
  perform pg_temp.recusa(format(
    'insert into public.obras_notas (obra_id, user_id, texto) values (%L, %L, ''plantada'')', oc, a),
    array['42501']);

  -- INSERT + UPDATE por UPSERT de obra_id, como salvarNota do app.
  insert into public.obras_notas (obra_id, user_id, texto, publica) values (oa, a, 'primeira', false)
    on conflict (obra_id) do update set texto = excluded.texto, publica = excluded.publica;
  insert into public.obras_notas (obra_id, user_id, texto, publica) values (oa, a, 'editada', true)
    on conflict (obra_id) do update set texto = excluded.texto, publica = excluded.publica;
  if not exists (select 1 from public.obras_notas where obra_id = oa and texto = 'editada' and publica) then
    raise exception 'DB-2: salvar/editar/publicar a propria nota falhou';
  end if;

  perform pg_temp.recusa(format(
    'update public.obras_notas set obra_id = %L where obra_id = %L', ob, oa), array['42501']);
  perform pg_temp.recusa(format(
    'update public.obras_notas set user_id = %L where obra_id = %L', b, oa), array['42501']);
  perform pg_temp.recusa(format(
    'update public.obras_notas set obra_id = %L, user_id = %L where obra_id = %L', ob, b, oa),
    array['42501']);
  perform pg_temp.recusa(format(
    'insert into public.obras_notas (obra_id, user_id, texto) values (%L, %L, ''plantada'')
     on conflict (obra_id) do update set obra_id = %L', oa, a, ob), array['42501']);

  perform set_config('request.jwt.claim.sub', b::text, true);
  if exists (select 1 from public.obras_notas where obra_id = oa) then
    raise exception 'DB-2: B leu a nota de A';
  end if;
  perform pg_temp.recusa(format(
    'insert into public.obras_notas (obra_id, user_id, texto) values (%L, %L, ''ocupada'')
     on conflict (obra_id) do update set texto = excluded.texto', oa, b), array['42501']);
  perform pg_temp.nao_altera(format('delete from public.obras_notas where obra_id = %L', oa));
  insert into public.obras_notas (obra_id, user_id, texto) values (ob, b, 'nota de B')
    on conflict (obra_id) do update set texto = excluded.texto;
  if not found then raise exception 'DB-2: tentativa de reserva impediu B de salvar'; end if;

  -- A FK protege também operações privilegiadas que contornam a RLS.
  reset role;
  perform pg_temp.recusa(format(
    'insert into public.obras_notas (obra_id, user_id) values (%L, %L)', oc, a), array['23503']);
  perform pg_temp.recusa(format(
    'update public.obras_notas set obra_id = %L where obra_id = %L', oc, oa), array['23503']);
  perform pg_temp.recusa(format(
    'update public.obras_notas set user_id = %L where obra_id = %L', b, oa), array['23503']);
  perform pg_temp.recusa(format(
    'update public.obras set user_id = %L where id = %L', b, oa), array['23503']);

  set local role authenticated;
  perform set_config('request.jwt.claim.sub', a::text, true);
  delete from public.obras_notas where obra_id = oa;
  if not found then raise exception 'DB-2: apagar a propria nota falhou'; end if;
  insert into public.obras_notas (obra_id, user_id, texto) values (oa2, a, 'apaga com a obra');
  delete from public.obras where id = oa2;
  if not found or exists (select 1 from public.obras_notas where obra_id = oa2) then
    raise exception 'DB-2: apagar obra nao removeu a nota por cascade';
  end if;
  reset role;
end;
$$;

-- Sem privilégio de chamada externa; gatilho não pode ganhar DEFINER.
do $$
begin
  if has_function_privilege('authenticated', 'public.amizades_validar_aceite()', 'execute')
     or has_function_privilege('anon', 'public.amizades_validar_aceite()', 'execute')
     or (select prosecdef from pg_proc where oid = 'public.amizades_validar_aceite()'::regprocedure) then
    raise exception 'DB-1: gatilho ficou chamavel ou privilegiado';
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.obras_notas'::regclass
    and conname = 'obras_notas_obra_dono_fkey' and convalidated) then
    raise exception 'DB-2: FK nao esta validada';
  end if;
end;
$$;

rollback;
select 'todas as provas de consentimento e autoria passaram' as resultado;
