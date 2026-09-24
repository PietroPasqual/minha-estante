-- ---------- A moldura Árvore ----------
-- O catálogo de `app-react/src/lib/molduras.js` ganhou a Árvore, e o
-- banco só aceita a moldura que a `moldura_valida` conhece: ela vale no
-- CHECK de `perfis.moldura` e no de `molduras_cedidas.moldura`. Este
-- arquivo troca a lista da função para quem já tem o banco instalado.
-- Numa instalação nova não precisa: o `perfil-fase-2.sql` já traz a
-- lista nova.
--
-- Sem rodar isto, o app continua funcionando; só a Árvore não é salva, e
-- quem a escolher vê o aviso de que falta esta migração.
--
-- Pode rodar mais de uma vez: `create or replace` troca só o corpo, e as
-- permissões da função (quem pode executá-la) ficam as de antes. Nenhuma
-- linha existente fica inválida — a lista só ganhou um valor.

create or replace function public.moldura_valida(id text)
returns boolean
language sql immutable parallel safe
set search_path = ''
as $$
  select id in (
    'anel',
    'anel-duplo',
    'pontilhada',
    'tracejada',
    'serrilha',
    'brilho',
    'cantos',
    'chama',
    'orelhas',
    'sombra',
    'arvore'
  )
$$;

-- Confira, se quiser (as duas têm de dar true):
--   select public.moldura_valida('arvore'), public.moldura_valida('sombra');
