-- ============================================================
--  Quem publica o quê: o interruptor do feed
--
--  PARA REVISAR E RODAR no editor SQL do painel, junto com o
--  atividades.sql. Os dois são um passo só — a tabela sem esta coluna
--  publicaria tudo, e "tudo" não é o padrão deste app.
--
--  ---------- por que uma LISTA DO QUE PUBLICA ----------
--  A escolha óbvia seria o contrário: uma lista do que NÃO publicar,
--  que é como a preferência costuma ser escrita ("não publicar minhas
--  notas"). Ela está errada por um motivo que só aparece daqui a um
--  ano: quando um tipo NOVO for criado — resenhas, listas —, ninguém
--  vai tê-lo na lista de bloqueio, e ele nasceria LIGADO para todo
--  mundo que já existe. Uma funcionalidade nova começaria publicando
--  sozinha, sem ninguém ter pedido.
--
--  Com a lista do que publica, o tipo novo simplesmente não está lá:
--  nasce desligado, e quem quiser liga. É a armadilha nº 1 do próprio
--  documento — privado por padrão é a cultura, não uma preferência.
--
--  ---------- o padrão, e por que estes dois ----------
--  `{iniciou, finalizou}`. Os dois descrevem sua vida de leitura sem
--  entregar mais nada:
--
--    iniciou    "começou a ver Frieren" — é o que faz o feed servir
--               para alguma coisa, e é a conversa que as pessoas
--               querem ter
--    finalizou  o evento mais raro e mais comentável do app
--
--  Os outros quatro nascem desligados, cada um por um motivo:
--
--    adicionou  é o volume. Uma sessão de cadastro vira dezenas de
--               linhas, e é o tipo mais fácil de arrepender-se de ter
--               ligado. Ligável a qualquer momento.
--    avaliou    a nota é um JUÍZO, não um fato. Publicar "deu 4 para
--               X" por padrão é diferente de publicar "terminou X".
--    favoritou  diz mais sobre gosto do que sobre leitura.
--    releu      releitura é íntima. Quem relê a mesma obra sete vezes
--               não necessariamente quer isso anunciado.
--
--  Quem não tem linha em `perfis` ou tem a coluna nula publica o mesmo
--  padrão — a decisão de "o que é o mínimo" mora no app
--  (`TIPOS_PADRAO` em lib/feed.js), e o DEFAULT aqui é a mesma lista
--  para os dois concordarem sem precisarem se falar.
-- ============================================================


-- ------------------------------------------------------------
-- 1) A coluna
-- ------------------------------------------------------------
alter table public.perfis
  add column if not exists feed_tipos text[] not null
  default array['iniciou', 'finalizou']::text[];


-- ------------------------------------------------------------
-- 2) O CHECK
-- ------------------------------------------------------------
-- Os mesmos nove tipos do `atividades_tipo_check`. Repetir a lista em
-- dois lugares é ruim, mas a alternativa (tabela de tipos, com FK)
-- seria uma tabela inteira para guardar nove strings que mudam de ano
-- em ano — e o relatório do bloco 4 confere que as duas listas batem.
--
-- `<@` é "está contido em": todo elemento de `feed_tipos` precisa estar
-- na lista da direita. Lista vazia passa, e é o que significa "não
-- publicar nada" — um estado legítimo, e mais explícito do que desligar
-- a conta.
alter table public.perfis drop constraint if exists perfis_feed_tipos_check;
alter table public.perfis
  add constraint perfis_feed_tipos_check
  check (feed_tipos <@ array[
    'adicionou', 'iniciou', 'finalizou', 'avaliou', 'releu', 'favoritou',
    'resenhou', 'listou', 'conquistou'
  ]::text[]);


-- ------------------------------------------------------------
-- 3) Nada de política nova
-- ------------------------------------------------------------
-- `perfis` já tem RLS, e as políticas que existem servem: o dono
-- atualiza o próprio perfil, e amigos leem. Que um amigo veja quais
-- tipos você publica não conta nada que ele já não descubra olhando o
-- feed — e esconder isso exigiria quebrar `perfis` em duas tabelas
-- para não ganhar nada.


-- ------------------------------------------------------------
-- 4) Relatório
-- ------------------------------------------------------------
select
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'perfis'
      and column_name = 'feed_tipos')                          as coluna_existe,
  (select count(*) from pg_constraint
    where conname = 'perfis_feed_tipos_check')                 as check_existe,
  (select column_default from information_schema.columns
    where table_schema = 'public' and table_name = 'perfis'
      and column_name = 'feed_tipos')                          as padrao,
  -- as duas listas de tipos precisam bater. Se este vier false, alguém
  -- acrescentou um tipo em `atividades` e esqueceu deste arquivo — e o
  -- sintoma seria a preferência recusando um tipo que o feed aceita.
  (select
     (select count(*) from unnest(array[
        'adicionou','iniciou','finalizou','avaliou','releu','favoritou',
        'resenhou','listou','conquistou']) t
      where position('''' || t || '''' in c.consrc_texto) = 0) = 0
   from (select pg_get_constraintdef(oid) as consrc_texto from pg_constraint
          where conname = 'atividades_tipo_check') c)          as listas_batem;


-- Esperado: coluna_existe 1, check_existe 1,
--           padrao ARRAY['iniciou'::text, 'finalizou'::text],
--           listas_batem true.
--
-- Se `listas_batem` vier nulo, o atividades.sql ainda não foi rodado.
--
-- Para desfazer:
--   alter table public.perfis drop column if exists feed_tipos;
