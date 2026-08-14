-- ============================================================
--  Crescimento — as duas consultas para saber onde o app está
--
--  Não muda nada. São dois SELECTs para rodar no SQL Editor quando der
--  vontade de saber se o app está crescendo, e para saber QUANDO voltar
--  a se preocupar com capacidade.
--
--  ---------- por que aqui e não no painel ----------
--  O painel do Supabase (Observability → Realtime) mostra atividade de
--  infraestrutura, e no plano gratuito ele só guarda 1 DIA. Estas
--  consultas leem o seu próprio banco: histórico completo desde o
--  primeiro dia, de graça, e falando de PRODUTO (gente, obras, uso) em
--  vez de websocket.
--
--  O painel continua sendo o lugar de uma coisa: cota do mês (egress,
--  mensagens de Realtime). Isso mora na página de uso da ORGANIZAÇÃO,
--  não do projeto.
--
--  `auth.users` só responde aqui no SQL Editor, que roda com a chave de
--  serviço — o app nunca a enxerga, e é de propósito.
-- ============================================================


-- ------------------------------------------------------------
-- 1) Dia a dia, últimos 30 dias
--
-- `generate_series` gera os dias mesmo quando não houve nada, senão os
-- dias vazios sumiriam da lista e um mês parado pareceria um mês curto.
select
  dia::date,
  (select count(*) from auth.users         where created_at::date = dia::date) as cadastros,
  (select count(*) from public.obras       where created_at::date = dia::date) as obras_novas,
  (select count(*) from public.leituras    where created_at::date = dia::date) as capitulos_marcados,
  (select count(*) from public.mensagens   where created_at::date = dia::date) as mensagens,
  (select count(*) from public.atividades  where created_at::date = dia::date) as atividades
from generate_series(now() - interval '29 days', now(), interval '1 day') dia
order by dia desc;


-- ------------------------------------------------------------
-- 2) O acumulado, e o número que serve de gatilho
--
-- `maior_conversa` é o que decide se algum dia vale rodar o
-- chat-em-escala.sql. Ele agrupa pelo PAR ordenado, então A→B e B→A
-- contam como a mesma conversa — é a mesma definição que o índice de lá
-- usa.
select
  (select count(*) from auth.users)        as pessoas,
  (select count(*) from public.obras)      as obras,
  (select count(*) from public.mensagens)  as mensagens,
  (select count(*) from public.atividades) as atividades,
  (select max(n) from (
     select count(*) n from public.mensagens
      group by least(de, para), greatest(de, para)) x) as maior_conversa;


-- ============================================================
--  A RÉGUA — quando voltar a pensar em capacidade
--
--  Medido em 14/08/2026, com estes números reais:
--
--    pessoas 41 · obras 838 · mensagens 34 · atividades 70
--    maior_conversa 12
--
--  Contra o que foi medido em laboratório (ver capacidade-medida.md,
--  onde as consultas rodaram com 2 milhões de linhas):
--
--    mensagens        34 contra 2.000.000     ~59.000x de folga
--    maior_conversa   12 contra    50.000      ~4.200x de folga
--    atividades       70 contra 2.300.000     ~33.000x de folga
--
--  Ou seja: capacidade NÃO é problema, e não será por muito tempo. Os
--  três gatilhos, em ordem de chegada provável:
--
--    maior_conversa > 2.000    → rodar o chat-em-escala.sql (e trocar a
--                                consulta do chatService.js junto)
--    atividades > 100.000      → reler a seção do feed no
--                                capacidade-medida.md; ele é o que
--                                cresce sozinho
--    pico de gente ONLINE ao   → olhar conexões simultâneas no painel;
--    mesmo tempo subindo         é 1 websocket por pessoa
--
--  Enquanto nenhum dos três acontecer, não há o que fazer no banco.
-- ============================================================
