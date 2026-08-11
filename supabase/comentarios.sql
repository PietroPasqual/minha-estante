-- ============================================================
--  Comentar um post do feed
--
--  PARA REVISAR E RODAR no editor SQL do painel. Depende de
--  atividades.sql.
-- ============================================================

create table if not exists public.comentarios (
  id           uuid        not null default gen_random_uuid(),
  atividade_id uuid        not null,
  user_id      uuid        not null default auth.uid(),
  texto        text,
  imagem_url   text,
  created_at   timestamptz not null default now()
);

-- Quem já tinha rodado a primeira versão (só `texto`, `not null`) ganha
-- a coluna nova e a obrigatoriedade cai — um comentário agora pode ser
-- só uma foto, sem legenda nenhuma, do mesmo jeito que um post pode.
alter table public.comentarios add column if not exists imagem_url text;
alter table public.comentarios alter column texto drop not null;

alter table public.comentarios drop constraint if exists comentarios_pkey cascade;
alter table public.comentarios add constraint comentarios_pkey primary key (id);

alter table public.comentarios
  drop constraint if exists comentarios_atividade_id_fkey,
  drop constraint if exists comentarios_user_id_fkey;

alter table public.comentarios
  add constraint comentarios_atividade_id_fkey foreign key (atividade_id)
      references public.atividades(id) on delete cascade,
  add constraint comentarios_user_id_fkey foreign key (user_id)
      references auth.users(id) on delete cascade;

-- Duas regras separadas, e não uma: "tem conteúdo" e "não passou do
-- teto" são perguntas diferentes, e misturá-las numa CHECK só deixava a
-- foto "perdoar" um texto longo demais (as duas eram uma soma OU).
--
-- O teto acompanha a legenda do post (ver LegendaModal.jsx, 280
-- caracteres): um comentário maior que a legenda do próprio post
-- soaria estranho na tela.
alter table public.comentarios drop constraint if exists comentarios_texto_check;
alter table public.comentarios drop constraint if exists comentarios_texto_tamanho;
alter table public.comentarios
  add constraint comentarios_texto_tamanho
  check (texto is null or length(texto) <= 280);

alter table public.comentarios drop constraint if exists comentarios_tem_conteudo;
alter table public.comentarios
  add constraint comentarios_tem_conteudo
  check (
    (texto is not null and length(btrim(texto)) > 0)
    or imagem_url is not null
  );


-- ------------------------------------------------------------
-- RLS
-- ------------------------------------------------------------
-- Mesmo desenho de curtidas-atividade.sql: o `exists` PERGUNTA à RLS de
-- `atividades` em vez de repetir as três regras dela aqui.
alter table public.comentarios enable row level security;

drop policy if exists "quem ve o post ve os comentarios" on public.comentarios;
drop policy if exists "so voce comenta por voce"         on public.comentarios;
drop policy if exists "so voce apaga seu comentario"     on public.comentarios;

create policy "quem ve o post ve os comentarios" on public.comentarios for select
  using (exists (
    select 1 from public.atividades a where a.id = comentarios.atividade_id));

create policy "so voce comenta por voce" on public.comentarios for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.atividades a where a.id = comentarios.atividade_id)
  );

create policy "so voce apaga seu comentario" on public.comentarios for delete
  using (auth.uid() = user_id);

-- Sem policy de UPDATE: a mesma filosofia de `atividades` — um
-- comentário é o registro de que algo foi dito, não um texto vivo.
-- Quem se arrepende apaga; corrigir seria reescrever o que já foi lido.

-- A foto do comentário sobe para o MESMO bucket "posts" dos posts (ver
-- posts-storage-setup.sql) — é a mesma ideia (uma imagem que pertence a
-- um registro do feed para sempre), então não precisa de bucket
-- próprio nem de política nova.


-- ------------------------------------------------------------
-- Índice
-- ------------------------------------------------------------
-- A consulta de sempre: os comentários de UM post, mais antigos
-- primeiro (ordem de conversa).
create index if not exists comentarios_atividade_idx
  on public.comentarios (atividade_id, created_at);


-- ------------------------------------------------------------
-- Relatório
-- ------------------------------------------------------------
select
  (select count(*) from information_schema.tables
    where table_schema = 'public' and table_name = 'comentarios')  as tabela_existe,
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'comentarios'
      and column_name = 'imagem_url')                              as coluna_imagem,
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'comentarios')     as politicas,
  (select relrowsecurity from pg_class
    where oid = 'public.comentarios'::regclass)                   as rls_ligada;

-- Esperado: tabela_existe 1, coluna_imagem 1, politicas 3, rls_ligada true.
--
-- Para desfazer:
--   drop table if exists public.comentarios;
