-- ============================================================
--  Push de capítulo novo — tabela de inscrições
--  Rode este SQL uma vez no editor SQL do Supabase.
-- ============================================================

create table if not exists public.push_inscricoes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  created_at  timestamptz not null default now()
);

alter table public.push_inscricoes enable row level security;

-- cada pessoa só enxerga e mexe nas próprias inscrições
create policy "própria inscrição: ler"
  on public.push_inscricoes for select
  using (auth.uid() = user_id);

create policy "própria inscrição: criar"
  on public.push_inscricoes for insert
  with check (auth.uid() = user_id);

create policy "própria inscrição: apagar"
  on public.push_inscricoes for delete
  using (auth.uid() = user_id);

create index if not exists push_inscricoes_user_idx
  on public.push_inscricoes (user_id);
