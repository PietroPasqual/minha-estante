-- ============================================================
--  RETRATO das tabelas e funções em produção — 2026-08-01
--
--  Reconstruído de information_schema.columns e pg_get_functiondef.
--
--  Colunas, defaults, chaves, constraints e índices — tudo exportado
--  do banco (information_schema, pg_constraint, pg_indexes,
--  pg_get_functiondef). Serve para ler E para recriar.
--
--  Zero gatilhos: pg_trigger não devolve nenhuma linha em public.
--  Quem preenche obras.updated_at é o app (ver melhorias-banco.sql).
--
--  Para um dump gerado pelo próprio Postgres, sem intermediário:
--      npx supabase db dump -f supabase/esquema.sql --schema public
-- ============================================================


-- ---------- obras: o coração do app ----------
create table if not exists public.obras (
  id               uuid        not null default gen_random_uuid(),
  user_id          uuid        not null default auth.uid(),
  name             text        not null,
  link             text,
  chapter          numeric     default 0,
  status           text        not null default 'lendo',       -- lendo | comecar | finalizado
  favorite         boolean     not null default false,
  rating           numeric,
  cover_url        text,
  tags             text[]      not null default '{}',          -- inclui a tag reservada _arquivada
  last_chapter     numeric,
  first_chapter    numeric,
  notes            text,                                       -- anotação PRIVADA
  serie            text,                                       -- nome da pasta/coleção
  compartilhada_de uuid,                                       -- de quem a obra foi importada
  pub_status       text        not null default 'lancamento',
  tipo             text        not null default 'manga',
  temporada        integer,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);


-- ---------- perfis ----------
create table if not exists public.perfis (
  user_id        uuid    not null default auth.uid(),
  share_id       uuid    not null default gen_random_uuid(),   -- token do link público
  share_enabled  boolean not null default false,
  display_name   text,
  username       text,                                          -- o @nick
  avatar_url     text,
  bio            text
);


-- ---------- social ----------
create table if not exists public.amizades (
  id         uuid        not null default gen_random_uuid(),
  de         uuid        not null,
  para       uuid        not null,
  status     text        not null default 'pendente',           -- pendente | aceita
  created_at timestamptz not null default now()
);

create table if not exists public.grupos (
  id         uuid        not null default gen_random_uuid(),
  nome       text        not null,
  dono       uuid        not null default auth.uid(),
  emoji      text        default '📚',
  created_at timestamptz not null default now()
);

create table if not exists public.grupo_membros (
  grupo_id  uuid        not null,
  user_id   uuid        not null,
  papel     text        not null default 'membro',
  entrou_em timestamptz not null default now()
);

create table if not exists public.mensagens (
  id         uuid        not null default gen_random_uuid(),
  de         uuid        not null default auth.uid(),
  para       uuid        not null,
  texto      text        not null,
  created_at timestamptz not null default now()
);

create table if not exists public.grupo_mensagens (
  id         uuid        not null default gen_random_uuid(),
  grupo_id   uuid        not null,
  de         uuid        not null default auth.uid(),
  texto      text        not null,
  created_at timestamptz not null default now()
);

create table if not exists public.curtidas (
  obra_id    uuid        not null,
  user_id    uuid        not null default auth.uid(),
  created_at timestamptz not null default now()
);


-- ---------- números ----------
create table if not exists public.leituras (
  id         uuid        not null default gen_random_uuid(),
  user_id    uuid        not null default auth.uid(),
  obra_id    uuid,
  delta      numeric     not null,                              -- quantos capítulos, + ou −
  created_at timestamptz not null default now()
);

create table if not exists public.visitas (
  dono  uuid   not null,
  total bigint not null default 0
);


-- ---------- avisos ----------
create table if not exists public.push_inscricoes (
  id         uuid        not null default gen_random_uuid(),
  user_id    uuid        not null,
  endpoint   text        not null,
  p256dh     text        not null,
  auth       text        not null,
  created_at timestamptz not null default now()
);


-- ============================================================
--  Funções (RPCs)
--  Todas SECURITY DEFINER com search_path fixo — é o que permite
--  consultar auth.users sem abrir a tabela para o cliente.
-- ============================================================

-- Usada pelas políticas de grupo. Sem ela, a política de
-- grupo_membros consultaria a própria tabela e entraria em recursão.
create or replace function public.eh_membro(g uuid)
returns boolean language sql stable security definer set search_path to 'public'
as $$
  select exists (
    select 1 from public.grupo_membros
    where grupo_id = g and user_id = auth.uid()
  );
$$;

-- Convidar amigo pelo @nick.
create or replace function public.buscar_por_nick(nick text)
returns table (user_id uuid, display_name text, username text)
language sql stable security definer set search_path to 'public'
as $$
  select p.user_id,
         coalesce(p.display_name, split_part(u.email, '@', 1)),
         p.username
  from public.perfis p
  join auth.users u on u.id = p.user_id
  where lower(p.username) = lower(trim(nick))
  limit 1;
$$;

-- Disponível se ninguém usa, ou se quem usa é você mesmo.
create or replace function public.nick_disponivel(nick text)
returns boolean language sql stable security definer set search_path to 'public'
as $$
  select not exists (
    select 1 from public.perfis
    where lower(username) = lower(trim(nick)) and user_id <> auth.uid()
  );
$$;

-- Contador de visitas. Escreve numa tabela sem política de INSERT:
-- só estas duas funções conseguem alimentá-la.
create or replace function public.registrar_visita(dono_id uuid)
returns void language sql security definer set search_path to 'public'
as $$
  insert into public.visitas (dono, total) values (dono_id, 1)
  on conflict (dono) do update set total = public.visitas.total + 1;
$$;

create or replace function public.registrar_visita_share(share uuid)
returns void language sql security definer set search_path to 'public'
as $$
  insert into public.visitas (dono, total)
  select p.user_id, 1 from public.perfis p
  where p.share_id = share and p.share_enabled = true
  on conflict (dono) do update set total = public.visitas.total + 1;
$$;

-- estante_publica() está em correcoes-seguranca.sql: a versão em
-- produção devolve o campo `notes`, que não deveria sair no link.


-- ============================================================
--  Chaves, constraints e índices
-- ============================================================

alter table public.obras
  add constraint obras_pkey primary key (id),
  add constraint obras_user_id_fkey foreign key (user_id)
      references auth.users(id) on delete cascade,
  -- a obra importada sobrevive a quem a compartilhou: só perde a marca
  add constraint obras_compartilhada_de_fkey foreign key (compartilhada_de)
      references auth.users(id) on delete set null,
  add constraint obras_status_check check (status in ('lendo', 'comecar', 'finalizado')),
  add constraint obras_tipo_check check (tipo in ('manga', 'serie', 'dorama', 'anime', 'filme', 'livro')),
  add constraint obras_pub_status_check check (pub_status in ('lancamento', 'finalizada', 'pausada')),
  add constraint obras_rating_check check (rating >= 0 and rating <= 10),
  add constraint obras_temporada_check check (temporada is null or (temporada >= 1 and temporada <= 99));

alter table public.perfis
  add constraint perfis_pkey primary key (user_id),
  add constraint perfis_share_id_key unique (share_id),
  add constraint perfis_user_id_fkey foreign key (user_id)
      references auth.users(id) on delete cascade;

-- o @nick é único sem diferenciar maiúsculas, e só quando existe
create unique index perfis_username_unico
  on public.perfis (lower(username)) where username is not null;

alter table public.amizades
  add constraint amizades_pkey primary key (id),
  -- impede o mesmo convite repetido, mas NÃO o invertido
  -- (ver melhorias-banco.sql)
  add constraint amizades_de_para_key unique (de, para),
  add constraint amizades_de_fkey foreign key (de) references auth.users(id) on delete cascade,
  add constraint amizades_para_fkey foreign key (para) references auth.users(id) on delete cascade,
  add constraint amizades_check check (de <> para),
  add constraint amizades_status_check check (status in ('pendente', 'aceita'));

alter table public.grupos
  add constraint grupos_pkey primary key (id),
  add constraint grupos_dono_fkey foreign key (dono) references auth.users(id) on delete cascade,
  add constraint grupos_nome_check check (char_length(nome) between 1 and 60);

alter table public.grupo_membros
  add constraint grupo_membros_pkey primary key (grupo_id, user_id),
  add constraint grupo_membros_grupo_id_fkey foreign key (grupo_id)
      references public.grupos(id) on delete cascade,
  add constraint grupo_membros_user_id_fkey foreign key (user_id)
      references auth.users(id) on delete cascade,
  add constraint grupo_membros_papel_check check (papel in ('dono', 'membro'));

alter table public.mensagens
  add constraint mensagens_pkey primary key (id),
  add constraint mensagens_de_fkey foreign key (de) references auth.users(id) on delete cascade,
  add constraint mensagens_para_fkey foreign key (para) references auth.users(id) on delete cascade,
  add constraint mensagens_texto_check check (char_length(texto) between 1 and 500);

alter table public.grupo_mensagens
  add constraint grupo_mensagens_pkey primary key (id),
  add constraint grupo_mensagens_grupo_id_fkey foreign key (grupo_id)
      references public.grupos(id) on delete cascade,
  add constraint grupo_mensagens_de_fkey foreign key (de)
      references auth.users(id) on delete cascade,
  add constraint grupo_mensagens_texto_check check (char_length(texto) between 1 and 500);

alter table public.curtidas
  add constraint curtidas_pkey primary key (obra_id, user_id),
  add constraint curtidas_obra_id_fkey foreign key (obra_id)
      references public.obras(id) on delete cascade,
  add constraint curtidas_user_id_fkey foreign key (user_id)
      references auth.users(id) on delete cascade;

alter table public.leituras
  add constraint leituras_pkey primary key (id),
  add constraint leituras_user_id_fkey foreign key (user_id)
      references auth.users(id) on delete cascade,
  add constraint leituras_obra_id_fkey foreign key (obra_id)
      references public.obras(id) on delete cascade;

alter table public.visitas
  add constraint visitas_pkey primary key (dono),
  add constraint visitas_dono_fkey foreign key (dono)
      references auth.users(id) on delete cascade;

alter table public.push_inscricoes
  add constraint push_inscricoes_pkey primary key (id),
  add constraint push_inscricoes_endpoint_key unique (endpoint),
  add constraint push_inscricoes_user_id_fkey foreign key (user_id)
      references auth.users(id) on delete cascade;

create index push_inscricoes_user_idx on public.push_inscricoes (user_id);

-- Fora esses, o banco não tem mais nenhum índice: toda coluna filtrada
-- pelo app que não seja chave está sem. Ver melhorias-banco.sql.


-- ============================================================
--  Extensões e tempo real
-- ============================================================

-- pgcrypto, uuid-ossp, unaccent, pg_stat_statements, supabase_vault, plpgsql

-- O app assina obras, mensagens e grupo_mensagens — as três estão
-- publicadas. `amizades` também está, sem ninguém escutando.
-- alter publication supabase_realtime add table public.obras, public.mensagens,
--   public.grupo_mensagens, public.amizades;
