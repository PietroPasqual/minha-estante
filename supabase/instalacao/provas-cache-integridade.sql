-- Somente no banco descartável. Fixtures próprias; tudo reverte no fim.
begin;
insert into auth.users (id) values ('e1000000-0000-0000-0000-000000000001');
insert into public.midias (id, tipo, titulo, titulo_alt, total, ids_externos) values
 ('e2000000-0000-0000-0000-000000000001', 'manga', 'Prova Integridade', array['Prōva alternativa!'], 120, '{}'),
 ('e2000000-0000-0000-0000-000000000002', 'anime', 'Prova Integridade', '{}', 12, '{}'),
 ('e2000000-0000-0000-0000-000000000003', 'manga', 'Outra Integridade', '{}', 999, '{}'),
 ('e2000000-0000-0000-0000-000000000004', 'manga', 'Prova Integridade Extra', '{}', 777, '{}');

-- Entradas antigas inválidas: a leitura precisa proteger antes de nova escrita.
insert into public.buscas (termo, tipo, midias) values
 ('prova integridade', 'manga', array['e2000000-0000-0000-0000-000000000002'::uuid,
  'e2000000-0000-0000-0000-000000000003'::uuid, 'e2000000-0000-0000-0000-000000000001'::uuid]),
 ('prova alternativa', 'manga', array['e2000000-0000-0000-0000-000000000001'::uuid]);

do $$
declare
  m uuid := 'e2000000-0000-0000-0000-000000000001';
  anime uuid := 'e2000000-0000-0000-0000-000000000002';
  outra uuid := 'e2000000-0000-0000-0000-000000000003';
  prefixo uuid := 'e2000000-0000-0000-0000-000000000004';
  ids uuid[];
  vezes integer;
  i integer;
begin
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000001', true);
  select array_agg(id) into ids from public.busca_em_cache('prova integridade', 'manga');
  if ids is distinct from array[m] then raise exception 'cache: leu tipo/título errado: %', ids; end if;
  select array_agg(id) into ids from public.busca_em_cache('prova alternativa', 'manga');
  if ids is distinct from array[m] then raise exception 'cache: perdeu alias normalizado: %', ids; end if;

  -- Escrita aceita a identidade certa uma vez e poda referências antigas.
  perform public.registrar_busca('prova integridade', 'manga', array[anime, outra, prefixo, null, m, m]);
  reset role;
  if (select midias from public.buscas where termo='prova integridade' and tipo='manga') is distinct from array[m]
    then raise exception 'cache: merge reteve referência inválida/repetida'; end if;
  select b.vezes into vezes from public.buscas b where termo='prova integridade' and tipo='manga';
  set local role authenticated;
  perform public.registrar_busca('prova integridade', 'manga', array[anime, outra, prefixo]);
  perform public.registrar_busca('prova', 'manga', array[m]);
  perform public.registrar_busca('prova integridade', 'manga', null);
  perform public.registrar_busca('prova integridade', 'manga', '{}'::uuid[]);
  perform public.registrar_busca('prova integridade', 'manga', array_fill(m, array[21]));
  perform public.registrar_busca('Prova Integridade!', 'manga', array[m]);
  perform public.registrar_busca('prova integridade', 'inexistente', array[m]);
  reset role;
  if (select b.vezes from public.buscas b where termo='prova integridade' and tipo='manga') <> vezes
    then raise exception 'cache: escrita inválida alterou contador/entrada'; end if;
  if exists (select 1 from public.buscas where termo='prova') then raise exception 'cache: prefixo foi aceito'; end if;

  -- Homônimo está FORA dos IDs enviados, mas ainda torna o total ambíguo.
  insert into public.midias (id, tipo, titulo, total, ids_externos) values
    ('e2000000-0000-0000-0000-000000000005', 'manga', 'Prova Integridade', 888, '{}');
  set local role authenticated;
  if exists(select 1 from public.busca_em_cache('prova integridade', 'manga'))
    then raise exception 'cache: preferência do cliente resolveu homônimo'; end if;
  -- Alias específico continua útil mesmo com título principal ambíguo.
  select array_agg(id) into ids from public.busca_em_cache('prova alternativa', 'manga');
  if ids is distinct from array[m] then raise exception 'cache: recusou alias inequívoco'; end if;
  reset role;
  update public.buscas set em = now() - interval '8 days' where termo='prova alternativa';
  set local role authenticated;
  if exists(select 1 from public.busca_em_cache('prova alternativa', 'manga'))
    then raise exception 'cache: prazo deixou de funcionar'; end if;
  reset role;

  -- Regras internas não viram nova API.
  if has_function_privilege('authenticated', 'interno.busca_titulo_confere(text,text,text[])', 'EXECUTE')
     or has_function_privilege('anon', 'public.registrar_busca(text,text,uuid[])', 'EXECUTE')
     or has_table_privilege('authenticated', 'public.buscas', 'SELECT')
     or has_table_privilege('authenticated', 'public.buscas', 'INSERT')
    then raise exception 'cache: permissão ampliada'; end if;
end $$;
select 'todas as provas de integridade do cache passaram';
rollback;
