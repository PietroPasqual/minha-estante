-- ============================================================
--  Ranking da semana — quem leu mais DESDE SEGUNDA, entre amigos
--
--  PARA REVISAR E RODAR no editor SQL do painel. Não depende de
--  nenhum arquivo além do esquema de base (`leituras`, `obras`,
--  `amizades`, `perfis`, `ha_bloqueio`).
--
--  ---------- por que o ranking precisava de um recorte semanal ----------
--  O ranking "Geral" mede o acumulado da vida inteira: quem usa o app
--  há dois anos tem cinco mil capítulos e nunca perde o primeiro lugar.
--  Um recorte que zera toda segunda dá a qualquer amigo a chance de
--  ganhar a semana — é a mesma ideia da meta semanal, levada à disputa.
--
--  ---------- por que SECURITY DEFINER aqui ----------
--  A `leituras` só é legível pelo próprio dono ("dono pode ver suas
--  leituras"), e isso fica como está: abrir a tabela para amigos
--  entregaria o histórico de leitura linha a linha, com hora. Esta
--  função entrega só a SOMA da semana por tipo, e só de quem a estante
--  de obras já deixaria o chamador ver — a condição abaixo é a mesma da
--  política "amigos veem obras" de `obras`: amizade aceita, estante que
--  não é 'privado' e nenhum bloqueio entre os dois.
--
--  ---------- a semana é a do app ----------
--  Segunda-feira à 1h, no fuso de quem pergunta — a mesma virada da
--  meta semanal (`HORA_DA_VIRADA` em lib/meta.js): quem lê até tarde na
--  madrugada de domingo não vê o placar zerar no meio da leitura. O fuso vem do aparelho, como na
--  `estatisticas_publicas`; um fuso inválido cai em UTC em vez de
--  derrubar a função.
-- ============================================================

create or replace function public.ranking_semanal_dos_amigos(p_fuso text default 'UTC')
returns table (user_id uuid, por_tipo jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  eu     uuid := (select auth.uid());
  fuso   text := 'UTC';
  inicio timestamptz;
begin
  if eu is null then
    return;
  end if;

  if p_fuso is not null and exists (select 1 from pg_catalog.pg_timezone_names where name = p_fuso) then
    fuso := p_fuso;
  end if;
  inicio := ((date_trunc('week', (now() at time zone fuso) - interval '1 hour')
              + interval '1 hour') at time zone fuso);

  return query
  with quem as (
    select eu as uid
    union
    select case when a.de = eu then a.para else a.de end
      from public.amizades a
     where a.status = 'aceita'
       and (a.de = eu or a.para = eu)
  ),
  visiveis as (
    select q.uid
      from quem q
     where q.uid = eu
        or (
          not public.ha_bloqueio(eu, q.uid)
          and coalesce((select p.estante_visivel from public.perfis p where p.user_id = q.uid), 'amigos') <> 'privado'
        )
  ),
  somas as (
    select l.user_id, coalesce(o.tipo, 'manga') as tipo, sum(l.delta) as soma
      from public.leituras l
      join visiveis v on v.uid = l.user_id
      left join public.obras o on o.id = l.obra_id
     where l.created_at >= inicio
       and l.delta > 0
     group by l.user_id, coalesce(o.tipo, 'manga')
  )
  select s.user_id, jsonb_object_agg(s.tipo, s.soma)
    from somas s
   group by s.user_id;
end;
$$;

revoke all on function public.ranking_semanal_dos_amigos(text) from public, anon;
grant execute on function public.ranking_semanal_dos_amigos(text) to authenticated;

-- ---------- conferência ----------
-- Deve listar a função com security_definer = true.
select p.proname, p.prosecdef as security_definer
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname = 'ranking_semanal_dos_amigos';
