-- ============================================================
--  Feed público de verdade: `publico` abre para quem não segue
--
--  PARA REVISAR E RODAR no editor SQL do painel. Depende do
--  seguidores.sql (a coluna `perfis.visibilidade` precisa existir).
--
--  ---------- o buraco que isto fecha ----------
--  `seguidores.sql` já deixa `publico` abrir o PERFIL para qualquer
--  pessoa logada (a política "perfil publico e publico"). Mas o FEED
--  ficou para trás: a política "seguidores veem a atividade" exige
--  SEGUIR, mesmo com `publico` — então a visibilidade não fazia
--  diferença nenhuma para quem não segue. Esta política acrescenta o
--  que faltava, no mesmo molde da do perfil.
--
--  As políticas antigas (dono, amigos, seguidores) continuam. Esta só
--  ACRESCENTA um jeito a mais de enxergar a atividade — ampliar depois
--  é mais seguro do que já nascer aberto.
-- ============================================================


-- ------------------------------------------------------------
-- 1) A política que faltava
-- ------------------------------------------------------------
drop policy if exists "atividade publica e publica" on public.atividades;

create policy "atividade publica e publica" on public.atividades for select
  using (
    auth.uid() is not null
    and exists (
      select 1 from public.perfis p
      where p.user_id = atividades.user_id
        and p.visibilidade = 'publico')
  );


-- ------------------------------------------------------------
-- 2) Sua conta, se você quiser aparecer para todo mundo
-- ------------------------------------------------------------
-- Sem isto ninguém muda de estado ao rodar o arquivo — mesma disciplina
-- do seguidores.sql. Descomente e rode só a linha abaixo se você quer
-- que os SEUS posts fiquem públicos a partir de agora; sem ela, sua
-- conta continua com o que já estava (o padrão de sempre é 'amigos').
-- update public.perfis set visibilidade = 'publico' where user_id = auth.uid();


-- ------------------------------------------------------------
-- 3) Relatório
-- ------------------------------------------------------------
select
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'atividades'
      and policyname = 'atividade publica e publica')            as politica_criada,
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'atividades')     as politicas_atividades,
  (select visibilidade from public.perfis
    where user_id = auth.uid())                                  as sua_visibilidade;

-- Esperado: politica_criada 1, politicas_atividades 5.
-- `sua_visibilidade` mostra o que sua conta tem hoje — 'amigos' até
-- você rodar o update do passo 2 (ou trocar em Configurações).
--
-- Para desfazer:
--   drop policy if exists "atividade publica e publica" on public.atividades;
