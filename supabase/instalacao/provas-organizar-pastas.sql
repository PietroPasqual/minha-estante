-- Execute somente no banco descartável criado por instalar.sh.
-- As identidades, obras e configurações abaixo revertem no fim.
begin;
create function pg_temp.exigir(ok boolean, mensagem text) returns void
language plpgsql as $$ begin
  if ok is distinct from true then raise exception '%', mensagem; end if;
end $$;
create function pg_temp.recusa(comando text, estado text) returns void
language plpgsql security invoker as $$ begin
  begin execute comando;
  exception when others then if sqlstate = estado then return; end if; raise; end;
  raise exception 'Comando indevido aceito: %', comando;
end $$;
insert into auth.users(id) values
('e1000000-0000-0000-0000-000000000001'), ('e1000000-0000-0000-0000-000000000002');
insert into public.perfis(user_id,display_name,username,estante_visivel) values
('e1000000-0000-0000-0000-000000000001','Pasta A','teste_pasta_a','privado'),
('e1000000-0000-0000-0000-000000000002','Pasta B','teste_pasta_b','privado');
insert into public.colecoes(user_id,nome,visibilidade,share_id) values
('e1000000-0000-0000-0000-000000000001',' Antiga ','link','e3000000-0000-0000-0000-000000000001'),
('e1000000-0000-0000-0000-000000000001','Destino','privada','e3000000-0000-0000-0000-000000000002'),
('e1000000-0000-0000-0000-000000000002','Alheia','privada','e3000000-0000-0000-0000-000000000003');
insert into public.obras(id,user_id,name,serie,chapter,cover_url,tags) values
('e2000000-0000-0000-0000-000000000001','e1000000-0000-0000-0000-000000000001','Zeta',' Antiga ',28,'https://example.test/z.jpg','{}'),
('e2000000-0000-0000-0000-000000000002','e1000000-0000-0000-0000-000000000001','Alfa',' Antiga ',15,'https://example.test/a.jpg','{}'),
('e2000000-0000-0000-0000-000000000003','e1000000-0000-0000-0000-000000000002','De outra conta','Alheia',1,null,'{}'),
('e2000000-0000-0000-0000-000000000004','e1000000-0000-0000-0000-000000000001','Arquivo',' Antiga ',1,null,'{_arquivada}');

set local role authenticated;
select set_config('request.jwt.claim.sub','e1000000-0000-0000-0000-000000000001',true);
select pg_temp.exigir((select capas_obras='{}' and ordem_obras='{}' from public.colecoes where nome=' Antiga '), 'Padrão mudou pastas antigas');
update public.colecoes set capas_obras=array['e2000000-0000-0000-0000-000000000002'::uuid], ordem_obras=array[
'e2000000-0000-0000-0000-000000000001'::uuid,'e2000000-0000-0000-0000-000000000002'::uuid] where nome=' Antiga ';
select pg_temp.exigir((select share_id='e3000000-0000-0000-0000-000000000001' and visibilidade='link' from public.colecoes where nome=' Antiga '), 'Token ou publicação alterados');
select pg_temp.recusa($q$update public.colecoes set capa_url='javascript:alert(1)' where nome=' Antiga '$q$,'23514');
select pg_temp.recusa($q$update public.colecoes set capas_obras=array_fill(gen_random_uuid(),array[4]) where nome=' Antiga '$q$,'23514');
select pg_temp.exigir((select count(*)=0 from public.colecoes where nome='Alheia'), 'Pasta de outra conta ficou visível');
with alteradas as (update public.colecoes set capa_url='https://example.test/invasao.jpg' where nome='Alheia' returning *)
select pg_temp.exigir((select count(*)=0 from alteradas), 'Alterou capa de outra conta');

set local role anon;
select set_config('request.jwt.claim.sub','',true);
select pg_temp.exigir((select array_agg(name)=array['Zeta','Alfa'] from public.colecao_publica('e3000000-0000-0000-0000-000000000001')), 'Link não respeita ordem ou vaza arquivo');
select pg_temp.exigir((select count(*)=0 from public.colecao_publica('e3000000-0000-0000-0000-000000000002')), 'Pasta privada vazou');
select pg_temp.recusa($q$select public.mover_obras_pasta('{}',null)$q$,'42501');

set local role authenticated;
select set_config('request.jwt.claim.sub','e1000000-0000-0000-0000-000000000001',true);
update public.colecoes set visibilidade='perfil' where nome=' Antiga ';
select pg_temp.exigir((select array_agg(name)=array['Zeta','Alfa'] from public.lista_do_perfil('e1000000-0000-0000-0000-000000000001',' Antiga ')), 'Perfil não respeita sequência');
select pg_temp.exigir((select capas=array['https://example.test/a.jpg','https://example.test/z.jpg'] from public.listas_do_perfil('e1000000-0000-0000-0000-000000000001')), 'Perfil ignorou as obras escolhidas para a pilha');
select set_config('request.jwt.claim.sub','e1000000-0000-0000-0000-000000000002',true);
select pg_temp.exigir((select count(*)=0 from public.lista_do_perfil('e1000000-0000-0000-0000-000000000001',' Antiga ')), 'Lista contornou privacidade da estante');
select set_config('request.jwt.claim.sub','e1000000-0000-0000-0000-000000000001',true);
select pg_temp.recusa($q$select public.mover_obras_pasta(array['e2000000-0000-0000-0000-000000000001'::uuid],'Alheia')$q$,'22023');
select pg_temp.exigir((select serie=' Antiga ' from public.obras where id='e2000000-0000-0000-0000-000000000001'), 'Destino inválido alterou a origem');
select pg_temp.exigir(jsonb_array_length(public.mover_obras_pasta(array[
'e2000000-0000-0000-0000-000000000001'::uuid,'e2000000-0000-0000-0000-000000000002'::uuid,
'e2000000-0000-0000-0000-000000000003'::uuid,'e2000000-0000-0000-0000-000000000004'::uuid], 'Destino'))=3, 'Moveu obra de outra conta ou perdeu selecionada');
select pg_temp.exigir((select chapter=28 and serie='Destino' from public.obras where id='e2000000-0000-0000-0000-000000000001'), 'Movimento alterou progresso');
select pg_temp.exigir((select count(*)=1 from public.colecoes where nome=' Antiga '), 'Apagou a pasta esvaziada');
select public.mover_obras_pasta(array['e2000000-0000-0000-0000-000000000001'::uuid], null);
select pg_temp.exigir((select serie is null from public.obras where id='e2000000-0000-0000-0000-000000000001'), 'Retirar da pasta falhou');
reset role;
select pg_temp.exigir((select serie='Alheia' from public.obras where id='e2000000-0000-0000-0000-000000000003'), 'RPC alterou obra alheia');
-- JSONB escalar não sofre o limite de 1000 linhas de respostas REST.
insert into public.obras(user_id,name,serie)
select 'e1000000-0000-0000-0000-000000000001','Lote ' || n,' Antiga ' from generate_series(1,1001) n;
set local role authenticated;
select pg_temp.exigir(jsonb_array_length(public.mover_obras_pasta(
(select array_agg(id) from public.obras where serie=' Antiga '), 'Destino'))=1001, 'Lote grande truncado');
rollback;
\echo 'todas as provas de organização de pastas passaram'
