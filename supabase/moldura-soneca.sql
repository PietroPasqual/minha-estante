-- ---------- A moldura Soneca ----------
-- O catálogo de `app-react/src/lib/molduras.js` ganhou a décima primeira
-- moldura, e o banco só aceita o que está na lista fechada da
-- `moldura_valida` — que é quem vigia o CHECK de `perfis.moldura` e o da
-- `molduras_cedidas`. Este arquivo troca a lista, para quem já tem o
-- banco instalado. Numa instalação nova não precisa: o
-- `perfil-fase-2.sql` já traz a lista nova.
--
-- ---------- a Soneca só vem de presente ----------
-- Ela não se ganha por conquista nem por sequência: só aparece na grade,
-- e só pode ser escolhida, por quem a recebeu no painel (passo 2). E
-- quem dorme nela depende de quem olha: quem tem a cortesia vê a Kuromi;
-- todo o resto vê um diabrete original (ver "o quarto" em
-- `app-react/src/components/MolduraArte.jsx`).
--
-- Sem rodar isto, o app continua funcionando: ninguém vê a Soneca na
-- grade, e quem a tiver de cortesia e escolher vê o aviso de que falta
-- esta migração.
--
-- Pode rodar mais de uma vez: é um `create or replace`, e ele mantém os
-- grants que o `perfil-fase-2.sql` deu à função. Nenhuma linha existente
-- viola a lista nova — ela só ganhou um valor.
--
-- A lista traz também a Árvore (`moldura-arvore.sql`), que chegou ao
-- mesmo tempo e troca a MESMA lista: com cada arquivo trazendo só a
-- sua, o que rodasse por último apagava a outra. Os dois trazem as doze —
-- e, desde o Vampiro (`moldura-vampiro.sql`), os três trazem as treze; desde
-- o Inverno (`moldura-inverno.sql`), os quatro trazem as catorze.


-- ------------------------------------------------------------
-- 1) A lista fechada
-- ------------------------------------------------------------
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


-- ------------------------------------------------------------
-- 2) A cortesia para a SUA conta
-- ------------------------------------------------------------
-- Troque o e-mail pelo da conta que deve ver a Kuromi, tire os `--` e
-- rode. Sem este passo a Soneca não aparece para ninguém.
--
--   insert into public.molduras_cedidas (user_id, moldura)
--   select u.id, 'soneca' from auth.users u
--    where lower(u.email) = lower('conta@exemplo.com')
--   on conflict do nothing;


-- Confira, se quiser (as duas colunas têm de sair `t`):
--   select public.moldura_valida('soneca') as soneca_aceita,
--          exists (select 1 from public.molduras_cedidas
--                   where moldura = 'soneca') as alguem_tem;
