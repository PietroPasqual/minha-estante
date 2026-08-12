-- ============================================================
--  Visibilidade pública vira o padrão — para todo mundo
--
--  PARA REVISAR E RODAR no editor SQL do painel. Depende do
--  seguidores.sql (a coluna perfis.visibilidade precisa existir) e do
--  feed-publico.sql (a política que faz "publico" abrir o feed de
--  verdade, sem precisar seguir — sem ela, mudar o padrão aqui não
--  teria efeito nenhum no feed).
--
--  ---------- o que muda ----------
--  Até aqui "publico" era uma ESCOLHA: o padrão sempre foi "amigos", e
--  cada conta tinha que ir em Configurações e trocar (ou alguém, como
--  você, rodar o `update` manual do feed-publico.sql). Agora o padrão
--  vira "publico" — para conta NOVA (o valor default da coluna) e para
--  conta que já existe e nunca mexeu nisso (ainda em "amigos").
--
--  ---------- o que NÃO muda ----------
--  Quem já tinha marcado "privado" continua privado, e quem já tinha
--  escolhido "publico" ou "amigos" na mão também não muda — fechar (ou
--  abrir) o perfil foi uma escolha explícita, e escolha explícita não
--  se desfaz sozinha rodando um SQL. Só quem estava no padrão de
--  sempre ("amigos", nunca trocado por ninguém) sobe para o padrão
--  novo. Como as duas situações são indistinguíveis no banco (não há
--  como saber se alguém "escolheu amigos" ou "nunca mexeu"), a decisão
--  aqui foi: TODO MUNDO em "amigos" sobe — inclusive contas de gente
--  que já usa o app hoje. Se isso não for o que você quer, pare antes
--  do passo 2.
-- ============================================================


-- ------------------------------------------------------------
-- 1) O padrão da coluna, para conta nova
-- ------------------------------------------------------------
alter table public.perfis
  alter column visibilidade set default 'publico';


-- ------------------------------------------------------------
-- 2) Quem já existe e está no padrão de sempre
-- ------------------------------------------------------------
update public.perfis
  set visibilidade = 'publico'
  where visibilidade = 'amigos';


-- ------------------------------------------------------------
-- 3) Relatório
-- ------------------------------------------------------------
select
  (select column_default from information_schema.columns
    where table_schema = 'public' and table_name = 'perfis'
      and column_name = 'visibilidade')                               as padrao_da_coluna,
  (select count(*) from public.perfis where visibilidade = 'publico')  as publicos,
  (select count(*) from public.perfis where visibilidade = 'amigos')   as em_amigos,
  (select count(*) from public.perfis where visibilidade = 'privado')  as privados;

-- Esperado: padrao_da_coluna contém 'publico', em_amigos 0 (a menos
-- que alguém tenha criado conta bem no meio do processo).
--
-- Para desfazer o padrão da coluna (novas contas voltam a nascer em
-- "amigos"):
--   alter table public.perfis alter column visibilidade set default 'amigos';
-- Não existe desfazer automático para o passo 2: depois do update, não
-- dá mais para saber quem estava em "amigos" por escolha e quem nunca
-- tinha mexido — a informação se perde no momento em que os dois casos
-- viram a mesma linha.
