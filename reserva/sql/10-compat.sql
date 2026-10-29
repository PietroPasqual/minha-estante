-- ============================================================
--  Compatibilidade: o que o Supabase traz e o prelúdio do repositório
--  (supabase/instalacao/00-preludio.sql) só resume. Roda DEPOIS da
--  instalação do banco e ANTES de carregar os dados. Idempotente.
--
--  Variável: -v authenticator_senha='…'   (a senha do papel do PostgREST)
-- ============================================================

-- ---------- auth.users: o que o auth próprio precisa ----------
alter table auth.users
  add column if not exists encrypted_password  text,
  add column if not exists email_confirmed_at  timestamptz,
  add column if not exists raw_app_meta_data   jsonb not null default '{}'::jsonb,
  add column if not exists updated_at          timestamptz;

create unique index if not exists users_email_minusculo_idx on auth.users (lower(email));

-- ---------- auth.uid() & cia leem o JWT que o PostgREST publica ----------
-- O PostgREST 12 publica `request.jwt.claims` (JSON); o prelúdio só lia
-- `request.jwt.claim.sub`. Aceita os dois (os testes antigos usam o segundo).
create or replace function auth.jwt() returns jsonb
  language sql stable as $$
    select coalesce(
      nullif(current_setting('request.jwt.claims', true), '')::jsonb,
      jsonb_strip_nulls(jsonb_build_object(
        'sub',   nullif(current_setting('request.jwt.claim.sub', true), ''),
        'role',  nullif(current_setting('request.jwt.claim.role', true), ''),
        'email', nullif(current_setting('request.jwt.claim.email', true), '')))
    )
  $$;

create or replace function auth.uid() returns uuid
  language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;

create or replace function auth.role() returns text
  language sql stable as $$ select coalesce(nullif(auth.jwt() ->> 'role', ''), 'anon') $$;

create or replace function auth.email() returns text
  language sql stable as $$ select nullif(auth.jwt() ->> 'email', '') $$;

grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.jwt(), auth.uid(), auth.role(), auth.email() to anon, authenticated, service_role;

-- ---------- papéis ----------
-- No Supabase o service_role ignora a RLS (é o que as Edge Functions usam).
alter role service_role bypassrls;

-- O PostgREST conecta como `authenticator` e TROCA para anon/authenticated/
-- service_role conforme o `role` do JWT. Ele mesmo não pode ler nada.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticator') then
    create role authenticator login noinherit;
  end if;
end $$;
select format('alter role authenticator with password %L', :'authenticator_senha') \gexec
grant anon, authenticated, service_role to authenticator;

-- O front/servidor só enxergam o schema public (e o storage por RLS).
grant usage on schema storage to service_role;
