-- ============================================================
--  O que o Supabase já traz pronto
--
--  Este arquivo NÃO deve ser rodado num projeto Supabase: lá tudo isto
--  já existe. Ele existe para o teste de instalação limpa, que roda num
--  Postgres pelado (ver `instalacao/README.md`) e precisa que os nomes
--  de que os SQLs dependem estejam de pé antes.
--
--  São só os apoios: os schemas `auth`, `storage`, `extensions` e
--  `vault`, o `auth.uid()`, as tabelas que as políticas citam e as
--  extensões. Nenhuma regra de negócio mora aqui.
-- ============================================================

create extension if not exists pgcrypto;

create schema if not exists auth;
create schema if not exists storage;
create schema if not exists extensions;
create schema if not exists vault;

-- `auth.users` é a tabela real do Supabase, resumida ao que as chaves
-- estrangeiras deste projeto precisam.
create table if not exists auth.users (
  id                   uuid primary key default gen_random_uuid(),
  email                text,
  raw_user_meta_data   jsonb not null default '{}'::jsonb,
  created_at           timestamptz not null default now(),
  last_sign_in_at      timestamptz,
  confirmed_at         timestamptz
);

-- No Supabase estas leem o JWT da requisição. Aqui devolvem o que a
-- sessão do teste tiver posto em `request.jwt.claim.sub` — o suficiente
-- para as políticas de RLS serem criadas E exercidas.
create or replace function auth.uid() returns uuid
  language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;

create or replace function auth.role() returns text
  language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'authenticated')
  $$;

create or replace function auth.email() returns text
  language sql stable as $$
    select nullif(current_setting('request.jwt.claim.email', true), '')
  $$;

-- Os papéis que as políticas citam por nome.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
end $$;

grant usage on schema public to anon, authenticated, service_role;
-- Funções INVOKER/gatilhos chamam auth.uid() com os direitos de quem
-- escreve. O schema auth real do Supabase já concede este USAGE.
grant usage on schema auth to anon, authenticated, service_role;

-- ---------- os privilégios padrão do Supabase ----------
-- Todo projeto Supabase nasce com isto no schema `public`: tabela,
-- função e sequência NOVAS já vêm com todos os direitos para `anon` e
-- `authenticated`. É o que faz o `revoke ... from anon` ser necessário
-- em cada arquivo — e sem isto aqui, a instalação limpa nascia MAIS
-- fechada que o Supabase de verdade, e as provas passavam por um motivo
-- que produção não tem. Medido em 23/09/2026: com estas três linhas, o
-- visitante saía da instalação executando doze funções `security
-- definer` (ver nao-instala.txt, linha do fechar-anon.sql).
alter default privileges in schema public grant all on tables    to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

-- Storage, resumido ao que as políticas usam.
create table if not exists storage.buckets (
  id                 text primary key,
  name               text not null,
  public             boolean not null default false,
  file_size_limit    bigint,
  allowed_mime_types text[]
);

create table if not exists storage.objects (
  id        uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id),
  name      text not null,
  owner     uuid
);
alter table storage.objects enable row level security;

create or replace function storage.foldername(name text) returns text[]
  language sql immutable as $$
    select string_to_array(name, '/')
  $$;

-- O Vault, como o README-push.md o usa.
create table if not exists vault.decrypted_secrets (
  id               uuid primary key default gen_random_uuid(),
  name             text unique,
  decrypted_secret text
);
