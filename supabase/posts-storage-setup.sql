-- ============================================================
--  Posts: imagem opcional nos posts do feed
--  Rode este SQL uma vez no editor SQL do Supabase.
--
--  Não mexe em `atividades` — `dados` já é jsonb livre (até 500
--  caracteres, ver atividades.sql), e `imagem_url` entra ali junto da
--  `legenda`, sem coluna nova nem migração.
-- ============================================================

-- Bucket público para as imagens de post (uma pasta por usuário, como
-- em avatars — ver perfil-avatar-setup.sql). Ao contrário dos avatares,
-- aqui NUNCA se apaga o arquivo de outro post: cada post é dono da sua
-- própria imagem para sempre, não só da mais recente.
insert into storage.buckets (id, name, public)
values ('posts', 'posts', true)
on conflict (id) do nothing;

create policy "imagens de post: leitura pública"
  on storage.objects for select
  using (bucket_id = 'posts');

create policy "imagens de post: enviar na própria pasta"
  on storage.objects for insert
  with check (bucket_id = 'posts' and (storage.foldername(name))[1] = auth.uid()::text);

-- Trocar e apagar não têm caminho no app hoje (o post nasce com a
-- imagem que tem, e não existe UI para apagar um post) — mas ficam
-- aqui, do mesmo jeito que em avatars, para o dia em que existirem não
-- precisar de outra rodada de SQL.
create policy "imagens de post: trocar da própria pasta"
  on storage.objects for update
  using (bucket_id = 'posts' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "imagens de post: apagar da própria pasta"
  on storage.objects for delete
  using (bucket_id = 'posts' and (storage.foldername(name))[1] = auth.uid()::text);
