-- ---------- A moldura Inverno ----------
-- O catálogo de `app-react/src/lib/molduras.js` ganhou o Inverno, e o
-- banco só aceita a moldura que a `moldura_valida` conhece: ela vale no
-- CHECK de `perfis.moldura` e no de `molduras_cedidas.moldura`. Este
-- arquivo troca a lista da função, para quem já tem o banco instalado.
-- Numa instalação nova não precisa: o `perfil-fase-2.sql` já traz a
-- lista nova.
--
-- ---------- o Inverno só vem de presente ----------
-- Como a Soneca: não se ganha por conquista nem por sequência, só aparece
-- na grade, e só pode ser escolhido, por quem o recebeu no painel (passo
-- 2). E quem se enrola no cobertor depende de quem olha: quem tem a
-- cortesia vê a Beatrice; todo o resto vê um ursinho original (ver "o
-- inverno" em `app-react/src/components/MolduraArte.jsx`).
--
-- Sem rodar isto, o app continua funcionando: ninguém vê o Inverno na
-- grade, e quem o tiver de cortesia e escolher vê o aviso de que falta
-- esta migração.
--
-- Pode rodar mais de uma vez: `create or replace` troca só o corpo, e as
-- permissões da função ficam as de antes. Nenhuma linha existente fica
-- inválida — a lista só ganhou um valor.
--
-- ---------- a lista INTEIRA ----------
-- Como a da Soneca, a da Árvore e a do Vampiro: os quatro arquivos trocam
-- a MESMA lista, e cada um traz as catorze. Se trouxesse só a sua, o que
-- rodasse por último apagaria as outras (foi o que aconteceu em 26/09 com
-- a Árvore).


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
-- Troque o e-mail pelo da conta que deve ver a Beatrice, tire os `--` e
-- rode. Sem este passo o Inverno não aparece para ninguém.
--
--   insert into public.molduras_cedidas (user_id, moldura)
--   select u.id, 'inverno' from auth.users u
--    where lower(u.email) = lower('conta@exemplo.com')
--   on conflict do nothing;


-- Confira, se quiser (as duas colunas têm de sair `t`):
--   select public.moldura_valida('inverno') as inverno_aceito,
--          exists (select 1 from public.molduras_cedidas
--                   where moldura = 'inverno') as alguem_tem;
