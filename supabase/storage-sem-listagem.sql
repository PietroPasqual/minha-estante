-- ============================================================
--  Storage: a imagem continua pública; a LISTAGEM do balde, não
--
--  PARA REVISAR E RODAR no editor SQL do painel. Idempotente. Não apaga
--  nem move arquivo nenhum, e não muda nenhuma URL.
--
--  ---------- o que estava aberto ----------
--  Os três baldes (`avatars`, `capas`, `posts`) tinham
--
--      create policy "<balde>: leitura pública" on storage.objects
--        for select using (bucket_id = '<balde>');
--
--  e isso é MAIS do que "a imagem abre para qualquer um". É também
--  `storage.from('capas').list('')` para qualquer um, inclusive sem
--  conta: a lista de todas as pastas (= o uuid de toda pessoa que já
--  subiu uma imagem) e de todos os arquivos dentro delas — até a imagem
--  de um post que só os amigos viam.
--
--  ---------- por que dá para fechar sem quebrar imagem nenhuma ----------
--  Balde `public = true` serve o arquivo pela URL pública
--  (`/storage/v1/object/public/...`) SEM consultar a RLS. É essa a URL
--  que o app usa em todo lugar (`getPublicUrl`, avatarService e
--  capaService). A política de SELECT só é consultada pela API
--  autenticada do Storage: listar, baixar por `download()`, assinar URL
--  — e o `returning` do próprio envio.
--
--  O app só faz uma dessas coisas: `avatarService.limparAvatarsAntigos`
--  lista a PRÓPRIA pasta para apagar as fotos velhas. Então a leitura
--  pela API fica presa à própria pasta, exatamente como a escrita já era.
--  É o que o Security Advisor pede no aviso "public bucket allows
--  listing".
-- ============================================================

drop policy if exists "avatares: leitura pública"        on storage.objects;
drop policy if exists "capas: leitura pública"           on storage.objects;
drop policy if exists "capas visíveis para todos"        on storage.objects;  -- nome do painel
drop policy if exists "imagens de post: leitura pública" on storage.objects;

drop policy if exists "avatares: ler a própria pasta" on storage.objects;
create policy "avatares: ler a própria pasta"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "capas: ler a própria pasta" on storage.objects;
create policy "capas: ler a própria pasta"
  on storage.objects for select to authenticated
  using (bucket_id = 'capas' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "imagens de post: ler a própria pasta" on storage.objects;
create policy "imagens de post: ler a própria pasta"
  on storage.objects for select to authenticated
  using (bucket_id = 'posts' and (storage.foldername(name))[1] = auth.uid()::text);

-- Os baldes continuam públicos: é isso que mantém as URLs funcionando.
-- Conferido aqui para o caso de alguém ter mexido no painel.
select
  b.id                                                    as balde,
  b.public                                                as publico_por_url,
  (select count(*) from pg_policies p
    where p.schemaname = 'storage' and p.tablename = 'objects'
      and p.cmd = 'SELECT'
      and p.qual like '%' || b.id || '%'
      and p.qual not like '%foldername%')                 as leituras_sem_pasta,
  (select count(*) from pg_policies p
    where p.schemaname = 'storage' and p.tablename = 'objects'
      and p.cmd = 'SELECT'
      and p.qual like '%' || b.id || '%'
      and p.qual like '%foldername%')                     as leituras_da_propria_pasta
from storage.buckets b
where b.id in ('avatars', 'capas', 'posts')
order by b.id;

-- Esperado: publico_por_url true, leituras_sem_pasta 0,
-- leituras_da_propria_pasta 1, nos três.
--
-- ---------- para desfazer ----------
--   drop policy "avatares: ler a própria pasta" on storage.objects;
--   create policy "avatares: leitura pública" on storage.objects
--     for select using (bucket_id = 'avatars');
--   (idem para capas e posts)
