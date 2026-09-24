-- ============================================================
--  Limite de uso por pessoa — a peça que as RPCs de escrita
--  compartilhada reaproveitam
--
--  PARA REVISAR E RODAR no editor SQL do painel, ANTES de
--  `catalogo-com-fronteira.sql` e `metricas-com-limite.sql`, que chamam
--  a função daqui. Idempotente: rodar de novo não muda nada. Não mexe
--  em linha nenhuma que já exista.
--
--  ---------- o problema ----------
--  `registrar_total`, `registrar_busca`, `vincular_midia`, `marcar_busca`
--  e `registrar_visita` escrevem em dado GLOBAL (catálogo, cache,
--  contadores) e qualquer conta logada as chama quantas vezes quiser. O
--  limite no cliente é sugestão: um `curl` com o token da própria pessoa
--  não passa pelo app. O teto tem de morar no banco, como o `denunciar()`
--  já faz com as dez denúncias por hora.
--
--  ---------- por que um schema `interno` ----------
--  As tabelas daqui não são API. No `public`, o PostgREST as expõe, e a
--  única coisa entre elas e um cliente seria a ausência de política
--  (como a `em_alta`). Num schema que `anon` e `authenticated` não
--  enxergam (sem USAGE), a tabela simplesmente não existe para a API — e
--  o Security Advisor para de reclamar de "RLS sem política". As funções
--  `security definer` do `public`, que são do dono do banco, alcançam
--  tudo aqui normalmente.
--
--  ---------- o que se guarda, e o que NÃO ----------
--  Quem (uuid), qual ação, a janela e quantas chamadas — nada do que foi
--  enviado. Nenhum termo de busca, nenhuma obra, nenhum IP. É o mínimo
--  para o teto funcionar e para responder, depois, "quem estourou o
--  limite de quê". Linha com mais de 7 dias é apagada.
-- ============================================================


-- ------------------------------------------------------------
-- 1) O schema
-- ------------------------------------------------------------
create schema if not exists interno;

-- Novo schema já nasce sem USAGE para ninguém além do dono. Os revokes
-- são a segunda tranca, escrita para o caso de alguém um dia rodar um
-- `grant usage on all schemas` sem pensar.
revoke all on schema interno from public;
revoke all on schema interno from anon, authenticated;

-- ---------- e por que não há `alter default privileges` aqui ----------
-- O Supabase dá privilégios padrão a `anon` e `authenticated` só em
-- `public`. E um `alter default privileges in schema interno revoke ...`
-- NÃO tira o EXECUTE que o Postgres dá a PUBLIC em toda função nova: o
-- revoke por schema só desfaz um grant por schema. Escrevê-lo daria a
-- impressão de uma tranca que não existe. A tranca de verdade é a falta
-- de USAGE acima, mais o `revoke` explícito em cada objeto, abaixo.


-- ------------------------------------------------------------
-- 2) A tabela dos contadores
-- ------------------------------------------------------------
-- `user_id` é DE QUEM é o limite: quem chama, na maioria das ações, ou o
-- dono do link, no contador da estante pública (ali quem chama é
-- visitante sem conta, e não há outra identidade para contar).
--
-- `on delete cascade`: apagar a conta leva os contadores junto. Não há
-- nada aqui que precise sobreviver à pessoa.
create table if not exists interno.limites (
  user_id    uuid        not null references auth.users(id) on delete cascade,
  acao       text        not null,
  janela     timestamptz not null,
  usadas     integer     not null default 0,
  -- Quantas chamadas passaram do teto. É o "log de abuso" mínimo: diz
  -- que houve excesso, em quê e quando, sem guardar o que foi mandado.
  recusadas  integer     not null default 0,
  primary key (user_id, acao, janela)
);

alter table interno.limites drop constraint if exists limites_acao_check;
alter table interno.limites
  add constraint limites_acao_check check (char_length(acao) between 1 and 40);

-- Mesmo fora do `public`: se um dia alguém expuser o schema, a tabela
-- nasce trancada em vez de aberta.
alter table interno.limites enable row level security;
revoke all on interno.limites from public, anon, authenticated;

create index if not exists limites_janela_idx on interno.limites (janela);


-- ------------------------------------------------------------
-- 3) A função
-- ------------------------------------------------------------
-- Devolve `true` quando a chamada cabe no teto e `false` quando não.
-- Conta as duas: a recusada também é registrada, e é isso que faz a
-- linha servir de log.
--
-- ---------- por que quem chama NÃO levanta exceção ----------
-- Uma exceção desfaz a transação inteira — inclusive o `+1` desta
-- função. Um cliente que estoura o limite em laço nunca deixaria rastro.
-- Quem chama devolve em silêncio (ou `null`), e o registro fica.
--
-- ---------- a janela ----------
-- Fixa, alinhada no relógio (`date_bin`), e não deslizante: é um
-- `insert ... on conflict` só, atômico, sem ler o histórico. Deixa uma
-- rajada de 2x o teto passar na virada da janela, o que é aceitável
-- para o que se protege aqui (catálogo e contadores, não senha).
--
-- INVOKER de propósito: quem a chama são funções `security definer`
-- do dono do banco, e ela roda com os direitos delas. Ninguém de fora
-- alcança o schema.
create or replace function interno.consumir_limite(
  p_quem   uuid,
  p_acao   text,
  p_teto   integer,
  p_janela interval
)
returns boolean
language plpgsql
volatile
set search_path = ''
as $function$
declare
  v_inicio timestamptz;
  v_usadas integer;
begin
  -- Sem identidade não há o que contar — e liberar seria abrir a porta
  -- justamente para quem não se identificou.
  if p_quem is null or p_teto is null or p_teto < 1 or p_janela is null then
    return false;
  end if;

  v_inicio := pg_catalog.date_bin(p_janela, pg_catalog.now(),
                                  timestamptz '2000-01-01 00:00:00+00');

  insert into interno.limites as l (user_id, acao, janela, usadas, recusadas)
  values (p_quem, p_acao, v_inicio, 1, 0)
  on conflict (user_id, acao, janela) do update
     set usadas    = l.usadas + 1,
         recusadas = l.recusadas + (case when l.usadas >= p_teto then 1 else 0 end)
  returning l.usadas into v_usadas;

  -- Faxina oportunista, só na primeira chamada de cada janela: é
  -- barata (a chave primária começa por `user_id`) e mantém a tabela do
  -- tamanho de uma semana sem depender de agendamento.
  if v_usadas = 1 then
    delete from interno.limites
     where user_id = p_quem
       and janela < pg_catalog.now() - interval '7 days';
  end if;

  return v_usadas <= p_teto;
end;
$function$;

revoke all on function interno.consumir_limite(uuid, text, integer, interval) from public;
revoke all on function interno.consumir_limite(uuid, text, integer, interval) from anon, authenticated;

-- ---------- os marcos de implantação ----------
-- Uma etapa que FECHA uma porta (o `catalogo-corte.sql`, que tira do
-- navegador as duas funções antigas do catálogo) não pode ser desfeita
-- sem ninguém perceber porque alguém rodou de novo um arquivo anterior
-- — o `catalogo-com-fronteira.sql` e o `definer-privilegio-minimo.sql`
-- dão EXECUTE a essas funções, e rodá-los depois do corte as reabriria.
--
-- Por isso o corte deixa um marco aqui, e os arquivos anteriores o
-- leem antes de devolver o grant. Desfazer o corte de propósito é
-- apagar o marco (ver o rodapé do `catalogo-corte.sql`).
create table if not exists interno.marcos (
  nome text        primary key,
  em   timestamptz not null default now(),
  constraint marcos_nome_check check (char_length(nome) between 1 and 60)
);
alter table interno.marcos enable row level security;
revoke all on interno.marcos from public, anon, authenticated;


-- ------------------------------------------------------------
-- 4) Faxina agendada (opcional)
-- ------------------------------------------------------------
-- A faxina da seção 3 só alcança quem volta. Quem nunca mais chama fica
-- com a linha velha; o agendamento pega esses. Mesmo desenho do
-- `erros-retencao.sql`: sem `pg_cron`, avisa e segue.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule(
      'interno-limites-faxina',
      '41 4 * * *',
      $cmd$ delete from interno.limites where janela < now() - interval '7 days' $cmd$
    );
    raise notice 'interno-limites-faxina agendada (41 4 * * *)';
  else
    raise notice 'pg_cron NÃO instalado: a faxina de interno.limites fica só a oportunista';
  end if;
end $$;


-- ------------------------------------------------------------
-- 5) Conferência
-- ------------------------------------------------------------
-- Esperado: schema_existe true, anon_usa_schema false,
-- logado_usa_schema false, rls_ligada true, funcao_existe true,
-- logado_executa false.
select
  exists (select 1 from pg_namespace where nspname = 'interno')              as schema_existe,
  has_schema_privilege('anon', 'interno', 'USAGE')                          as anon_usa_schema,
  has_schema_privilege('authenticated', 'interno', 'USAGE')                 as logado_usa_schema,
  (select relrowsecurity from pg_class where oid = 'interno.limites'::regclass) as rls_ligada,
  to_regprocedure('interno.consumir_limite(uuid, text, integer, interval)') is not null
                                                                             as funcao_existe,
  has_function_privilege('authenticated',
    'interno.consumir_limite(uuid, text, integer, interval)', 'EXECUTE')   as logado_executa;

-- ---------- para ver quem estourou algum limite ----------
--   select acao, user_id, janela, usadas, recusadas
--     from interno.limites where recusadas > 0
--    order by janela desc limit 50;
--
-- ---------- para desfazer ----------
-- Só depois de desfazer os arquivos que chamam a função
-- (catalogo-com-fronteira.sql, metricas-com-limite.sql):
--   select cron.unschedule('interno-limites-faxina');  -- se agendou
--   drop function if exists interno.consumir_limite(uuid, text, integer, interval);
--   drop table if exists interno.limites;
--   drop table if exists interno.marcos;   -- só depois de desfazer o catalogo-corte.sql
--   -- o schema fica: outros arquivos o usam
