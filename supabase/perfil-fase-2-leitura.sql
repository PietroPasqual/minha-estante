-- ============================================================
--  Fase 2 — a leitura pública e as estatísticas de quem visita
--
--  Só você roda, no editor SQL do painel. Uma colada só, e ele NÃO apaga
--  dado nenhum: só troca uma função e cria outra.
--
--  Do terminal:
--    psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/perfil-fase-2-leitura.sql
--
--  ---------- ORDEM: o app novo tem de estar no ar ANTES ----------
--  Este arquivo faz `drop function aparencia_publica` e cria outra com
--  tipo de retorno diferente. Entre o drop e o create há uma janela de
--  segundos em que a estante pública de todo mundo responde erro.
--
--  O app já foi ensinado a aceitar OS DOIS formatos (o array de uma
--  linha da função velha e o objeto da nova) — está no
--  `publicaService.js`, com teste próprio em
--  `aparencia-publica-dois-formatos.test.js`. Por isso a ordem correta é:
--
--    1. o app novo vai ao ar        (já foi, se você está lendo isto)
--    2. este arquivo roda no painel
--
--  Ao contrário, a estante pública quebraria até alguém publicar o app.
--  O caminho 1-2 tem só a janela de segundos do próprio `drop/create`.
--
--  ---------- roda duas vezes sem reclamar ----------
--  `drop ... if exists` e `create or replace` em tudo.
-- ============================================================


-- ------------------------------------------------------------
-- 1) A aparência pública, agora em jsonb
-- ------------------------------------------------------------
-- ---------- por que jsonb, e não mais três colunas ----------
-- Porque `create or replace` NÃO pode mudar o tipo de retorno de uma
-- função: o Postgres recusa com "cannot change return type of existing
-- function". Toda coluna nova exigiria um `drop` e um `create`, e cada
-- um desses pares é uma janela em que a estante pública de todo mundo
-- quebra.
--
-- Com `jsonb` isso acontece UMA vez — agora — e nunca mais: coluna nova
-- vira chave nova, e `create or replace` dá conta. A Fase 2 acrescenta
-- dez campos de uma vez; a Fase 3 não vai precisar de janela nenhuma.
--
-- A alternativa considerada era uma `aparencia_publica_v2` ao lado da
-- velha. Recusada pelo mesmo motivo que o comentário da
-- `pode_ver_estante` dá: duas funções com a MESMA regra de visibilidade
-- dentro são duas regras que vão divergir no dia em que alguém corrigir
-- uma delas.
drop function if exists public.aparencia_publica(uuid);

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

-- Quem abre o link não tem conta.
grant execute on function public.aparencia_publica(uuid) to anon, authenticated;


-- ------------------------------------------------------------
-- 2) As estatísticas que um visitante pode ver
-- ------------------------------------------------------------
-- ---------- por que uma função, e não uma política ----------
-- `leituras` é o histórico privado: duas políticas, `select` e `insert`,
-- as duas exigindo `auth.uid() = user_id`. Não há caminho para terceiros,
-- e não deve haver — a tabela tem uma linha por capítulo marcado, com
-- hora. Abri-la para amigos entregaria a rotina da pessoa.
--
-- Esta função devolve NÚMEROS. Não uma linha de `leituras`, não uma data
-- de leitura: totais e um único dia, o da maior maratona.
--
-- ---------- quem pode chamar ----------
-- O portão é a `pode_ver_estante`, a mesma da `estante_do_perfil`, da
-- `colecoes_do_perfil` e da `colecao_do_perfil`. Ela já costura o
-- bloqueio (ver bloqueio.sql) e já respeita `estante_visivel`. Uma regra
-- de privacidade copiada é uma regra que diverge; esta função não tem
-- regra própria nenhuma.
--
-- E ela exige `auth.uid() is not null`, de propósito. Quem abre pelo
-- `?share=` NÃO recebe estatística — decisão registrada, e não
-- esquecimento: abrir exceção para o link significaria uma SEGUNDA porta
-- com regra própria, que é exatamente o que o parágrafo acima recusa.
--
-- ---------- o fuso vem de quem pergunta ----------
-- "Maior maratona num mesmo dia" precisa saber onde o dia começa. O app
-- calcula com `diaLocal()`, que usa o fuso do navegador; agrupar por
-- `date(criado_em)` aqui daria UTC, e as duas contas discordariam para
-- quem lê à noite no Brasil — uma leitura das 22h de terça viraria
-- quarta.
--
-- Então o fuso é argumento. O app manda
-- `Intl.DateTimeFormat().resolvedOptions().timeZone`; o padrão 'UTC'
-- existe para quem chamar sem ele não receber erro.
--
-- Fuso inválido faz o `at time zone` levantar exceção. É o certo: um
-- `coalesce` para UTC devolveria número errado em silêncio, e número
-- errado em silêncio é pior que erro.
drop function if exists public.estatisticas_publicas(uuid);
drop function if exists public.estatisticas_publicas(uuid, text);

create or replace function public.estatisticas_publicas(alvo uuid, fuso text default 'UTC')
returns table (
  total_capitulos   bigint,
  total_episodios   bigint,
  maior_maratona    bigint,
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
  -- ---------- os dois baldes, escritos por extenso ----------
  -- `manga` e `livro` contam em CAPÍTULO/página; `anime`, `serie`,
  -- `dorama` e `filme` contam em EPISÓDIO/minuto. São os mesmos dois
  -- grupos que o perfil desenha em dois cartões (`TIPOS_MANGA` e
  -- `TIPOS_ANIME`).
  --
  -- Por extenso, e não `not in ('manga','livro')`: com o negado, um tipo
  -- NOVO entraria em episódios sem ninguém decidir — e `tipo` nulo
  -- entraria em nenhum dos dois de um jeito que ninguém escreveu (em
  -- SQL, `null not in (...)` é nulo, não verdadeiro).
  --
  -- O que fica de fora dos dois, e é consciente: leitura sem obra
  -- (`obra_id` nulo, dado antigo) e obra de tipo desconhecido. Elas
  -- contam na maratona acima, que não pergunta o tipo, mas não nos
  -- totais — que são justamente uma pergunta sobre tipo.
  totais as (
    select
      coalesce(sum(l.delta) filter (where o.tipo in ('manga', 'livro')), 0) as caps,
      coalesce(
        sum(l.delta) filter (where o.tipo in ('anime', 'serie', 'dorama', 'filme')), 0
      ) as eps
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
-- 3) Relatório
-- ------------------------------------------------------------
select
  (select pg_get_function_result(p.oid)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'aparencia_publica')
    as aparencia_devolve,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'estatisticas_publicas')
    || ' função de estatísticas'                                as estatisticas,
  (select has_function_privilege('anon', p.oid, 'execute')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'aparencia_publica')
    as anon_le_aparencia,
  (select has_function_privilege('anon', p.oid, 'execute')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'estatisticas_publicas')
    as anon_le_estatisticas;
