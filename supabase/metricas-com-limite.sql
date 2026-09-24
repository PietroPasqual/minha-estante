-- ============================================================
--  Os contadores de visita deixam de aceitar qualquer número
--
--  PARA REVISAR E RODAR no editor SQL do painel, DEPOIS do
--  `limites-de-uso.sql`. Idempotente. Não zera nem altera nenhum total
--  que já exista em `visitas`.
--
--  ---------- o que estava aberto ----------
--  `registrar_visita(dono_id)` somava 1 no contador de QUALQUER uuid,
--  quantas vezes a conta quisesse — inclusive o da própria conta e o de
--  quem a bloqueou. `registrar_visita_share(share)` faz o mesmo para
--  quem tem o link, sem conta nenhuma.
--
--  Não é vazamento: o número só aparece para o dono ("Quantas
--  visualizações a sua estante recebeu"). É um contador decorativo, e a
--  correção é proporcional a isso.
--
--  ---------- o que NÃO se faz, de propósito ----------
--  Nenhum registro de quem visitou quem. Guardar esse par para
--  deduplicar seria criar exatamente o rastreio que um contador
--  decorativo não justifica. A deduplicação usa um hash do par com um
--  SAL QUE MUDA TODO DIA e é apagado no dia seguinte: enquanto o dia
--  dura, o hash só serve para responder "este par já contou hoje?"; no
--  dia seguinte, sal e hashes somem, e o que sobra é o total — que é o
--  que já existia. Nenhum IP, nenhum user agent.
--
--  Para o link público não há identidade nenhuma (visitante sem conta),
--  então a medida possível é um teto por link e por hora. O número
--  continua aproximado, e o link público continua aberto ao `anon`.
-- ============================================================


-- ------------------------------------------------------------
-- 1) O sal do dia e as chaves vistas
-- ------------------------------------------------------------
create table if not exists interno.visitas_sal (
  dia date primary key,
  sal text not null
);
alter table interno.visitas_sal enable row level security;
revoke all on interno.visitas_sal from public, anon, authenticated;

create table if not exists interno.visitas_vistas (
  chave bytea primary key,
  dia   date  not null
);
create index if not exists visitas_vistas_dia_idx on interno.visitas_vistas (dia);
alter table interno.visitas_vistas enable row level security;
revoke all on interno.visitas_vistas from public, anon, authenticated;


-- ------------------------------------------------------------
-- 2) registrar_visita — uma por visitante, por perfil, por dia
-- ------------------------------------------------------------
-- As regras, na ordem em que custam menos:
--   - sem sessão: recusa (a função nunca foi do visitante sem conta);
--   - a própria estante não conta;
--   - perfil que não existe não ganha linha em `visitas` (antes, um
--     uuid qualquer criava uma);
--   - bloqueio, nos dois sentidos, não conta — quem foi bloqueado não
--     tem por que aparecer nem como número;
--   - 120 por hora por visitante, somando todos os perfis;
--   - o mesmo par só conta uma vez por dia.
create or replace function public.registrar_visita(dono_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid   uuid := auth.uid();
  v_hoje  date := current_date;
  v_sal   text;
  v_novo  integer;
begin
  if v_uid is null then
    raise exception 'precisa estar autenticado' using errcode = '42501';
  end if;
  if dono_id is null or dono_id = v_uid then
    return;
  end if;
  if not exists (select 1 from public.perfis p where p.user_id = dono_id) then
    return;
  end if;
  if public.ha_bloqueio(v_uid, dono_id) then
    return;
  end if;
  if not interno.consumir_limite(v_uid, 'registrar_visita', 120, interval '1 hour') then
    return;
  end if;

  -- O sal nasce na primeira visita do dia, e é nessa hora que o de
  -- ontem (e as chaves de ontem) vão embora. Sem agendamento.
  insert into interno.visitas_sal (dia, sal)
  values (v_hoje, pg_catalog.gen_random_uuid()::text || pg_catalog.gen_random_uuid()::text)
  on conflict (dia) do nothing;
  get diagnostics v_novo = row_count;
  if v_novo = 1 then
    delete from interno.visitas_vistas where dia < v_hoje;
    delete from interno.visitas_sal    where dia < v_hoje;
  end if;

  select s.sal into v_sal from interno.visitas_sal s where s.dia = v_hoje;

  insert into interno.visitas_vistas (chave, dia)
  values (
    pg_catalog.sha256(pg_catalog.convert_to(v_sal || ':' || v_uid::text || ':' || dono_id::text, 'UTF8')),
    v_hoje
  )
  on conflict (chave) do nothing;
  get diagnostics v_novo = row_count;
  if v_novo = 0 then
    return;  -- este par já contou hoje
  end if;

  insert into public.visitas (dono, total) values (dono_id, 1)
  on conflict (dono) do update set total = public.visitas.total + 1;
end;
$function$;


-- ------------------------------------------------------------
-- 3) registrar_visita_share — continua do visitante, com teto
-- ------------------------------------------------------------
-- Continua executável pelo `anon`: é o contador do link que se abre sem
-- conta, e tirar isso quebraria o recurso. O que muda:
--   - o dono abrindo o próprio link (logado) não conta;
--   - no máximo 30 por hora por link. Quem tem o uuid e chama em laço
--     infla, no máximo, 30 por hora — e não um milhão;
--   - link desligado continua sem contar (era assim).
create or replace function public.registrar_visita_share(share uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_dono uuid;
begin
  select s.user_id into v_dono
    from public.perfis_share s
   where s.share_id = share
     and s.share_enabled = true;

  if v_dono is null then
    return;
  end if;
  if auth.uid() is not distinct from v_dono then
    return;
  end if;
  if not interno.consumir_limite(v_dono, 'visita_share', 30, interval '1 hour') then
    return;
  end if;

  insert into public.visitas (dono, total) values (v_dono, 1)
  on conflict (dono) do update set total = public.visitas.total + 1;
end;
$function$;


-- ------------------------------------------------------------
-- 4) Quem pode chamar, e a tabela
-- ------------------------------------------------------------
revoke all on function public.registrar_visita(uuid) from public;
revoke all on function public.registrar_visita(uuid) from anon;
revoke all on function public.registrar_visita(uuid) from authenticated;
grant execute on function public.registrar_visita(uuid) to authenticated;

-- A de link público: anon E authenticated, de propósito.
revoke all on function public.registrar_visita_share(uuid) from public;
revoke all on function public.registrar_visita_share(uuid) from anon;
revoke all on function public.registrar_visita_share(uuid) from authenticated;
grant execute on function public.registrar_visita_share(uuid) to anon, authenticated;

-- `visitas` não tem política de escrita, então a RLS já nega. Tirar o
-- grant é a segunda tranca, para o dia de uma política permissiva por
-- engano. A leitura do próprio total (política "dono ve suas
-- visualizacoes") continua.
revoke insert, update, delete, truncate on public.visitas from anon, authenticated;


-- ------------------------------------------------------------
-- 5) Conferência
-- ------------------------------------------------------------
-- Esperado: anon_visita false, logado_visita true, anon_share true,
-- logado_escreve_visitas false, tabelas_internas 2.
select
  has_function_privilege('anon', 'public.registrar_visita(uuid)', 'EXECUTE')          as anon_visita,
  has_function_privilege('authenticated', 'public.registrar_visita(uuid)', 'EXECUTE') as logado_visita,
  has_function_privilege('anon', 'public.registrar_visita_share(uuid)', 'EXECUTE')    as anon_share,
  has_table_privilege('authenticated', 'public.visitas', 'UPDATE')                     as logado_escreve_visitas,
  (select count(*) from pg_tables
    where schemaname = 'interno' and tablename in ('visitas_sal', 'visitas_vistas'))  as tabelas_internas;

-- ---------- para desfazer ----------
-- Volta às versões de `esquema-atual.sql` (seção "Funções"): cole as
-- duas `create or replace function public.registrar_visita...` de lá e
--   grant execute on function public.registrar_visita(uuid) to authenticated;
--   drop table if exists interno.visitas_vistas;
--   drop table if exists interno.visitas_sal;
