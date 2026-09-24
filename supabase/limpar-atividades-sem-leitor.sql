-- ============================================================
-- Limpa de `atividades` os tipos que ninguém lê mais
-- ============================================================
-- OPCIONAL, e rodado à mão no SQL Editor do Supabase.
--
-- Desde que o feed virou "só leitura", o app grava só o que alguém
-- consome (TIPOS_GRAVADOS em app-react/src/lib/feed.js):
--
--   iniciou, releu, finalizou  o feed
--   adicionou, avaliou         a recalcular_em_alta() (For you)
--
-- As linhas ANTIGAS de favoritou, resenhou, listou, postou e repostou
-- continuam no banco ocupando espaço sem aparecer em tela nenhuma. Este
-- arquivo apaga essas linhas.
--
-- ---------- o que vai junto ----------
-- `comentarios` e `curtidas_atividade` apontam para `atividades` com
-- ON DELETE CASCADE: comentários e curtidas desses posts somem com eles.
-- Um `repostou` cujo original é apagado também cai pela cascata do
-- `repost_de`.
--
-- ---------- NÃO tem volta ----------
-- `postou` é texto que a pessoa escreveu. Apagado, não se recupera —
-- nem pela exportação de dados, que lê esta mesma tabela. Se quiser
-- guardar os posts antigos, tire 'postou' das duas listas abaixo.
--
-- A favorita, a resenha e as listas NÃO são afetadas: moram em `obras`
-- e `colecoes`. O que some é só o anúncio delas.

-- 1) Olhe primeiro: quantas linhas de cada tipo seriam apagadas.
select tipo, count(*) as linhas
  from public.atividades
 where tipo in ('favoritou', 'resenhou', 'listou', 'postou', 'repostou')
 group by tipo
 order by tipo;

-- 2) Apague.
--    Um comando só, e não `begin` / `commit` em execuções separadas:
--    o SQL Editor do Supabase roda cada execução à parte, e um `begin`
--    solto não fica esperando o `commit` da próxima. O `returning`
--    mostra o que foi apagado, tipo a tipo, para comparar com o passo 1.
with apagadas as (
  delete from public.atividades
   where tipo in ('favoritou', 'resenhou', 'listou', 'postou', 'repostou')
  returning tipo
)
select tipo, count(*) as apagadas
  from apagadas
 group by tipo
 order by tipo;
