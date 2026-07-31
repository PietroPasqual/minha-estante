-- ============================================================
--  Perfil: foto e bio
--  Rode este SQL uma vez no editor SQL do Supabase.
-- ============================================================

alter table public.perfis
  add column if not exists avatar_url text,
  add column if not exists bio text;

-- Bucket público para as fotos de perfil (uma pasta por usuário).
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

-- Qualquer pessoa pode ver as fotos (bucket público), mas só o dono
-- pode enviar, trocar ou apagar dentro da própria pasta (<user_id>/...).
create policy "avatares: leitura pública"
  on storage.objects for select
  using (bucket_id = 'avatars');

create policy "avatares: enviar na própria pasta"
  on storage.objects for insert
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "avatares: trocar da própria pasta"
  on storage.objects for update
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "avatares: apagar da própria pasta"
  on storage.objects for delete
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
