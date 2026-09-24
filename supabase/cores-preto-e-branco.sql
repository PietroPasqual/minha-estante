-- ---------- As cores Preto e Branco ----------
-- A paleta de `app-react/src/lib/paletaPerfil.js` ganhou duas cores
-- neutras, e o banco só aceita o que está na lista dos dois CHECK: o da
-- cor de destaque (`aparencia-perfil.sql`) e o da cor da moldura
-- (`perfil-fase-2.sql`). Este arquivo troca os dois de uma vez, para
-- quem já tem o banco instalado. Numa instalação nova não precisa: os
-- dois arquivos originais já trazem a lista nova.
--
-- Sem rodar isto, o app continua funcionando; só quem escolher Preto ou
-- Branco vê o aviso de que falta esta migração, e a escolha não é salva.
--
-- Pode rodar mais de uma vez: cada constraint é apagada antes de ser
-- criada de novo. E nenhuma linha existente viola a lista nova — ela só
-- ganhou valores.

alter table public.perfis
  drop constraint if exists perfis_cor_destaque_valida;

alter table public.perfis
  add constraint perfis_cor_destaque_valida
  check (cor_destaque is null or cor_destaque in (
    'carmim', 'terracota', 'ambar', 'oliva', 'floresta', 'jade',
    'oceano', 'anil', 'violeta', 'ameixa', 'orquidea', 'vinho',
    'preto', 'branco'
  ));

alter table public.perfis
  drop constraint if exists perfis_moldura_cor_valida;

alter table public.perfis
  add constraint perfis_moldura_cor_valida
  check (moldura_cor is null or moldura_cor in (
    'carmim', 'terracota', 'ambar', 'oliva', 'floresta', 'jade',
    'oceano', 'anil', 'violeta', 'ameixa', 'orquidea', 'vinho',
    'preto', 'branco'
  ));

-- Confira, se quiser:
--   select conname, pg_get_constraintdef(oid)
--     from pg_constraint
--    where conname in ('perfis_cor_destaque_valida', 'perfis_moldura_cor_valida');
