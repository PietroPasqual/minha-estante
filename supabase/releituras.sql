-- ============================================================
--  Releituras: quantas vezes você já leu (ou viu) cada obra
--
--  PARA REVISAR E RODAR no editor SQL do painel.
--
--  ⚠️ Este NÃO bloqueia nada. Sem ele o app funciona igual — o que não
--  acontece é a contagem de releitura ficar GRAVADA. O botão "Reler"
--  ainda zera o capítulo e devolve a obra para "Lendo"; só o número de
--  vezes é que se perde ao recarregar a página.
--
--  ---------- por que uma LISTA DE DATAS e não um número ----------
--  A pergunta era "quantas vezes", e um `integer` responderia. Mas o
--  mesmo dado responde três perguntas no app, e só a lista responde as
--  três:
--
--    1. o selo do card  ->  "2ª vez"        (é o tamanho da lista)
--    2. o perfil        ->  "12 releituras" (é a soma dos tamanhos)
--    3. o histórico     ->  "2ª leitura, começou em 06/08/2026"
--
--  Com um contador, a terceira exigiria uma tabela nova só para guardar
--  a data — e uma tabela nova significa RLS nova, política nova, mais
--  uma coisa para revisar. Uma lista de datas na própria linha da obra
--  não custa nada: ela já é lida inteira em toda carga da estante.
--
--  Formato (do mais antigo para o mais recente):
--      ["2025-11-02T21:30:00.000Z", "2026-08-06T02:15:00.000Z"]
--
--  Quem lê e escreve isto é app-react/src/lib/releitura.js, que tem
--  teste em cima de cada caso. O banco só guarda.
-- ============================================================


-- ------------------------------------------------------------
-- 1) A coluna
-- ------------------------------------------------------------
-- Nasce como lista vazia, e não nula: assim `releituras.length` no app
-- nunca precisa perguntar antes se a coluna veio. Toda obra que já
-- existe passa a ter `[]`, que é a verdade — nunca foi relida.
alter table public.obras
  add column if not exists releituras jsonb not null default '[]'::jsonb;


-- ------------------------------------------------------------
-- 2) O mínimo que impede lixo estrutural
-- ------------------------------------------------------------
-- Quem escreve é o NAVEGADOR, então vale a mesma regra do resto do
-- banco: conferir a forma, não confiar no conteúdo. Um objeto solto ou
-- um número no lugar da lista quebraria a leitura de todas as telas.
--
-- O teto de 100 não é medo de disco — é o limite do que faz sentido.
-- Cem releituras da mesma obra é erro de clique preso, não uso.
alter table public.obras
  drop constraint if exists obras_releituras_check;

alter table public.obras
  add constraint obras_releituras_check
  check (
    jsonb_typeof(releituras) = 'array'
    and jsonb_array_length(releituras) <= 100
    -- toda entrada precisa ser TEXTO (a data em ISO). Sem isto, um
    -- número ou um objeto entraria e a tela mostraria "Invalid Date".
    and not jsonb_path_exists(releituras, '$[*] ? (@.type() != "string")')
  );


-- Sem índice de propósito: a coluna é lida junto com a obra e nunca
-- filtrada nem ordenada por ela. Índice em jsonb custa escrita e não
-- pagaria nada aqui — mesma decisão do `volumes`.


-- ------------------------------------------------------------
-- 3) Relatório
-- ------------------------------------------------------------
select
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'obras'
      and column_name = 'releituras')                             as coluna_existe,
  (select count(*) from pg_constraint
    where conname = 'obras_releituras_check')                     as check_existe,
  (select count(*) from public.obras)                             as obras_na_estante,
  (select count(*) from public.obras
    where jsonb_array_length(releituras) > 0)                     as obras_ja_relidas;


-- Conferir depois de usar o botão Reler no app:
--   select name, status, chapter, releituras from obras
--    where jsonb_array_length(releituras) > 0;
--
-- Para desfazer tudo (a coluna sai e o app volta ao que era):
--   alter table public.obras drop column if exists releituras;
