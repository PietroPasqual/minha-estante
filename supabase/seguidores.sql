-- ============================================================
--  Seguir, convivendo com a amizade que já existe
--
--  PARA REVISAR E RODAR no editor SQL do painel. Depende do
--  atividades.sql, porque acrescenta uma política àquela tabela.
--
--  ---------- dois níveis, não um substituindo o outro ----------
--  O app já tem `amizades`: mútua, com aceite, e é ela que libera chat,
--  trilha, ranking e a estante do amigo. Seguir NÃO substitui isso.
--
--    SEGUIR      unidirecional, sem aprovação.
--                Dá: o feed e o perfil.
--                NÃO dá: a estante, o chat, a trilha, o ranking.
--
--    AMIZADE     mútua, com aceite.
--                Dá: tudo acima, mais a estante e o chat.
--
--  A separação não é enfeite. Sem ela, seguir viraria um jeito de
--  contornar a política "amigos veem obras" que já está no banco — era
--  só seguir alguém para ler a estante inteira dela.
--
--  ---------- e a visibilidade, que hoje não existe ----------
--  Ver `perfis` hoje exige AMIZADE (de qualquer status, para a tela de
--  convites poder mostrar o nome de quem convidou). Não há caminho
--  autenticado para "ver o perfil de alguém que eu sigo".
--
--  O que existe é outra coisa: `share_enabled` + `share_id`, o LINK da
--  estante, que serve para quem nem conta tem. Os dois NÃO se fundem, e
--  a tentação de fundir é justamente o perigo — "abrir o perfil para
--  seguidores" ligaria o link público para a internet inteira.
--
--  Então entra `perfis.visibilidade`, com três estados, padrão `amigos`.
-- ============================================================


-- ------------------------------------------------------------
-- 1) A visibilidade do perfil
-- ------------------------------------------------------------
--   privado   só você. Nem seguidor nem amigo veem o perfil ou o feed.
--             A amizade continua valendo para o chat e a estante — este
--             campo fala do PERFIL, não do resto.
--   amigos    (padrão) amigos aceitos veem. Quem só segue, não.
--   publico   qualquer pessoa LOGADA vê o perfil e o feed.
--
-- Padrão `amigos` porque é o que o app já fazia: hoje só amizade abre o
-- perfil. Quem já tem conta não muda de estado ao rodar isto — o que é
-- a única migração aceitável para um campo de privacidade.
alter table public.perfis
  add column if not exists visibilidade text not null default 'amigos';

alter table public.perfis drop constraint if exists perfis_visibilidade_check;
alter table public.perfis
  add constraint perfis_visibilidade_check
  check (visibilidade in ('privado', 'amigos', 'publico'));


-- ------------------------------------------------------------
-- 2) A tabela
-- ------------------------------------------------------------
create table if not exists public.seguidores (
  seguidor   uuid        not null default auth.uid(),
  seguido    uuid        not null,
  created_at timestamptz not null default now()
);

-- A chave primária é o PAR, não um id próprio: seguir duas vezes não é
-- um estado que exista, e deixar o banco recusar é melhor do que o app
-- lembrar de conferir antes. `filaAdd` já trata 23505 como sucesso
-- disfarçado (ver lib/fila.js), então uma tentativa repetida não
-- estoura nada.
alter table public.seguidores drop constraint if exists seguidores_pkey cascade;
alter table public.seguidores
  add constraint seguidores_pkey primary key (seguidor, seguido);

alter table public.seguidores
  drop constraint if exists seguidores_seguidor_fkey,
  drop constraint if exists seguidores_seguido_fkey,
  drop constraint if exists seguidores_nao_a_si_mesmo;

alter table public.seguidores
  add constraint seguidores_seguidor_fkey foreign key (seguidor)
      references auth.users(id) on delete cascade,
  add constraint seguidores_seguido_fkey foreign key (seguido)
      references auth.users(id) on delete cascade,
  -- Seguir a si mesmo não quer dizer nada e sujaria toda contagem.
  add constraint seguidores_nao_a_si_mesmo check (seguidor <> seguido);


-- ------------------------------------------------------------
-- 3) RLS de `seguidores`
-- ------------------------------------------------------------
alter table public.seguidores enable row level security;

drop policy if exists "envolvidos veem quem segue quem" on public.seguidores;
drop policy if exists "so voce segue por voce"          on public.seguidores;
drop policy if exists "so voce deixa de seguir"         on public.seguidores;

-- Os dois lados veem a linha. Quem segue precisa saber que segue; quem
-- é seguido precisa poder listar seus seguidores.
--
-- Note que NÃO existe "todo mundo vê": a lista de quem alguém segue é
-- um mapa de interesses, e abri-la para estranhos é o tipo de coisa que
-- ninguém pede e todo mundo estranha depois.
create policy "envolvidos veem quem segue quem" on public.seguidores for select
  using (auth.uid() = seguidor or auth.uid() = seguido);

-- Seguir é ato próprio e não pede aceite — é a diferença para a
-- amizade. Mas continua sendo SEU ato: ninguém cria seguidor para você.
create policy "so voce segue por voce" on public.seguidores for insert
  with check (auth.uid() = seguidor);

-- Deixar de seguir é só de quem segue. O seguido NÃO pode apagar a
-- linha, e isso é deliberado: "tirar alguém de seguidor" é bloqueio, e
-- bloqueio não existe neste app ainda. Fazer pela metade — o seguidor
-- some e pode seguir de novo em dois toques — daria uma sensação de
-- proteção que não se sustenta.
create policy "so voce deixa de seguir" on public.seguidores for delete
  using (auth.uid() = seguidor);

-- Não há UPDATE: a linha é (quem, quem, quando). Não há o que editar.


-- ------------------------------------------------------------
-- 4) Índice
-- ------------------------------------------------------------
-- A chave primária (seguidor, seguido) já atende "quem eu sigo", que é
-- a consulta do feed. Falta o outro lado: "quem me segue", para a
-- contagem no perfil.
create index if not exists seguidores_seguido_idx
  on public.seguidores (seguido);


-- ------------------------------------------------------------
-- 5) Quem vê o perfil, agora
-- ------------------------------------------------------------
-- As políticas antigas continuam: dono e envolvidos em amizade. Estas
-- duas ACRESCENTAM — e é por isso que `seguidores` nasceu depois do
-- `atividades`, e não antes: ampliar uma política é mais seguro do que
-- já nascer aberto e ter de fechar.
drop policy if exists "seguidores veem o perfil" on public.perfis;
drop policy if exists "perfil publico e publico" on public.perfis;

create policy "seguidores veem o perfil" on public.perfis for select
  using (
    perfis.visibilidade in ('amigos', 'publico')
    and exists (
      select 1 from public.seguidores s
      where s.seguido = perfis.user_id and s.seguidor = auth.uid())
  );

-- `publico` é "qualquer pessoa LOGADA", não "a internet". Quem não tem
-- conta continua só com o link `?share=`, que é outra porta e continua
-- desligada por padrão.
create policy "perfil publico e publico" on public.perfis for select
  using (perfis.visibilidade = 'publico' and auth.uid() is not null);

-- ⚠️ Repare no que NÃO está aqui: nenhuma política nova em `obras`.
-- Seguir dá o perfil e o feed, não a estante. A estante continua sendo
-- da amizade — e do link, para quem não tem conta.


-- ------------------------------------------------------------
-- 6) Quem vê o feed, agora
-- ------------------------------------------------------------
-- Mesma ideia: a política "amigos veem a atividade" do atividades.sql
-- continua, e esta acrescenta quem segue.
--
-- A visibilidade entra aqui também, e é o que responde à borda "sigo
-- alguém que depois fecha o perfil": a linha de `seguidores` continua
-- existindo e para de valer no mesmo instante. Se a pessoa reabrir,
-- você volta a ver sem precisar seguir de novo.
drop policy if exists "seguidores veem a atividade" on public.atividades;

create policy "seguidores veem a atividade" on public.atividades for select
  using (
    exists (
      select 1 from public.seguidores s
      join public.perfis p on p.user_id = s.seguido
      where s.seguido = atividades.user_id
        and s.seguidor = auth.uid()
        and p.visibilidade in ('amigos', 'publico'))
  );


-- ------------------------------------------------------------
-- 7) Relatório
-- ------------------------------------------------------------
select
  (select count(*) from information_schema.tables
    where table_schema = 'public' and table_name = 'seguidores')       as tabela_existe,
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'perfis'
      and column_name = 'visibilidade')                                as coluna_visibilidade,
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'seguidores')          as politicas_seguidores,
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'perfis')              as politicas_perfis,
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'atividades')          as politicas_atividades,
  (select relrowsecurity from pg_class
    where oid = 'public.seguidores'::regclass)                         as rls_ligada,
  -- ninguém muda de estado ao rodar isto: todo perfil que já existe
  -- continua com a visibilidade que o app já praticava
  (select count(*) from public.perfis where visibilidade = 'amigos')   as perfis_em_amigos,
  (select count(*) from public.perfis where visibilidade <> 'amigos')  as perfis_mudados;


-- Esperado: tabela_existe 1, coluna_visibilidade 1,
--           politicas_seguidores 3, politicas_perfis 6,
--           politicas_atividades 5, rls_ligada true,
--           perfis_em_amigos = quantos perfis você tem,
--           perfis_mudados 0.
--
-- Para desfazer:
--   drop table if exists public.seguidores;
--   alter table public.perfis drop column if exists visibilidade;
--   drop policy if exists "seguidores veem a atividade" on public.atividades;
