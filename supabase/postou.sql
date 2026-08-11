-- ============================================================
--  Post livre: publicar algo sem estar preso a uma obra
--
--  PARA REVISAR E RODAR no editor SQL do painel.
--
--  `atividades.sql` já deixa `obra_id` nulo e a policy de insert já
--  aceita `obra_id is null` — pensado desde o início para o `listou`.
--  O que falta é só o tipo: o CHECK de `atividades_tipo_check` tinha
--  nove valores fechados, e `postou` não é um deles.
--
--  Este tipo é diferente dos outros oito: não nasce de mudar o status
--  de uma obra, de dar nota ou de escrever uma resenha — nasce do
--  botão "Publicar" do feed, como um tweet solto. Por isso ele também
--  não passa pela preferência "o que seus amigos veem" (ver
--  `podePublicar` em lib/feed.js): a pessoa que aperta Publicar já
--  decidiu publicar, e escondê-lo em silêncio atrás de um interruptor
--  que ela nem lembra que existe seria pior do que não ter o
--  interruptor.
-- ============================================================

alter table public.atividades drop constraint if exists atividades_tipo_check;
alter table public.atividades
  add constraint atividades_tipo_check
  check (tipo in (
    'adicionou', 'iniciou', 'finalizou', 'avaliou', 'releu', 'favoritou',
    'resenhou', 'listou', 'conquistou', 'postou'
  ));


-- ------------------------------------------------------------
-- Relatório
-- ------------------------------------------------------------
select pg_get_constraintdef(oid) as tipos_aceitos
from pg_constraint
where conname = 'atividades_tipo_check';

-- Esperado: a lista acima com os dez tipos, incluindo 'postou'.
