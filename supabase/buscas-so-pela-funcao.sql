-- ============================================================
--  `buscas` deixa de ser listável: a leitura passa a ser SÓ pela
--  `busca_em_cache`
--
--  PARA REVISAR E RODAR no editor SQL do painel. Idempotente. Não apaga,
--  não trunca e não altera nenhuma linha: o cache continua inteiro, e
--  continua GLOBAL.
--
--  ---------- o que estava aberto ----------
--  O `busca-cache.sql` criou
--
--      create policy "cache de busca: leitura para quem tem conta"
--        on public.buscas for select to authenticated using (true);
--
--  e o cabeçalho dele já avisava: "a lista de termos procurados no app
--  fica visível para quem tem login". Com a chave anon e qualquer conta,
--  `GET /rest/v1/buscas?select=termo` devolvia todos os termos que
--  alguém escolheu. Não é histórico de ninguém (a tabela não tem
--  `user_id`, e continua sem ter), mas é a lista do que a comunidade
--  procura, inteira, para quem pedir.
--
--  ---------- por que dá para fechar sem quebrar nada ----------
--  Conferido no app inteiro: nenhum `.from("buscas")`. A leitura
--  acontece por `sb.rpc("busca_em_cache", …)` (buscaCompartilhadaService)
--  e a escrita por `registrar_busca`. As duas são `security definer`:
--  rodam como dona da tabela e não dependem da política nem do grant.
--  A `busca_em_cache` só responde a um termo EXATO — dá para perguntar
--  "alguém procurou berserk?", e não "o que as pessoas procuram?".
--
--  ---------- o que NÃO muda ----------
--  - a tabela, as colunas, a chave primária e as linhas;
--  - o cache continua compartilhado entre todas as contas;
--  - nenhum `user_id` entra (seria histórico de busca por pessoa, que é
--    exatamente o que este app não coleta);
--  - a RLS continua ligada. Sem política nenhuma, ela nega tudo — que é
--    o desenho da `em_alta`, e a `provas.sql` passa a listar `buscas` na
--    mesma exceção nomeada.
-- ============================================================


-- ------------------------------------------------------------
-- 1) A política
-- ------------------------------------------------------------
drop policy if exists "cache de busca: leitura para quem tem conta" on public.buscas;

alter table public.buscas enable row level security;


-- ------------------------------------------------------------
-- 2) Os grants — a segunda tranca
-- ------------------------------------------------------------
-- A RLS sem política já nega. O revoke é para o dia em que alguém criar
-- uma política permissiva por engano: sem SELECT no grant, ela não abre
-- nada, e o erro sai claro ("permission denied") em vez de uma lista
-- vazia que parece bug.
--
-- `all` inclui o INSERT/UPDATE/DELETE que o busca-cache.sql já tinha
-- revogado — repetido aqui porque uma instalação limpa não roda aquele
-- arquivo (ver instalacao/nao-instala.txt), e o Supabase dá `grant all`
-- em toda tabela nova de `public`.
revoke all on public.buscas from anon, authenticated;


-- ------------------------------------------------------------
-- 3) Conferência
-- ------------------------------------------------------------
-- Esperado: politicas 0, rls_ligada true, anon_le false, logado_le
-- false, logado_escreve false, cache_le true, termos_guardados igual ao
-- de antes (este arquivo não mexe em linha nenhuma).
select
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'buscas')              as politicas,
  (select relrowsecurity from pg_class
    where oid = 'public.buscas'::regclass)                             as rls_ligada,
  has_table_privilege('anon', 'public.buscas', 'SELECT')               as anon_le,
  has_table_privilege('authenticated', 'public.buscas', 'SELECT')      as logado_le,
  has_table_privilege('authenticated', 'public.buscas', 'INSERT')
    or has_table_privilege('authenticated', 'public.buscas', 'UPDATE')
    or has_table_privilege('authenticated', 'public.buscas', 'DELETE') as logado_escreve,
  has_function_privilege('authenticated',
    'public.busca_em_cache(text, text, integer)', 'EXECUTE')          as cache_le,
  (select count(*) from public.buscas)                                 as termos_guardados;

-- ---------- para desfazer ----------
-- Reabre a listagem exatamente como era (não recomendado):
--   grant select on public.buscas to authenticated;
--   create policy "cache de busca: leitura para quem tem conta"
--     on public.buscas for select to authenticated using (true);
