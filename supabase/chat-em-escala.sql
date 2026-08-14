-- ============================================================
--  O chat quando a conversa fica grande — medido, 2026-08-14
--
--  NÃO É URGENTE, e não muda nada visível. Com conversas de algumas
--  centenas de mensagens o app está bem. Este arquivo existe para o dia
--  em que não estiver, e para esse dia não chegar de surpresa.
--
--  ---------- o que foi medido, e como ----------
--  Num PostgreSQL 16 com 2 MILHÕES de mensagens e um par de pessoas com
--  50 mil entre si, rodando a consulta REAL do app
--  (services/chatService.js, `listarMensagens`):
--
--    Bitmap Heap Scan ... rows=50000
--    Execution Time: 19.9 ms
--
--  Ou seja: para mostrar 100 mensagens, o banco lê as 50 MIL da conversa
--  e ordena. Funciona, mas o custo é proporcional ao tamanho da conversa
--  — dobrou a conversa, dobrou o trabalho. E os 19,9 ms são com tudo em
--  memória; no Supabase, com a tabela fria e a rede no meio, é pior.
--
--  A causa é a forma da condição. Uma conversa entre A e B é
--  "(de=A e para=B) OU (de=B e para=A)", e nenhum índice ordena esse OU:
--  o banco junta os dois lados, lê tudo e só então ordena para pegar as
--  100 últimas.
--
--  ---------- o conserto, e o número dele ----------
--  Uma coluna que diz QUAL CONVERSA a linha é — sempre o mesmo valor
--  para os dois sentidos, porque o par é ordenado — e um índice que já
--  guarda por data decrescente. A mesma medição, depois:
--
--    Index Scan using mensagens_conversa_idx ... rows=100
--    Execution Time: 0.069 ms
--
--  De 50.000 linhas lidas para 100. E, o que mais importa: PARA DE
--  CRESCER. Lê 100 linhas tenha a conversa 50 mil mensagens ou 5
--  milhões, porque o índice entrega já na ordem certa.
--
--  ---------- por que não foi feito junto ----------
--  Porque exige mexer no esquema e no app ao mesmo tempo: a consulta
--  precisa passar a filtrar por `conversa` em vez do OU. O defeito que
--  o dono ia sentir primeiro era outro (o chat mostrava as 100 mensagens
--  mais VELHAS), esse foi corrigido no app e não pedia banco nenhum.
--
--  Rode isto quando as conversas passarem de alguns milhares de
--  mensagens — e, ao rodar, troque também a consulta do
--  `listarMensagens`, senão o índice novo fica sem uso.
-- ============================================================


-- ------------------------------------------------------------
-- 1) A coluna que identifica a conversa
--
-- `generated always ... stored` significa que o banco calcula e mantém
-- sozinho: não há como uma linha entrar com o valor errado, e o app não
-- precisa saber que ela existe para gravar.
--
-- O par vai ORDENADO (menor primeiro), que é o que faz A→B e B→A caírem
-- na mesma conversa. Sem isso seriam duas.
alter table public.mensagens
  add column if not exists conversa text
  generated always as (
    least(de::text, para::text) || '|' || greatest(de::text, para::text)
  ) stored;

-- ------------------------------------------------------------
-- 2) O índice
--
-- `created_at desc` no índice, e não só a coluna: é isso que deixa o
-- banco ler as 100 mais novas direto, sem ordenar nada.
--
-- CONCURRENTLY para não travar a tabela — precisa rodar FORA de uma
-- transação, uma linha por vez no editor do Supabase.
create index concurrently if not exists mensagens_conversa_idx
  on public.mensagens (conversa, created_at desc);

-- ------------------------------------------------------------
-- 3) O que muda no app, no mesmo dia
--
-- Em services/chatService.js, a consulta passa de
--
--   .or(`and(de.eq.${meuId},para.eq.${amigoId}),and(de.eq.${amigoId},para.eq.${meuId})`)
--
-- para o filtro direto pela conversa, montando a chave no cliente com o
-- MESMO critério (menor id primeiro):
--
--   const conversa = [meuId, amigoId].sort().join("|");
--   .eq("conversa", conversa)
--
-- A ordenação e o limite continuam iguais aos de hoje (desc + 100, com
-- o `reverse` na volta).

-- ------------------------------------------------------------
-- 4) Conferir que valeu
--
-- Rode com uma conversa de verdade e olhe o `rows` do scan: tem que ser
-- ~100, e não o total da conversa.
--
--   explain (analyze)
--   select * from public.mensagens
--    where conversa = '<menor-id>|<maior-id>'
--    order by created_at desc
--    limit 100;
