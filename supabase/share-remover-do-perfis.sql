-- ============================================================
--  O token do link sai do perfil — PARTE 2 de 2
--
--  ---------- só rode depois de DUAS coisas ----------
--    1. o share-em-tabela-propria.sql aplicado (parte 1)
--    2. o app novo NO AR — o que lê `perfis_share`. O app antigo lê
--       `perfis.share_id`, e sem a coluna a tela da estante pública
--       para de mostrar o link.
--
--  A conferência da primeira está no bloco abaixo, no MESMO bloco do
--  `drop`: se algo faltar, o arquivo aborta sem derrubar nada. A
--  segunda ele não tem como conferir — não dá para um SQL saber qual
--  app está publicado —, então essa metade é sua.
--
--  ---------- é esta parte que fecha o vazamento ----------
--  Enquanto `perfis.share_id` existir, a política "perfil publico e
--  publico" continua entregando o token para qualquer pessoa logada.
--  A parte 1 criou o lugar certo; esta tira o token do lugar errado.
--
--  ---------- e é irreversível ----------
--  `drop column` leva o dado junto. O que segura isso é a trava do
--  bloco abaixo, que recusa se a cópia não estiver completa, token por
--  token. Depois de rodar, quem tem o par (share_id, share_enabled) é
--  só a `perfis_share` — e cada link já compartilhado continua
--  valendo, porque o token é o MESMO, não um novo.
-- ============================================================


-- ------------------------------------------------------------
-- 1) A trava e o `drop`, no MESMO bloco
-- ------------------------------------------------------------
-- ---------- e por que juntos, e não em comandos separados ----------
-- A primeira versão tinha a trava num `do $$` e o `alter table drop
-- column` como comando seguinte. Testado num PostgreSQL de verdade, com
-- um perfil sem token copiado: a trava disparou, o psql imprimiu o erro
-- em vermelho... e apagou as colunas mesmo assim.
--
-- Cada comando de um script é a sua própria transação, a menos que
-- alguém envolva tudo. O `raise exception` derruba o comando DELE, e o
-- próximo roda como se nada tivesse acontecido. Uma trava que não segura
-- nada é pior do que trava nenhuma: ela dá confiança.
--
-- Juntos num bloco só, não existe "próximo comando": o `raise` aborta o
-- bloco inteiro, e o `execute` do drop está dentro dele.
-- ---------- e por que sem `declare`/`select into` ----------
-- A primeira versão guardava as contagens em variáveis. No `psql` roda;
-- no editor do painel do Supabase, não — ele devolveu
--
--   ERROR: 42P01: relation "faltando" does not exist
--
-- tratando o nome da VARIÁVEL como se fosse tabela. O editor não é o
-- psql: ele pré-processa o texto antes de mandar, e o `select ... into`
-- é o que ele não digeriu.
--
-- Não vale investigar de que jeito exatamente: o arquivo existe para ser
-- colado NAQUELE editor, então quem tem de ceder é o arquivo. Sem
-- variáveis, as contagens viram subconsultas dentro do próprio `if` — o
-- mesmo resultado, com menos construção para alguém tropeçar.
do $$
begin
  if to_regclass('public.perfis_share') is null then
    raise exception 'A parte 1 não rodou: a tabela perfis_share não existe. Rode o share-em-tabela-propria.sql primeiro.';
  end if;

  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'perfis'
                    and column_name = 'share_id') then
    raise notice 'A coluna já saiu de perfis: nada a fazer.';
    return;
  end if;

  -- perfil sem token copiado
  if exists (
    select 1 from public.perfis p
     where not exists (select 1 from public.perfis_share s where s.user_id = p.user_id)
  ) then
    raise exception 'Há perfil sem token copiado. Rode a parte 1 de novo antes desta.';
  end if;

  -- token copiado, mas diferente do original
  if exists (
    select 1 from public.perfis p
      join public.perfis_share s on s.user_id = p.user_id
     where p.share_id is distinct from s.share_id
        or p.share_enabled is distinct from s.share_enabled
  ) then
    raise exception 'Há token divergente entre perfis e perfis_share. Confira antes de apagar.';
  end if;

  -- Passou pelas três: agora sim. O `unique` de share_id sai junto com a
  -- coluna; o da perfis_share, que é o que passa a valer, veio na parte 1.
  execute 'alter table public.perfis drop column if exists share_id';
  execute 'alter table public.perfis drop column if exists share_enabled';
  raise notice 'Colunas removidas de perfis. O token agora so existe na perfis_share.';
end $$;


-- ------------------------------------------------------------
-- 2) Relatório
-- ------------------------------------------------------------
select
  case when exists (select 1 from information_schema.columns
                     where table_schema='public' and table_name='perfis'
                       and column_name='share_id')
       then '❌ a coluna continua em perfis'
       else '✅ o token não está mais no perfil' end             as situacao,
  (select count(*) from public.perfis_share)                    as tokens_na_tabela_nova,
  (select count(*) from public.perfis_share where share_enabled) as estantes_publicas_ligadas,
  case when exists (select 1 from pg_policies
                     where schemaname='public' and tablename='perfis_share'
                       and cmd='SELECT' and qual like '%auth.uid()%')
       then '✅ só o dono lê'
       else '❌ a política de leitura não está como devia' end   as trava;
