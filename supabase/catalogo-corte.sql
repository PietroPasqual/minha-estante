-- ============================================================
--  O corte: `vincular_midia` e `registrar_total` saem do navegador
--
--  EM PRODUÇÃO, É O ÚLTIMO PASSO DO CATÁLOGO, E SÓ DEPOIS DE:
--    1. o `catalogo-verificado.sql` rodado;
--    2. a Edge Function `catalogo-verificado` publicada (Actions →
--       "Publicar Edge Function"), com o segredo `TMDB_KEY` no painel;
--    3. o app novo publicado — o que chama a Edge Function e não chama
--       mais essas duas funções;
--    4. um teste de verdade: escolher uma sugestão no formulário e ver a
--       obra vinculada (docs/seguranca/SECURITY-PRODUCTION-CHECKLIST.md, seção 1).
--
--  Rodar antes disso não quebra o app antigo — o `midiasService` trata
--  qualquer erro como "sem vínculo" e a obra salva do mesmo jeito —, mas
--  toda obra nova ficaria sem catálogo até o app novo chegar.
--
--  Na instalação limpa ele roda logo depois da matriz de privilégios:
--  o banco novo nasce no estado final, que é o que o app do repositório
--  espera.
--
--  ---------- o que faz ----------
--  Tira o EXECUTE das duas de todo papel do navegador. Não apaga as
--  funções: elas ficam para o rollback controlado (rodapé), e sem
--  EXECUTE não gravam nada. E deixa o marco `catalogo_so_servidor` em
--  `interno.marcos`: o `catalogo-com-fronteira.sql` e o
--  `definer-privilegio-minimo.sql` o leem, e por isso rodar um deles de
--  novo depois do corte NÃO reabre as duas.
--
--  `registrar_busca` e `marcar_busca` continuam com o app: são sinais de
--  busca (o termo e o contador), já com limite e mescla no
--  `catalogo-com-fronteira.sql`, e a leitura do cache confere o título
--  no aparelho de quem lê.
-- ============================================================

do $$
begin
  if to_regclass('interno.marcos') is null then
    raise exception 'rode antes o limites-de-uso.sql';
  end if;
  if to_regprocedure('public.registrar_catalogo_verificado(uuid, text, text, jsonb, text, text[], text, text, text[], integer, text, boolean, integer, text)') is null
     or to_regprocedure('public.preparar_consulta_catalogo(uuid, text, text, text)') is null then
    raise exception 'rode antes o catalogo-verificado.sql — e publique a Edge Function e o app novo';
  end if;
end $$;

insert into interno.marcos (nome) values ('catalogo_so_servidor')
on conflict (nome) do nothing;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.vincular_midia(jsonb, text, text, text[], text, text, text[], integer, text, boolean, text)',
    'public.registrar_total(uuid, integer, text)'
  ] loop
    if to_regprocedure(f) is null then
      raise notice 'não existe neste banco (ignorada): %', f;
      continue;
    end if;
    execute format('revoke all on function %s from public', f);
    execute format('revoke all on function %s from anon', f);
    execute format('revoke all on function %s from authenticated', f);
  end loop;
end $$;

-- Esperado: marco true, logado_vincula false, logado_registra_total
-- false, anon_vincula false, servidor_grava true.
select
  exists (select 1 from interno.marcos where nome = 'catalogo_so_servidor')      as marco,
  coalesce(has_function_privilege('authenticated',
    to_regprocedure('public.vincular_midia(jsonb, text, text, text[], text, text, text[], integer, text, boolean, text)'),
    'EXECUTE'), false)                                                          as logado_vincula,
  coalesce(has_function_privilege('authenticated',
    to_regprocedure('public.registrar_total(uuid, integer, text)'), 'EXECUTE'), false)
                                                                                as logado_registra_total,
  coalesce(has_function_privilege('anon',
    to_regprocedure('public.vincular_midia(jsonb, text, text, text[], text, text, text[], integer, text, boolean, text)'),
    'EXECUTE'), false)                                                          as anon_vincula,
  exists (select 1 from pg_roles where rolname = 'service_role')
    and has_function_privilege('service_role',
      'public.registrar_catalogo_verificado(uuid, text, text, jsonb, text, text[], text, text, text[], integer, text, boolean, integer, text)',
      'EXECUTE')                                                                as servidor_grava;

-- ---------- para desfazer (só junto com o app antigo) ----------
-- O app do repositório não chama mais as duas; reabrir sem voltar o app
-- não devolve vínculo nenhum. Com o app antigo publicado:
--   delete from interno.marcos where nome = 'catalogo_so_servidor';
--   grant execute on function public.vincular_midia(jsonb, text, text, text[], text, text, text[], integer, text, boolean, text) to authenticated;
--   grant execute on function public.registrar_total(uuid, integer, text) to authenticated;
