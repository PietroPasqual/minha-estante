-- ============================================================
--  Mapa de volumes por obra
--
--  Cole no editor SQL do Supabase e rode. É um comando só, rápido, e
--  não mexe em nada que já existe: adiciona uma coluna que nasce nula.
--  Obra sem volumes (todo manhwa, por exemplo) simplesmente fica nula.
--
--  Formato:
--      [{"v": 1, "de": 1, "ate": 4}, {"v": 2, "de": 5, "ate": 10}]
--
--  Precisa ser uma lista de faixas, e não um número de "capítulos por
--  volume", porque volume não tem tamanho fixo: o primeiro pode trazer
--  4 capítulos e o segundo, 6. Dividir o total pela quantidade de
--  volumes acerta na média e erra em todos os limites.
--
--  Quem lê e escreve isto é app-react/src/lib/volumes.js, que tem teste
--  em cima de cada caso. O banco só guarda.
-- ============================================================

alter table public.obras
  add column if not exists volumes jsonb;

-- A validação de verdade (sobreposição, faixa invertida, volume
-- repetido) fica no app, que consegue explicar o problema em português
-- na tela. Aqui vai só o mínimo que impede lixo estrutural: ou é nulo,
-- ou é uma LISTA — nunca um objeto solto ou um número.
alter table public.obras
  drop constraint if exists obras_volumes_check;

alter table public.obras
  add constraint obras_volumes_check
  check (volumes is null or jsonb_typeof(volumes) = 'array');

-- Sem índice de propósito: a coluna é lida junto com a obra e nunca
-- filtrada. Índice em jsonb custa escrita e não pagaria nada aqui.

-- Conferir depois de rodar:
--   select name, volumes from obras where volumes is not null;
