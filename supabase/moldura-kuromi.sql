-- ---------- A moldura Kuromi ----------
-- O catálogo de `app-react/src/lib/molduras.js` ganhou a décima primeira
-- moldura, e o banco só aceita o que está na lista fechada da
-- `moldura_valida` — que é quem vigia o CHECK de `perfis.moldura` e o da
-- `molduras_cedidas`. Este arquivo troca a lista, para quem já tem o
-- banco instalado. Numa instalação nova não precisa: o
-- `perfil-fase-2.sql` já traz a lista nova.
--
-- Sem rodar isto, o app continua funcionando; só quem escolher a Kuromi
-- vê o aviso de que falta esta migração, e a escolha não é salva.
--
-- Pode rodar mais de uma vez: é um `create or replace`, e ele mantém os
-- grants que o `perfil-fase-2.sql` deu à função. Nenhuma linha existente
-- viola a lista nova — ela só ganhou um valor.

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
    'kuromi'
  )
$$;

-- Confira, se quiser (tem de sair `t`):
--   select public.moldura_valida('kuromi') as kuromi_aceita;
--
-- E, para a conta de testes ver a moldura no avatar sem esperar o mês de
-- estante (ver `molduras-cedidas.sql`):
--   insert into public.molduras_cedidas (user_id, moldura)
--   select u.id, 'kuromi' from auth.users u
--    where lower(u.email) = lower('conta@exemplo.com')
--   on conflict do nothing;
