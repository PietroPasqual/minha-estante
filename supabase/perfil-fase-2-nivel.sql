-- ============================================================
--  Fase 2, Etapa 7 — o nível do leitor
--
--  Só você roda, no editor SQL do painel. Uma colada só, e ele NÃO apaga
--  dado nenhum: acrescenta uma coluna, troca uma função e amplia outra.
--
--  Do terminal:
--    psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/perfil-fase-2-nivel.sql
--
--  ---------- o que ele leva, e por quê ----------
--
--  1. `estatisticas_publicas` passa a devolver QUATRO totais em vez de
--     dois. Hoje ela junta livro com mangá em `total_capitulos` e filme
--     com série em `total_episodios` — e para o nível isso é fatal: uma
--     página de livro valeria o mesmo que um capítulo de mangá, e um
--     minuto de filme o mesmo que um episódio inteiro. Quem lê livro
--     apareceria com dez vezes o nível de quem lê mangá.
--
--  2. `perfis.mostrar_nivel`, o interruptor da Etapa 7 item 4.
--
--  3. `aparencia_publica` passa a devolver `mostrar_nivel`, para quem
--     visita saber se desenha o número.
--
--  ---------- ORDEM: o app novo tem de estar no ar ANTES ----------
--  O passo 1 é um `drop` e um `create`: `create or replace` não muda o
--  tipo de retorno de uma função ("cannot change return type of existing
--  function"). Entre os dois há uma janela de segundos em que a
--  `estatisticas_publicas` não existe, e nela a vitrine "Maior maratona"
--  responde `PGRST202`.
--
--  O app já trata esse código como "a função ainda não está no banco" e
--  esconde a vitrine em silêncio (`socialService.estatisticasDe`). E o
--  app novo também já sabe que, ENQUANTO os quatro totais não chegarem,
--  o nível não é desenhado — em vez de desenhar um número errado. Por
--  isso a ordem é:
--
--    1. o app novo vai ao ar        (já foi, se você está lendo isto)
--    2. este arquivo roda no painel
--
--  ---------- roda duas vezes sem reclamar ----------
--  `add column if not exists`, `drop ... if exists` e `create or replace`
--  em tudo.
-- ============================================================


-- ------------------------------------------------------------
-- 1) O interruptor "Mostrar nível"
-- ------------------------------------------------------------
-- ---------- nasce LIGADO, e é decisão ----------
-- O nível não é dado novo: ele é uma soma do que a estante já mostra a
-- quem pode vê-la. Nascer desligado esconderia de todo mundo uma coisa
-- que ninguém pediu para esconder, e faria o recurso parecer quebrado
-- no dia em que foi ao ar.
--
-- `not null default true` e não anulável: três estados (sim, não, nunca
-- decidiu) para um interruptor de dois é convite a `is not false`
-- espalhado pelo código.
alter table public.perfis
  add column if not exists mostrar_nivel boolean not null default true;

comment on column public.perfis.mostrar_nivel is
  'Etapa 7: desenha o nível do leitor no perfil. Preferência de EXIBIÇÃO, '
  'e não segredo — quem já pode ver a estante consegue somar os mesmos '
  'totais pela estatisticas_publicas.';


-- ------------------------------------------------------------
-- 2) As estatísticas públicas, agora com quatro totais
-- ------------------------------------------------------------
-- ---------- os quatro baldes, escritos por extenso ----------
-- Por extenso, e não `not in (...)`: com o negado, um tipo NOVO entraria
-- num balde sem ninguém decidir — e `tipo` nulo entraria de um jeito que
-- ninguém escreveu (em SQL, `null not in (...)` é nulo, não verdadeiro).
--
-- O que fica de fora dos quatro, e é consciente: leitura sem obra
-- (`obra_id` nulo, dado antigo) e obra de tipo desconhecido. Elas contam
-- na maratona, que não pergunta o tipo, mas não nos totais — que são
-- justamente uma pergunta sobre tipo.
--
-- O gêmeo disto em JavaScript é `app-react/src/lib/nivel.js`
-- (`totaisPorUnidade`), e o bloco 14 do `instalacao/provas.sql` roda a
-- MESMA fixture do `nivel.test.js` para os dois não divergirem.
--
-- ---------- por que o `total_capitulos` MUDA de significado ----------
-- Antes ele era mangá + livro. Agora é só mangá, e livro tem coluna
-- própria. Isso não quebra tela nenhuma porque hoje o único consumidor
-- da função é a vitrine "Maior maratona", que lê `maior_maratona` e
-- `maior_maratona_dia` — os dois totais nunca chegaram a ser desenhados.
drop function if exists public.estatisticas_publicas(uuid);
drop function if exists public.estatisticas_publicas(uuid, text);

create or replace function public.estatisticas_publicas(alvo uuid, fuso text default 'UTC')
returns table (
  total_capitulos    bigint,
  total_episodios    bigint,
  total_paginas      bigint,
  total_minutos      bigint,
  maior_maratona     bigint,
  maior_maratona_dia date
)
language sql
stable
security definer
set search_path to ''
as $function$
  with permitido as (
    select public.pode_ver_estante(alvo) as pode
  ),
  -- Um dia local por leitura, já convertido. `created_at` é timestamptz,
  -- então o `at time zone` devolve o horário de parede naquele fuso.
  --
  -- Sem join com `obras`: a maratona é "quanto esta pessoa leu naquele
  -- dia", e isso não depende do tipo da obra nem de a obra ainda
  -- existir. Uma leitura cuja obra foi apagada continua tendo
  -- acontecido.
  por_dia as (
    select
      (l.created_at at time zone fuso)::date as dia,
      sum(l.delta)                           as total
    from public.leituras l, permitido
    where permitido.pode
      and l.user_id = alvo
    group by 1
    -- ---------- o `having` é cinto de segurança, não regra ----------
    -- A tabela tem `leituras_delta_check` exigindo `delta > 0`, então em
    -- teoria nenhum dia soma zero ou menos. Em teoria: a constraint é
    -- `NOT VALID`, ou seja, ela vale para o que ENTRA e nunca foi
    -- conferida contra o que já estava lá (ver `limpar-leituras-
    -- invalidas.sql`). Um dia negativo de dado antigo viraria "a maior
    -- maratona" se a ordenação fosse por módulo.
    having sum(l.delta) > 0
  ),
  totais as (
    select
      coalesce(sum(l.delta) filter (where o.tipo = 'manga'), 0) as caps,
      coalesce(
        sum(l.delta) filter (where o.tipo in ('anime', 'serie', 'dorama')), 0
      ) as eps,
      coalesce(sum(l.delta) filter (where o.tipo = 'livro'), 0) as pags,
      coalesce(sum(l.delta) filter (where o.tipo = 'filme'), 0) as mins
    from public.leituras l
    join public.obras o on o.id = l.obra_id, permitido
    where permitido.pode
      and l.user_id = alvo
  ),
  melhor as (
    select dia, total from por_dia order by total desc, dia desc limit 1
  )
  select
    t.caps::bigint,
    t.eps::bigint,
    t.pags::bigint,
    t.mins::bigint,
    coalesce(m.total, 0)::bigint,
    m.dia
  from totais t
  left join melhor m on true
$function$;

-- ---------- fechada para o `anon`, e o revoke não basta ----------
-- `revoke ... from public` NÃO tira o direito do `anon`: o Supabase o
-- concede diretamente ao papel. Foi um erro real deste repositório, e
-- está escrito no `estante-visivel.sql`. Aqui os dois comandos.
revoke execute on function public.estatisticas_publicas(uuid, text) from public, anon;
grant  execute on function public.estatisticas_publicas(uuid, text) to authenticated;


-- ------------------------------------------------------------
-- 3) A aparência pública aprende o interruptor
-- ------------------------------------------------------------
-- ---------- aqui NÃO há drop, e esse é o ponto do jsonb ----------
-- A `aparencia_publica` devolve jsonb justamente para que uma chave nova
-- não exija trocar o tipo de retorno. Ela é `create or replace` limpo, e
-- a estante pública não pisca.
--
-- O app antigo, que não conhece a chave, simplesmente a ignora.
create or replace function public.aparencia_publica(share uuid)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $function$
  select jsonb_build_object(
    'titulo',         p.titulo,
    'cor_destaque',   p.cor_destaque,
    'destaques',      p.destaques,
    'banner_url',     p.banner_url,
    'moldura',        p.moldura,
    'moldura_cor',    p.moldura_cor,
    'insignias',      p.insignias,
    -- ---------- o interruptor do nível (Etapa 7) ----------
    -- Ele desce para que quem visita saiba se desenha o número. É
    -- preferência de EXIBIÇÃO, e não segredo: quem chegou até aqui já
    -- pode somar os mesmos totais pela `estatisticas_publicas`.
    'mostrar_nivel',  p.mostrar_nivel,
    -- ---------- o status vence no BANCO, e não no navegador ----------
    -- O relógio de quem abre o link é de outra pessoa: pode estar
    -- errado, pode estar adiantado de propósito. Um status vencido não
    -- é "escondido pela tela" — ele simplesmente não sai daqui.
    --
    -- `case` e não `where`: filtrar a linha inteira faria um status
    -- vencido levar junto a cor, o título e a vitrine.
    --
    -- `is null or` porque nulo passou a querer dizer "para sempre" (ver
    -- a seção 5 do perfil-fase-2.sql). Sem esta metade, escolher "para
    -- sempre" faria o status sumir para todo mundo menos para o dono —
    -- o oposto do que o botão promete.
    'status_emoji',   case
                        when p.status_expira_em is null or p.status_expira_em > now()
                        then p.status_emoji
                      end,
    'status_texto',   case
                        when p.status_expira_em is null or p.status_expira_em > now()
                        then p.status_texto
                      end,
    'lendo_agora',    p.lendo_agora,
    'obra_da_vez',    p.obra_da_vez,
    'lista_destaque', p.lista_destaque,
    'ordem_modulos',  p.ordem_modulos
  )
  from public.perfis_share s
  join public.perfis p on p.user_id = s.user_id
  where s.share_id = share
    -- A MESMA condição da `estante_publica` e da `resumo_publico`:
    -- desligar o compartilhamento desliga isto junto.
    and s.share_enabled = true
$function$;

-- Sem `drop`, os grants da versão anterior continuam valendo. Repetidos
-- aqui só para o arquivo poder ser lido sozinho.
grant execute on function public.aparencia_publica(uuid) to anon, authenticated;


-- ------------------------------------------------------------
-- 4) Relatório
-- ------------------------------------------------------------
select
  (select count(*) = 1
     from information_schema.columns
    where table_schema = 'public' and table_name = 'perfis'
      and column_name = 'mostrar_nivel')                        as tem_mostrar_nivel,
  (select pg_get_function_result(p.oid) like '%total_paginas%'
      and pg_get_function_result(p.oid) like '%total_minutos%'
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'estatisticas_publicas')
                                                                as quatro_totais,
  (select pg_get_functiondef(p.oid) like '%mostrar_nivel%'
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'aparencia_publica')
                                                                as leitura_atualizada;
