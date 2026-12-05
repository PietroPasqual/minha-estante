-- ============================================================
--  Fecha o EXECUTE do `anon` nas funções que só o app logado usa
--
--  Cole no SQL Editor do painel e execute. Pode rodar mais de uma vez:
--  `revoke` de algo já revogado não é erro. No fim sai um relatório
--  dizendo quem ficou com quê.
--
--  ---------- por que o `revoke ... from public` NÃO basta ----------
--  O Supabase configura `alter default privileges ... grant execute on
--  functions to anon, authenticated, service_role` no schema public, e
--  esse direito é concedido DIRETAMENTE ao papel `anon` — não através
--  do PUBLIC. Tirar do PUBLIC deixa o do `anon` intacto.
--
--  Medido num PostgreSQL 16 local: com o privilégio padrão configurado
--  como o Supabase faz, `revoke ... from public` e o papel continuou
--  executando a função; só `revoke ... from anon` negou.
--
--  Vale repetir porque a armadilha foi pisada DUAS vezes: uma quando o
--  busca-cache.sql e o midias.sql revogaram do PUBLIC achando que
--  bastava, e outra em 20/08/2026, numa sonda escrita para conferir
--  justamente isto — ela perguntou pelo PUBLIC e deu alarme sobre o que
--  não importava.
--
--  ---------- a lista virou de EXCEÇÕES, e o motivo é concreto ----------
--  A versão anterior nomeava as funções a fechar. Ela envelheceu: o
--  `atividade_visivel_para` nasceu depois dela, não estava na lista, e
--  ficou aberto ao visitante até 20/08/2026 — meses.
--
--  Uma lista de alvos apodrece a cada função nova; uma lista de
--  exceções, não. Agora fecha-se TUDO, menos as oito que precisam do
--  visitante:
--
--      estante_publica(uuid)        a estante por link
--      colecao_publica(uuid)        a lista por link
--      registrar_visita_share(uuid) o contador de visita daquele link
--      nick_disponivel(text)        o aviso de @nick no cadastro, que
--                                   roda antes de existir sessão
--      resumo_publico(uuid)         a prévia do link, montada pelo
--                                   rastreador do WhatsApp/Discord
--      aparencia_publica(uuid)      a cor, o título e a vitrine do
--                                   link (aparencia-perfil.sql). Nasceu
--                                   depois desta lista e ficou de fora:
--                                   rodar este arquivo de novo tiraria
--                                   a aparência de toda estante pública.
--                                   A matriz completa, função por
--                                   função, está no
--                                   definer-privilegio-minimo.sql.
--      perfil_por_nick(text)        o perfil por estanty.com.br/<nick>,
--      estante_por_nick(text)       sem conta (perfil-sem-login.sql);
--                                   só o que a pessoa marcou "Qualquer
--                                   pessoa"
--
--  Se alguma delas parar de responder para visitante, o recurso morre e
--  o sintoma aparece longe daqui.
--
--  ---------- e as de extensão ficam de fora ----------
--  As `unaccent*` moram em `public` mas pertencem ao dono da extensão.
--  Um `revoke` de quem não é dono não faz nada e nem reclama — daria um
--  relatório mentindo que fechou. Elas são normalização de texto: não
--  leem tabela, não escrevem, e nenhum código do app as chama.
-- ============================================================


-- ------------------------------------------------------------
-- 1) Fecha tudo que não é exceção
-- ------------------------------------------------------------
do $$
declare
  f record;
  precisam_do_visitante text[] := array[
    'estante_publica', 'colecao_publica', 'registrar_visita_share',
    'nick_disponivel', 'resumo_publico', 'aparencia_publica',
    -- o perfil pelo endereço, sem conta (perfil-sem-login.sql)
    'perfil_por_nick', 'estante_por_nick'
  ];
begin
  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.prokind = 'f'
       and not (p.proname = any (precisam_do_visitante))
       and not exists (select 1 from pg_depend d
                        where d.objid = p.oid and d.deptype = 'e')
       and has_function_privilege('anon', p.oid, 'EXECUTE')
  loop
    execute format('revoke execute on function %s from anon', f.assinatura);
    execute format('revoke execute on function %s from public', f.assinatura);
    execute format('grant  execute on function %s to authenticated', f.assinatura);
    raise notice 'fechada para o visitante: %', f.assinatura;
  end loop;
end $$;


-- ------------------------------------------------------------
-- 2) O `search_path` da função de gatilho
-- ------------------------------------------------------------
-- O linter aponta `carimbar_updated_at` com search_path mutável. Numa
-- função de gatilho isso importa: ela roda com os privilégios de quem
-- disparou, e um schema plantado na frente do `public` pode fazer uma
-- chamada não qualificada resolver para outra função.
--
-- `set search_path = ''` obriga tudo dentro dela a ser qualificado, que
-- é a recomendação da própria documentação. Se a função usar algo sem
-- schema, ela vai falhar AQUI, e não depois, em produção.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = 'carimbar_updated_at'
  loop
    execute format('alter function %s set search_path = ''''', f.assinatura);
    raise notice 'search_path fixado: %', f.assinatura;
  end loop;
end $$;


-- ------------------------------------------------------------
-- 3) Relatório: quem o visitante ainda pode chamar
-- ------------------------------------------------------------
-- Não muda nada; só mostra. As oito de exceção TÊM de aparecer como
-- abertas — se sumirem, o link público, o cadastro ou a prévia
-- quebraram. É o último comando do arquivo de propósito: o editor do
-- painel mostra o resultado do último, e é este que interessa ver.
select
  p.oid::regprocedure::text as funcao,
  case
    when p.proname in ('estante_publica', 'colecao_publica', 'registrar_visita_share',
                       'nick_disponivel', 'resumo_publico', 'aparencia_publica')
      then 'aberta ao visitante — de propósito'
    when exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
      then 'de extensão — fora do nosso alcance'
    when has_function_privilege('anon', p.oid, 'EXECUTE') then '⚠️ AINDA ABERTA'
    else 'fechada'
  end as situacao,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as logado_executa
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prokind = 'f'
order by 2, 1;
