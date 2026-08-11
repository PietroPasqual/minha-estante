-- ============================================================
--  Resenha: o que você achou de uma obra, por escrito
--
--  PARA REVISAR E RODAR no editor SQL do painel.
--
--  ---------- por que é coluna em `obras`, e não tabela própria ----------
--  `atividades` (o feed) é um LOG: cada linha é um FATO, gravado quando
--  aconteceu, e por isso não tem policy de UPDATE — corrigir seria
--  reescrever o passado. Uma resenha é o oposto: você escreve, relê
--  depois de terminar o volume seguinte e quer ajustar uma frase, ou
--  soma um parágrafo. Enfiar isso num log append-only obrigaria a
--  "apagar e recriar" a cada edição, só para imitar um UPDATE que o
--  Postgres já sabe fazer.
--
--  A resenha é mais parecida com `obras.rating` (a nota) do que com um
--  evento do feed: os dois são uma OPINIÃO sua sobre a obra, editável a
--  qualquer momento, uma por pessoa por obra. A RLS que já existe em
--  `obras` ("dono edita a própria obra", "amigos veem obras") passa a
--  valer para a resenha de graça — nenhuma policy nova.
--
--  O ANÚNCIO de que você resenhou, esse sim é um evento (`atividades`,
--  tipo `resenhou` — já estava no CHECK, esperando isto), com um TRECHO
--  copiado para `dados` no momento da publicação. Ver lib/feed.js.
-- ============================================================

alter table public.obras
  add column if not exists resenha text,
  add column if not exists resenha_spoiler boolean not null default false;

-- Um review de verdade cabe longe do teto de um comentário (280) — mas
-- ainda tem teto, para o campo não virar um texto sem fim que ninguém
-- termina de ler.
alter table public.obras drop constraint if exists obras_resenha_tamanho;
alter table public.obras
  add constraint obras_resenha_tamanho
  check (resenha is null or length(resenha) <= 2000);


-- ------------------------------------------------------------
-- Relatório
-- ------------------------------------------------------------
select
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'obras'
      and column_name = 'resenha')          as coluna_resenha,
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'obras'
      and column_name = 'resenha_spoiler')  as coluna_spoiler;

-- Esperado: coluna_resenha 1, coluna_spoiler 1.
--
-- Para desfazer:
--   alter table public.obras drop column if exists resenha;
--   alter table public.obras drop column if exists resenha_spoiler;
