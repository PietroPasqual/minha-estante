-- ---------- A moldura Vampiro ----------
-- O catálogo de `app-react/src/lib/molduras.js` ganhou o Vampiro, e o
-- banco só aceita a moldura que a `moldura_valida` conhece: ela vale no
-- CHECK de `perfis.moldura` e no de `molduras_cedidas.moldura`. Este
-- arquivo troca a lista da função para quem já tem o banco instalado.
-- Numa instalação nova não precisa: o `perfil-fase-2.sql` já traz a
-- lista nova.
--
-- Sem rodar isto, o app continua funcionando; só o Vampiro não é salvo,
-- e quem o escolher vê o aviso de que falta esta migração.
--
-- Pode rodar mais de uma vez: `create or replace` troca só o corpo, e as
-- permissões da função (quem pode executá-la) ficam as de antes. Nenhuma
-- linha existente fica inválida — a lista só ganhou um valor.
--
-- ---------- a lista INTEIRA ----------
-- Como a da Soneca e a da Árvore: os três arquivos trocam a MESMA lista,
-- e cada um traz as treze. Se trouxesse só a sua, o que rodasse por
-- último apagaria as outras (foi o que aconteceu em 26/09 com a Árvore).
-- Desde o Inverno (`moldura-inverno.sql`), os quatro trazem as catorze.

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
--   select public.moldura_valida('vampiro'), public.moldura_valida('arvore'),
--          public.moldura_valida('soneca');
