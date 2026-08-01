-- ============================================================
--  Faxina do Storage: fotos de perfil e capas órfãs
--
--  Rode no editor SQL do Supabase (lá o SQL roda como dono do
--  projeto e enxerga o storage inteiro).
--
--  "Órfão" aqui é o arquivo que NENHUMA linha do banco referencia:
--  nem perfis.avatar_url, nem obras.cover_url. Não há adivinhação de
--  data nem de nome — se alguma obra ainda aponta para o arquivo, ele
--  fica, mesmo que seja a obra de outra pessoa que importou a sua.
--
--  Rode as partes 1 e 2 primeiro (só olham) e confira os números antes
--  de rodar a parte 3, que apaga. Apagar arquivo do Storage não tem
--  desfazer.
--
--  NÃO rode o arquivo de uma vez só: o editor do Supabase mostra
--  apenas o resultado do último comando, e você perderia justamente a
--  contagem que serve para conferir. Selecione um bloco por vez.
-- ============================================================


-- ------------------------------------------------------------
-- 1) Quanto tem de lixo, em número e em tamanho
-- ------------------------------------------------------------
select
  o.bucket_id                                                as balde,
  count(*)                                                   as arquivos_orfaos,
  pg_size_pretty(sum((o.metadata->>'size')::bigint))         as espaco
from storage.objects o
where o.bucket_id in ('avatars', 'capas')
  and not exists (
    select 1 from public.perfis p
    where p.avatar_url like '%' || o.name
  )
  and not exists (
    select 1 from public.obras b
    where b.cover_url like '%' || o.name
  )
group by o.bucket_id;


-- ------------------------------------------------------------
-- 2) Quais são (confira alguns antes de apagar)
-- ------------------------------------------------------------
select
  o.bucket_id                                as balde,
  o.name                                     as arquivo,
  o.created_at                               as enviado_em,
  pg_size_pretty((o.metadata->>'size')::bigint) as tamanho
from storage.objects o
where o.bucket_id in ('avatars', 'capas')
  and not exists (
    select 1 from public.perfis p
    where p.avatar_url like '%' || o.name
  )
  and not exists (
    select 1 from public.obras b
    where b.cover_url like '%' || o.name
  )
order by o.bucket_id, o.created_at;


-- ------------------------------------------------------------
-- 3) Apagar (sem volta)
--
--  A cláusula é a mesma das consultas acima, palavra por palavra.
--  Se o número de linhas apagadas não bater com o da parte 1, algo
--  mudou entre uma coisa e outra — vale conferir antes de seguir.
-- ------------------------------------------------------------
-- delete from storage.objects o
-- where o.bucket_id in ('avatars', 'capas')
--   and not exists (
--     select 1 from public.perfis p
--     where p.avatar_url like '%' || o.name
--   )
--   and not exists (
--     select 1 from public.obras b
--     where b.cover_url like '%' || o.name
--   );


-- ============================================================
--  4) Política de exclusão do balde de capas — NÃO PRECISA MAIS
--
--  Aqui havia um CREATE POLICY "capas: apagar da própria pasta", para
--  o caso de o balde de capas não ter política de DELETE (sem ela, o
--  app não consegue apagar a capa quando a obra é excluída).
--
--  A auditoria de RLS mostrou que o balde JÁ TINHA a sua, chamada
--  "usuario apaga sua capa", com regra idêntica — então esta aqui só
--  criava uma segunda política dizendo a mesma coisa. O
--  rodar-tudo.sql apagou a duplicata.
--
--  Por isso o create saiu daqui: rodar este arquivo inteiro traria a
--  sujeira de volta. A política que vale é:
--
--    "usuario apaga sua capa" on storage.objects for delete
--      using (bucket_id = 'capas'
--             and (storage.foldername(name))[1] = auth.uid()::text)
-- ============================================================
