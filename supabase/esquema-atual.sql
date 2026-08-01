-- ============================================================
--  RETRATO das tabelas e funções em produção — 2026-08-01
--
--  Reconstruído de information_schema.columns e pg_get_functiondef.
--
--  LIMITE IMPORTANTE: esta fonte mostra colunas, tipos e defaults —
--  NÃO mostra chaves primárias, chaves estrangeiras, índices nem
--  constraints de unicidade. Então este arquivo serve para LER o
--  esquema, não para recriar o banco do zero. Para um dump fiel:
--
--      npx supabase link --project-ref <ref>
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
