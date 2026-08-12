-- ============================================================
--  O Feed saiu do app — isto fecha a leitura que ele abria
--
--  PARA REVISAR E RODAR no editor SQL do painel. Depende do
--  feed-publico.sql ter sido rodado antes (é ele que cria a política
--  que este arquivo derruba). Se nunca foi rodado, este arquivo não
--  faz mal nenhum: o `drop ... if exists` simplesmente não acha nada.
--
--  ---------- por que o app sozinho não bastava ----------
--  A tela do Feed foi desligada no código (ver `secao` em
--  src/store/uiSlice.js): não há mais botão nenhum que leve até ela.
--
--  Só que tirar a TELA não tira o ACESSO. A tabela `atividades` é lida
--  pela API do Supabase com a chave anônima, que está no bundle e é
--  pública por definição — qualquer pessoa logada consegue pedir as
--  linhas diretamente, sem passar pelo app. Quem decide o que ela
--  recebe é a RLS, não a navegação.
--
--  E a RLS estava larga: o feed-publico.sql criou
--
--    "atividade publica e publica" — qualquer logado vê a atividade de
--    qualquer perfil com visibilidade = 'publico'
--
--  e o padrão de visibilidade virou 'publico' (ver
--  visibilidade-publica-padrao.sql, que também subiu quem já tinha
--  conta e nunca mexeu nisso). Somando os dois: a atividade de contas
--  que nunca escolheram aparecer para estranhos estava legível por
--  estranhos.
--
--  Este arquivo derruba essa política e devolve `atividades` ao que o
--  atividades.sql + seguidores.sql definem: o dono, os amigos e os
--  seguidores. Nada além disso.
--
--  ---------- o que este arquivo NÃO faz ----------
--  1. Não mexe em `perfis.visibilidade`. O PERFIL público continua
--     público — é outra política ("perfil publico e publico", do
--     seguidores.sql) e outra decisão. O passo 2 está aqui comentado
--     para quem quiser fechar isso também.
--
--  2. Não para de ESCREVER em `atividades`. O app segue registrando o
--     que você lê, para o histórico não ficar com um buraco no dia em
--     que o Feed voltar. Com a política derrubada, essas linhas voltam
--     a ser visíveis só para dono/amigos/seguidores.
-- ============================================================


-- ------------------------------------------------------------
-- 1) Derruba a leitura pública da atividade
-- ------------------------------------------------------------
drop policy if exists "atividade publica e publica" on public.atividades;


-- ------------------------------------------------------------
-- 2) Fechar também o PERFIL, se for essa a intenção
-- ------------------------------------------------------------
-- Só descomente se você quiser que perfis públicos deixem de ser
-- visíveis para quem não segue. Isto é uma decisão de produto separada
-- (mexe na tela de perfil, não no feed), e sobrescreve a escolha de
-- quem trocou a visibilidade à mão em Configurações:
--
--   update public.perfis set visibilidade = 'amigos'
--     where visibilidade = 'publico';
--
-- Se fizer isso, troque também VISIBILIDADE_PADRAO de volta para
-- 'amigos' em app-react/src/lib/relacao.js — senão contas novas
-- continuam nascendo públicas e o banco e o app discordam.


-- ------------------------------------------------------------
-- 3) Relatório
-- ------------------------------------------------------------
select
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'atividades'
      and policyname = 'atividade publica e publica')            as politica_publica_restante,
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'atividades')     as politicas_atividades,
  (select count(*) from public.perfis
    where visibilidade = 'publico')                              as perfis_publicos;

-- Esperado: politica_publica_restante 0, e politicas_atividades UMA A
-- MENOS do que antes — o feed-publico.sql relatava 5 com a política, o
-- que dá 4 sem ela. O que importa mesmo é a primeira coluna ser 0; se o
-- total te surpreender, o politicas-atuais.sql lista uma por uma.
--
-- `perfis_publicos` é só informação: ele NÃO muda com este arquivo, e
-- serve para você ver o tamanho do que o passo 2 fecharia.
--
-- Para desfazer (religar o feed público, se o Feed voltar):
--   rode o supabase/feed-publico.sql de novo.
