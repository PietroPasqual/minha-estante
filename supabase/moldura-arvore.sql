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
--
-- ---------- a lista INTEIRA, com a Soneca ----------
-- A Soneca (`moldura-soneca.sql`) chegou ao mesmo tempo, e as duas
-- trocam a MESMA lista. Na primeira versão, cada arquivo trazia só a
-- sua: rodados os dois, o último apagava a moldura do outro — foi o que
-- aconteceu no banco de produção em 26/09, que ficou sem a Árvore. Agora
-- os dois trazem as doze, e a ordem em que rodam não importa. Desde o
-- Vampiro (`moldura-vampiro.sql`), os três trazem as treze; desde o
-- Inverno (`moldura-inverno.sql`), os quatro trazem as catorze.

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
    'soneca',
    'arvore',
    'vampiro',
    'inverno'
  )
$$;

-- Confira, se quiser (as três têm de dar true):
--   select public.moldura_valida('arvore'), public.moldura_valida('soneca'),
--          public.moldura_valida('sombra');
