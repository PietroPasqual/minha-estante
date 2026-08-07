-- ============================================================
--  Atividades: a linha do tempo do que cada pessoa fez
--
--  PARA REVISAR E RODAR no editor SQL do painel.
--
--  ⚠️ Este também não bloqueia nada, mas ao contrário dos dois
--  anteriores ele NÃO é opcional para sempre: a tela do feed (passo 5
--  da parte 2.2) depende dele. Sem a tabela, o app continua mostrando o
--  retrato de hoje — "o que cada amigo está lendo agora" —, que é o que
--  este arquivo existe para substituir.
--
--  ---------- o que está errado hoje ----------
--  `socialService.atividadeDeAmigos` lê a tabela `obras`, ordena por
--  `updated_at` e guarda a ÚLTIMA obra de cada amigo. Isso tem dois
--  problemas, e nenhum se conserta sem uma tabela de eventos:
--
--    NÃO É LINHA DO TEMPO. É uma linha por pessoa, sempre a mais
--      recente. Não existe "o que aconteceu na terça".
--
--    `updated_at` MENTE. Ele anda em toda edição. Corrigir a capa de
--      uma obra parada há um ano republica você no topo como se
--      estivesse lendo agora. É a mesma razão pela qual a data de
--      término precisou de coluna própria — ver finalizacoes.sql.
--
--  E há um defeito de hoje, independente do feed: o limite de 80 linhas
--  é para TODOS os amigos somados. Um amigo que editou 80 obras hoje
--  some com todos os outros da tela.
--
--  ---------- o que este arquivo NÃO faz ----------
--  Não gera evento por capítulo lido. É de propósito, e é a decisão que
--  define se o feed presta: quem lê 12 capítulos numa noite geraria 12
--  posts e mataria o feed na primeira semana. Não gerar o evento
--  protege melhor do que agrupá-lo depois.
--
--  O volume real deste app vem de outro lado — adicionar obras em
--  lote. Uma sessão de importação vira dezenas de `adicionou`. Isso é
--  agrupado na TELA, por `lib/feed.js`, que é função pura e testada:
--  "adicionou 12 obras hoje" em vez de doze linhas.
-- ============================================================


-- ------------------------------------------------------------
-- 1) A tabela
-- ------------------------------------------------------------
create table if not exists public.atividades (
  id         uuid        not null default gen_random_uuid(),
  user_id    uuid        not null default auth.uid(),
  tipo       text        not null,
  -- Nulo é permitido: nem todo evento é sobre uma obra (uma conquista
  -- não é), e a obra pode ter sido apagada depois.
  obra_id    uuid,
  -- O catálogo compartilhado. Hoje quase toda obra tem isto nulo — o
  -- relatório do midias-tmdb.sql mostrou 1 obra ligada ao catálogo. A
  -- coluna entra agora porque acrescentá-la depois custaria migração e
  -- agora custa nada; ela ganha utilidade quando o catálogo encher.
  midia_id   uuid,
  -- Só o que NÃO tem outro lugar: `{"nota": 9}` no avaliou, `{"n": 2}`
  -- no releu. Ver o bloco 4 para por que o NOME da obra não entra aqui.
  dados      jsonb       not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.atividades
  drop constraint if exists atividades_pkey cascade;
alter table public.atividades
  add constraint atividades_pkey primary key (id);


-- ------------------------------------------------------------
-- 2) Chaves estrangeiras
-- ------------------------------------------------------------
-- `obra_id` em CASCADE e `midia_id` em SET NULL, e a diferença importa:
--
--   apagar a OBRA apaga o evento. O feed mostra o nome da obra pelo
--     join (ver bloco 4), então um evento órfão viraria linha sem
--     assunto — e, pior, uma linha que anuncia que existiu algo que a
--     pessoa mandou apagar.
--
--   apagar a MÍDIA não apaga nada. O catálogo é compartilhado; uma
--     limpeza lá não pode sumir com o histórico de ninguém.
alter table public.atividades
  drop constraint if exists atividades_user_id_fkey,
  drop constraint if exists atividades_obra_id_fkey,
  drop constraint if exists atividades_midia_id_fkey;

alter table public.atividades
  add constraint atividades_user_id_fkey foreign key (user_id)
      references auth.users(id) on delete cascade,
  add constraint atividades_obra_id_fkey foreign key (obra_id)
      references public.obras(id) on delete cascade,
  add constraint atividades_midia_id_fkey foreign key (midia_id)
      references public.midias(id) on delete set null;


-- ------------------------------------------------------------
-- 3) Os tipos
-- ------------------------------------------------------------
-- Nove aceitos, SEIS em uso. Os três que sobram existem no CHECK desde
-- já para não precisarem de migração quando chegarem:
--
--   resenhou   depende das resenhas (item B2), que não existem
--   listou     depende das listas públicas (parte 2.4), idem
--   conquistou `lib/conquistas.js` é derivado no cliente, e três
--              conquistas moram no localStorage. Não há evento no
--              servidor para gravar, e um cliente que posta "eu
--              conquistei" pode postar qualquer coisa. Fica para
--              quando a conquista tiver origem no banco.
--
-- E não há `avancou`: ver o cabeçalho.
alter table public.atividades drop constraint if exists atividades_tipo_check;
alter table public.atividades
  add constraint atividades_tipo_check
  check (tipo in (
    'adicionou', 'iniciou', 'finalizou', 'avaliou', 'releu', 'favoritou',
    'resenhou', 'listou', 'conquistou'
  ));


-- ------------------------------------------------------------
-- 4) O `dados`
-- ------------------------------------------------------------
-- ---------- por que o NOME da obra não entra aqui ----------
-- Guardar `{"nome": "Berserk"}` deixaria o feed sem join e mais rápido.
-- E estaria errado: seria uma CÓPIA de dado que a RLS de `obras` já
-- governa. Arquivar uma obra, torná-la privada ou apagá-la deixaria o
-- nome vivo dentro dos posts antigos, fora do alcance da política que
-- deveria escondê-lo.
--
-- O nome vem do join com `obras`, e quem decide se você o vê é a
-- política "amigos veem obras" que já existe. Uma fonte, uma regra.
--
-- Aqui fica só o que não tem outro lugar: a nota no `avaliou`, o número
-- da leitura no `releu`.
alter table public.atividades drop constraint if exists atividades_dados_check;
alter table public.atividades
  add constraint atividades_dados_check
  check (
    jsonb_typeof(dados) = 'object'
    -- Objeto pequeno. Quem escreve é o NAVEGADOR: sem teto, `dados`
    -- vira o lugar por onde entra o que não couber nas outras colunas.
    and length(dados::text) <= 500
  );


-- ------------------------------------------------------------
-- 5) RLS
-- ------------------------------------------------------------
-- A `anon key` é pública; quem protege é a política. Nasce fechada:
-- você e seus AMIGOS ACEITOS, e mais ninguém.
--
-- Seguidores são a parte 2.3 e vão ACRESCENTAR uma política aqui. A
-- ordem é essa de propósito — ampliar depois é mais seguro do que já
-- nascer aberto e ter de fechar.
alter table public.atividades enable row level security;

drop policy if exists "dono ve sua atividade"       on public.atividades;
drop policy if exists "amigos veem a atividade"     on public.atividades;
drop policy if exists "dono publica sua atividade"  on public.atividades;
drop policy if exists "dono apaga sua atividade"    on public.atividades;

create policy "dono ve sua atividade" on public.atividades for select
  using (auth.uid() = user_id);

-- A mesma forma da política "amigos veem obras" que já está no banco.
create policy "amigos veem a atividade" on public.atividades for select
  using (exists (
    select 1 from public.amizades a
    where a.status = 'aceita'
      and ((a.de = auth.uid()   and a.para = atividades.user_id)
        or (a.para = auth.uid() and a.de   = atividades.user_id))));

-- Publicar só em nome próprio, e só sobre obra sua. A segunda metade
-- não é paranoia: sem ela dava para inventar um evento apontando para a
-- obra de outra pessoa e usar o feed para descobrir se aquele id
-- existe.
create policy "dono publica sua atividade" on public.atividades for insert
  with check (
    auth.uid() = user_id
    and (obra_id is null or exists (
      select 1 from public.obras o
      where o.id = atividades.obra_id and o.user_id = auth.uid()))
  );

-- Apagar sim, editar NÃO — não existe policy de update, e é intencional.
-- Um evento é o registro de um fato: corrigir "finalizou" para
-- "avaliou" seria reescrever o passado. Quem se arrepende apaga.
create policy "dono apaga sua atividade" on public.atividades for delete
  using (auth.uid() = user_id);


-- ------------------------------------------------------------
-- 6) Índice
-- ------------------------------------------------------------
-- UM índice, e ele é a consulta do feed inteira:
--
--   select ... from atividades
--    where user_id in (:amigos)
--      and (created_at, id) < (:cursor_data, :cursor_id)
--    order by created_at desc, id desc
--    limit 20;
--
-- Paginação por CURSOR e não por offset. Offset relê e descarta as
-- linhas puladas — a página 10 custa dez vezes a página 1 —, e ainda
-- pula ou repete item quando algo é publicado entre uma página e outra,
-- que num feed acontece o tempo todo.
--
-- O `id` entra no índice e no cursor porque `created_at` empata: uma
-- importação em lote grava várias linhas no mesmo instante, e sem o
-- desempate a paginação perderia justamente as linhas empatadas na
-- borda da página.
create index if not exists atividades_feed_idx
  on public.atividades (user_id, created_at desc, id desc);

-- Sem índice em `tipo`: o filtro por tipo é do DONO sobre o que ele
-- publica (o interruptor das preferências), e ele não chega a virar
-- consulta — o que não se quer publicar não vira linha.


-- ------------------------------------------------------------
-- 7) Relatório
-- ------------------------------------------------------------
select
  (select count(*) from information_schema.tables
    where table_schema = 'public' and table_name = 'atividades')      as tabela_existe,
  (select count(*) from pg_constraint
    where conname in ('atividades_tipo_check',
                      'atividades_dados_check'))                      as checks_criados,
  (select count(*) from pg_constraint
    where conname in ('atividades_user_id_fkey',
                      'atividades_obra_id_fkey',
                      'atividades_midia_id_fkey'))                    as fks_criadas,
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'atividades')         as politicas,
  (select relrowsecurity from pg_class
    where oid = 'public.atividades'::regclass)                        as rls_ligada,
  (select count(*) from pg_indexes
    where schemaname = 'public' and indexname = 'atividades_feed_idx') as indice,
  -- começa em 0: a tabela nasce vazia e nada é preenchido para trás.
  -- O que já aconteceu não deixou evento — não há de onde tirar.
  (select count(*) from public.atividades)                            as eventos;


-- Esperado: tabela_existe 1, checks_criados 2, fks_criadas 3,
--           politicas 4, rls_ligada true, indice 1, eventos 0.
--
-- Para desfazer tudo:
--   drop table if exists public.atividades;
