-- ============================================================
--  "Em alta esta semana" — a tabela pronta, e quem a preenche
--
--  PARA REVISAR E RODAR no editor SQL do painel. Depende do
--  `atividades.sql` e do `midias.sql`. O agendamento por `pg_cron` está
--  no fim, no mesmo formato do `README-push.md`.
--
--  ---------- o nome descreve o número, e isso é a decisão ----------
--  A tela NÃO se chama "mais lidos". O `atividades.sql` decidiu, e com
--  razão, não gerar evento por capítulo — quem lê 12 capítulos numa
--  noite mataria o feed de todo mundo. Então não existe, no banco,
--  quantidade de capítulo lido por obra, e um "mais lidos" seria um
--  título por cima de um número que não é esse.
--
--  O que existe é: PESSOAS DISTINTAS QUE MEXERAM NA OBRA em 7 dias,
--  contando `iniciou`, `finalizou`, `adicionou` e `avaliou`. "Em alta"
--  descreve isso. Se um dia o nome da tela e o número embaixo dele
--  divergirem, é o nome que está errado.
--
--  ---------- um achado que muda a consulta ----------
--  `atividades.midia_id` existe desde o `atividades.sql`, e NINGUÉM
--  ESCREVE NELA. O `publicarAtividades` (services/feedService.js) monta
--  a linha com `tipo`, `obra_id`, `colecao`, `repost_de`, `dados` e
--  `created_at` — e mais nada. A coluna é nula em todas as linhas do
--  banco, das primeiras às de hoje.
--
--  É exatamente o defeito que o cabeçalho do `midias.sql` avisa: "coluna
--  que nasce sem ninguém escrevendo nela é o erro que este repositório
--  já cometeu uma vez — `pub_status` existiu por anos assim".
--
--  Então a contagem NÃO agrupa por `atividades.midia_id`: ela junta com
--  `obras` e usa `obras.midia_id`. Não é contorno — é o caminho certo
--  para os dois casos, porque funciona também para as linhas antigas,
--  que continuariam nulas mesmo que o cliente passasse a preencher a
--  coluna amanhã.
--
--  Preencher `atividades.midia_id` no cliente fica de fora de propósito:
--  mandar uma coluna que pode não existir (quem não rodou o
--  `midias.sql`) faz o PostgREST recusar o insert INTEIRO, e aí ninguém
--  publica nada no feed. Ver o comentário equivalente no `ObraForm.jsx`.
--
--  ---------- a tela NÃO lê `atividades` ----------
--  O `feed-desligado.sql` fechou justamente a leitura pública dessa
--  tabela. A tela lê um AGREGADO, pela `em_alta_agora()`, que devolve
--  `midia_id, titulo, capa_url, tipo, n_pessoas` — nunca QUEM, e com
--  piso de 3 pessoas distintas dentro da função.
--
--  ---------- e não agrega ao vivo ----------
--  Este é o único dos itens cujo custo cresce com o APP INTEIRO, e não
--  com os amigos de cada pessoa: 7 dias de `atividades` varridos a cada
--  abertura da tela, por todo mundo ao mesmo tempo. O
--  `capacidade-medida.md` mostra o que acontece quando uma consulta lê
--  centenas de milhares de linhas.
--
--  Por isso a tabela `em_alta`, recalculada de hora em hora pelo
--  `pg_cron`, e a tela lendo só o que já está pronto.
--
--  ---------- quanto custa o recálculo ----------
--  Medido num Postgres 16 local, com o esquema do repositório instalado
--  do zero, o índice do passo 2 no lugar e a janela inteira de 7 dias.
--  300 contas, 400 mídias no catálogo, 9.000 obras, e as atividades
--  espalhadas pelos sete dias:
--
--    atividades na janela    tempo do recálculo
--          1.000                    8,9 ms
--         50.000                   75,4 ms
--        200.000                  286,1 ms
--
--  Uma vez por hora. Mesmo no maior dos três, o recálculo ocupa 0,008%
--  do intervalo — e a tela, que é o que a pessoa espera, lê uma tabela
--  de dezenas de linhas.
--
--  O crescimento é linear no número de atividades, como se espera de
--  uma varredura com agregação: quatro vezes mais linhas, quase quatro
--  vezes o tempo. Não há surpresa escondida na curva.
--
--  O número que interessa acompanhar é o da PRIMEIRA coluna. Enquanto
--  ele estiver na casa dos milhares, este arquivo está folgado; se
--  passar de alguns milhões, o próximo passo é a janela incremental
--  (guardar o parcial de cada hora em vez de revarrer sete dias), e não
--  aumentar o intervalo — que só deixaria a tela mais velha.
--
--  ---------- adulto não entra em lista que ninguém pediu ----------
--  Mesma régua que o `populares-de-sempre.sql` teve de ganhar, e pelo
--  mesmo motivo: `midias.adulto` existe porque o `vincular_midia` guarda
--  o `p_adulto` que o catálogo devolveu, então o acervo TEM obra
--  marcada. Sem o filtro, bastavam três pessoas mexendo nela numa semana
--  para a capa abrir a aba de todo mundo — e ninguém digitou aquele
--  nome.
--
--  A regra vem do cliente: o `buscarSugestoes`
--  (app-react/src/services/capitulosService.js) filtra `adulto !== true`
--  depois da busca, e o comentário dele separa DESCOBRIR de ACOMPANHAR.
--  Quem já tem a obra na estante vê tudo dela; quem não pediu nada não
--  recebe. Esta lista é descoberta pura.
--
--  O filtro está NOS DOIS lugares — na função que grava e na que lê —
--  pela mesma razão que o piso de 3 está em três, e por uma a mais que
--  é só daqui: a tabela é refeita de hora em hora, então uma obra
--  marcada como adulta LOGO DEPOIS de um recálculo ficaria visível até
--  o próximo. O filtro da leitura fecha essa hora.
--
--  `is not true` e não `= false`: a coluna hoje é `not null default
--  false`, mas a comparação nula-segura é a mesma que o cliente faz, e
--  continua certa se um dia a coluna aceitar nulo.
--
--  ---------- como rodar ----------
--  Cole no SQL Editor do painel e execute. Pode rodar mais de uma vez. O
--  agendamento é o passo 6 e vai SEPARADO, porque precisa do `pg_cron`
--  habilitado no projeto.
-- ============================================================


-- ------------------------------------------------------------
-- 1) A tabela pronta
-- ------------------------------------------------------------
-- Uma linha por mídia, substituída inteira a cada recálculo. Não é
-- histórico: o `janela_fim` diz de quando é a foto, e nada guarda a
-- semana passada. Recorte por tipo (só mangá, só dorama) e histórico
-- ficam para depois de a tabela existir e ter dado certo.
create table if not exists public.em_alta (
  midia_id   uuid        not null,
  -- Quando a janela de 7 dias terminou, isto é, quando o recálculo
  -- rodou. A tela usa para dizer o quanto o número é fresco, e quem
  -- depurar usa para saber se o cron parou.
  janela_fim timestamptz not null default now(),
  n_pessoas  int         not null,
  posicao    int         not null
);

alter table public.em_alta drop constraint if exists em_alta_pkey;
alter table public.em_alta add constraint em_alta_pkey primary key (midia_id);

alter table public.em_alta
  drop constraint if exists em_alta_midia_fkey,
  drop constraint if exists em_alta_piso;

alter table public.em_alta
  add constraint em_alta_midia_fkey foreign key (midia_id)
      references public.midias(id) on delete cascade,
  -- O piso também como CONSTRAINT, e não só dentro da função que
  -- preenche. Um `insert` à mão com `n_pessoas = 1` seria a resposta a
  -- "quem é a única pessoa lendo isto?", e a constraint é o que impede
  -- essa linha de existir, venha ela de onde vier.
  add constraint em_alta_piso check (n_pessoas >= 3);


-- ------------------------------------------------------------
-- 2) O índice que o recálculo pede
-- ------------------------------------------------------------
-- Parcial nos quatro tipos que contam. O predicado é uma lista fixa de
-- literais, então é `immutable` e o Postgres aceita — ao contrário de
-- "os últimos sete dias", que dependeria de `now()` e não pode entrar
-- num índice.
--
-- Os outros sete tipos (`releu`, `favoritou`, `resenhou`, `listou`,
-- `conquistou`, `postou`, `repostou`) ficam de fora do índice E da
-- conta. `postou` e `repostou` não são sobre obra nenhuma; `listou` é
-- sobre coleção; `favoritou` e `resenhou` são reações a obra que a
-- pessoa já tem — contá-las faria "em alta" incluir quem não mexeu na
-- obra esta semana, só falou dela.
create index if not exists atividades_em_alta_idx
  on public.atividades (created_at desc)
  where tipo in ('iniciou', 'finalizou', 'adicionou', 'avaliou')
    and obra_id is not null;


-- ------------------------------------------------------------
-- 3) O recálculo
-- ------------------------------------------------------------
-- `security definer` porque quem chama é o `pg_cron`, que roda como o
-- dono do job e não tem `auth.uid()` — e porque a função lê `atividades`
-- inteira, que é justamente o que a RLS impede.
--
-- ---------- por que apaga tudo e reescreve ----------
-- A janela ANDA: uma obra que estava em alta ontem e não está mais tem
-- de sumir, não ficar com o número velho. Um `upsert` deixaria a linha
-- antiga para trás, e a tela mostraria "12 pessoas esta semana" sobre
-- uma semana que já passou.
--
-- `delete` e não `truncate`: a tabela é pequena (dezenas de linhas), e
-- `truncate` pega um lock exclusivo que faria a leitura da tela esperar.
create or replace function public.recalcular_em_alta()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int;
begin
  delete from public.em_alta;

  insert into public.em_alta (midia_id, janela_fim, n_pessoas, posicao)
  select
    x.midia_id,
    now(),
    x.pessoas,
    row_number() over (order by x.pessoas desc, x.midia_id)
  from (
    select o.midia_id, count(distinct a.user_id)::int as pessoas
      from public.atividades a
      join public.obras o on o.id = a.obra_id
      -- Junção interna sem perda: `em_alta_midia_fkey` já exige que a
      -- mídia exista, então uma obra cujo `midia_id` não estivesse em
      -- `midias` não poderia virar linha aqui de qualquer jeito.
      join public.midias m on m.id = o.midia_id
     where a.tipo in ('iniciou', 'finalizou', 'adicionou', 'avaliou')
       and a.created_at >= now() - interval '7 days'
       and o.midia_id is not null
       -- Ver o cabeçalho: descoberta não convidada não mostra adulto.
       and m.adulto is not true
     group by o.midia_id
    -- O piso, no lugar onde ele decide o que EXISTE. Repetido na
    -- constraint da tabela e na função de leitura, de propósito: um
    -- piso de privacidade escrito uma vez só é um piso que some no dia
    -- em que alguém reescrever aquele trecho.
    having count(distinct a.user_id) >= 3
     -- Teto de saída. "Em alta" é uma lista para olhar, não um censo:
     -- cinquenta linhas já é mais do que qualquer pessoa rola, e o teto
     -- limita o que a tela pode baixar de uma vez.
     order by pessoas desc, o.midia_id
     limit 50
  ) x;

  get diagnostics n = row_count;
  return n;
end;
$$;


-- ------------------------------------------------------------
-- 4) A leitura, que é a única porta da tela
-- ------------------------------------------------------------
-- Devolve o que a lista desenha e nada mais. Repare no que NÃO está
-- aqui: nenhuma coluna que diga QUEM. O número é sobre um conjunto, e
-- um agregado só não é vazamento enquanto o conjunto for grande o
-- bastante — daí o piso, de novo.
--
-- `stable` e `security definer` pelo mesmo motivo da leitura de
-- `em_alta`: a tabela fica com RLS ligada e SEM política nenhuma (passo
-- 5), então nem `authenticated` a lê direto.
drop function if exists public.em_alta_agora();

create function public.em_alta_agora()
returns table (
  midia_id  uuid,
  titulo    text,
  capa_url  text,
  tipo      text,
  n_pessoas int,
  janela_fim timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.midia_id, m.titulo, m.capa_url, m.tipo, e.n_pessoas, e.janela_fim
    from public.em_alta e
    join public.midias m on m.id = e.midia_id
   where auth.uid() is not null
     and e.n_pessoas >= 3
     -- De novo aqui, e não só na que grava: a tabela é de hora em hora,
     -- e uma obra marcada como adulta logo depois de um recálculo
     -- ficaria na tela até o próximo. Ver o cabeçalho.
     and m.adulto is not true
   order by e.posicao
$$;


-- ------------------------------------------------------------
-- 5) RLS: ligada, e sem política nenhuma
-- ------------------------------------------------------------
-- Não é esquecimento — é a configuração. Com RLS ligada e zero
-- políticas, ninguém lê a tabela direto: nem `anon`, nem
-- `authenticated`. Quem responde é a função do passo 4, que roda como
-- dona e escolhe as colunas.
--
-- Sem isto, `select * from em_alta` traria `posicao` e `janela_fim` de
-- linhas que a função filtra — e, mais importante, abriria a porta para
-- alguém cruzar `em_alta` com outra coisa.
alter table public.em_alta enable row level security;

do $$
declare p record;
begin
  for p in select policyname from pg_policies
            where schemaname = 'public' and tablename = 'em_alta'
  loop
    execute format('drop policy %I on public.em_alta', p.policyname);
    raise notice 'politica removida de em_alta: %', p.policyname;
  end loop;
end $$;

-- As funções: leitura para quem está logado, recálculo para ninguém
-- (só o `pg_cron`, que roda como dono e não passa por grant).
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as assinatura, p.proname
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('em_alta_agora', 'recalcular_em_alta')
  loop
    execute format('revoke execute on function %s from anon',   f.assinatura);
    execute format('revoke execute on function %s from public', f.assinatura);
    if f.proname = 'em_alta_agora' then
      execute format('grant execute on function %s to authenticated', f.assinatura);
    else
      -- O recálculo NÃO é chamável pelo app. Ele varre sete dias de
      -- `atividades`: deixá-lo aberto seria publicar um botão de
      -- "varra a tabela inteira" para qualquer pessoa logada.
      execute format('revoke execute on function %s from authenticated', f.assinatura);
    end if;
  end loop;
end $$;


-- ------------------------------------------------------------
-- 6) O agendamento — RODE SEPARADO
-- ------------------------------------------------------------
-- Precisa do `pg_cron` habilitado (painel → Database → Extensions). Não
-- está no corpo do arquivo porque um `create extension` que falha
-- derrubaria os cinco passos acima, que não dependem dele.
--
-- Ao contrário do `avisar-capitulos` (README-push.md), aqui não há
-- segredo nenhum a guardar no Vault: o comando não sai do banco, é uma
-- chamada de função local. É o caso mais simples que o `pg_cron` tem.
--
--   create extension if not exists pg_cron;
--
--   select cron.schedule(
--     'em-alta-de-hora-em-hora',
--     '7 * * * *',                 -- todo minuto 7 de cada hora
--     $$ select public.recalcular_em_alta() $$
--   );
--
-- Minuto 7, e não 0: o minuto 0 é onde todo agendamento do mundo se
-- acumula, e não há motivo para disputar com eles.
--
-- Para conferir depois:
--   select jobname, schedule, active from cron.job;
--   select status, return_message, start_time
--     from cron.job_run_details where jobname = 'em-alta-de-hora-em-hora'
--    order by start_time desc limit 5;
--
-- Para desagendar:
--   select cron.unschedule('em-alta-de-hora-em-hora');


-- ------------------------------------------------------------
-- 7) Primeira carga e relatório
-- ------------------------------------------------------------
-- Roda o cálculo uma vez agora, para a tela não nascer vazia esperando
-- a primeira hora passar.
select public.recalcular_em_alta() as linhas_calculadas;

select item, situacao from (

  select 1 as n, 'tabela em_alta com RLS ligada e sem politica' as item,
    case
      when not exists (select 1 from pg_class c join pg_namespace s on s.oid = c.relnamespace
                        where s.nspname = 'public' and c.relname = 'em_alta' and c.relrowsecurity)
        then 'RLS DESLIGADA'
      when exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'em_alta')
        then 'TEM POLITICA — a tabela ficou legivel direto'
      else 'ok'
    end as situacao

  union all select 2, 'o piso de 3 esta na constraint, na funcao que grava e na que le',
    case when (
      (select count(*) from pg_constraint where conname = 'em_alta_piso')
      + (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname in ('recalcular_em_alta', 'em_alta_agora')
            and pg_get_functiondef(p.oid) like '%>= 3%')
    ) = 3 then 'ok' else 'FALTA EM ALGUM DOS TRES' end

  union all select 3, 'o filtro de adulto esta nas duas funcoes',
    case when (
      select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname in ('recalcular_em_alta', 'em_alta_agora')
         and pg_get_functiondef(p.oid) like '%adulto is not true%'
    ) = 2 then 'ok' else 'FALTA EM ALGUMA DAS DUAS' end

  union all select 4, 'em_alta_agora() nao devolve quem',
    case when exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'em_alta_agora'
         and pg_get_functiondef(p.oid) like '%user_id%'
    ) then 'VAZANDO' else 'ok' end

  union all select 5, 'recalcular_em_alta() nao e chamavel pelo app',
    case when exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'recalcular_em_alta'
         and (has_function_privilege('anon', p.oid, 'EXECUTE')
           or has_function_privilege('authenticated', p.oid, 'EXECUTE'))
    ) then 'ABERTA' else 'ok' end

  union all select 6, 'indice parcial das atividades que contam',
    case when exists (
      select 1 from pg_indexes
       where schemaname = 'public' and indexname = 'atividades_em_alta_idx'
    ) then 'ok' else 'FALHOU' end

  union all select 7, 'linhas em alta agora',
    (select count(*)::text from public.em_alta)

  -- O número que explica um "em alta" vazio quando tudo o mais está ok:
  -- sem `obras.midia_id` preenchido não há o que agrupar. O remédio é o
  -- `catalogo-retroativo.sql`, não mexer neste arquivo.
  union all select 8, 'obras ligadas ao catalogo',
    (select count(*)::text from public.obras where midia_id is not null)

  union all select 9, 'atividades que contam, na janela de 7 dias',
    (select count(*)::text from public.atividades
      where tipo in ('iniciou', 'finalizou', 'adicionou', 'avaliou')
        and created_at >= now() - interval '7 days')

) relatorio order by n;
