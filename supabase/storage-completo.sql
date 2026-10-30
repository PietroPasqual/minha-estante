-- ============================================================
--  Storage: os TRÊS baldes, com limite e tipos
--  Rode este SQL uma vez no editor SQL do Supabase.
--
--  POR QUE ESTE ARQUIVO EXISTE
--  O balde `capas` é usado pelo app desde sempre (capaService.js) e NÃO
--  estava versionado em lugar nenhum: ele foi criado no painel, e o
--  repositório só o mencionava num `drop policy` de limpeza. Um projeto
--  vazio montado a partir daqui subia sem ele, e o envio de capa falhava
--  sem que nada no código explicasse por quê.
--
--  Os outros dois (`avatars`, em perfil-avatar-setup.sql, e `posts`, em
--  posts-storage-setup.sql) já estavam versionados, mas nenhum dos três
--  declarava LIMITE DE TAMANHO nem TIPOS PERMITIDOS. Essas duas coisas
--  só existiam no JavaScript — ou seja, do lado de quem envia, que é
--  justamente o lado que não vale como guarda. Uma chamada direta à API
--  do Storage, com o token da própria pessoa, subia um arquivo de 500 MB
--  ou um `.html` no balde público.
--
--  Pode rodar mais de uma vez: tudo é "if not exists", "on conflict do
--  update" ou "drop antes de criar".
-- ============================================================

-- ------------------------------------------------------------
--  1) Os baldes
--
--  `public = true` nos três: as imagens aparecem na estante de quem
--  visita e no feed, sem sessão. O que os protege não é o segredo da
--  URL, é a política de escrita — ninguém escreve fora da própria pasta.
--
--  5 MB é o mesmo número que o `avatarService.js` e o `capaService.js`
--  já usavam; aqui ele passa a valer de verdade.
--
--  ---------- os tipos, e por que `capas` tem uma lista maior ----------
--  `image/svg+xml` fica de FORA nos três, de propósito: SVG é documento
--  com script dentro, e num balde público ele é servido do mesmo
--  domínio das imagens. É esse o ponto da lista.
--
--  `avatars` recebe a lista curta porque o app já a aplica: o corte
--  exporta sempre JPEG, e o `avatarService` recusa o resto (Bloco 3).
--
--  `capas` recebe GIF, AVIF e HEIC junto. O `capaService` ainda aceita
--  qualquer `image/*`, então fechar em três formatos aqui recusaria
--  envio que funciona HOJE — capa em GIF, ou a foto que o iPhone manda
--  em HEIC. Uma regra de banco que quebra o app é uma regra que alguém
--  desliga na semana seguinte.
--
--  Quando o `capaService` passar a recusar do lado do cliente (como o
--  de avatar faz), esta lista pode encolher para os três primeiros.
-- ------------------------------------------------------------
--  `banners` é o banner do perfil (Configurações › Aparência). A coluna
--  `perfis.banner_url` já existia (perfil-fase-2.sql), presa por CHECK a
--  este balde — que não existia, e por isso não havia como trocar o
--  banner pelo app. Mesma lista curta do `avatars`: o app já a aplica.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 5242880, array['image/jpeg','image/png','image/webp']),
  ('capas',   'capas',   true, 5242880,
     array['image/jpeg','image/png','image/webp','image/gif','image/avif','image/heic']),
  ('posts',   'posts',   true, 5242880, array['image/jpeg','image/png','image/webp']),
  ('banners', 'banners', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ------------------------------------------------------------
--  2) As políticas do balde `capas`
--
--  Mesma forma dos outros dois: imagem pública pela URL, e leitura pela
--  API e escrita só na própria pasta (<user_id>/...). O `capaService.caminhoDaCapa` já
--  espera exatamente essa estrutura e recusa apagar o que está fora
--  dela — a política aqui é o que torna essa recusa uma garantia, e não
--  uma gentileza do cliente.
--
--  DROP antes de CREATE porque `create policy` não tem "if not exists"
--  e este arquivo precisa poder rodar de novo.
--
--  ---------- por que DOIS nomes para cada regra ----------
--  A primeira versão deste arquivo derrubava só os nomes que eu supus.
--  Rodando em produção, os drops não acharam nada e os creates se
--  SOMARAM aos que já existiam: `capas` ficou com oito políticas em vez
--  de quatro.
--
--  Não abriu nada — os pares têm regra idêntica, conferida caractere
--  por caractere —, mas oito políticas onde bastam quatro é o tipo de
--  coisa que faz a próxima pessoa a revisar isto perder uma tarde.
--
--  Os nomes antigos (`usuario ...`, `capas visíveis para todos`) são os
--  que o balde ganhou quando foi criado à mão no painel. Ficam nos
--  `drop` para o arquivo convergir a partir de qualquer estado.
-- ------------------------------------------------------------
-- ---------- a leitura pela API é da própria pasta ----------
-- Era "leitura pública" (`using (bucket_id = 'capas')`), e isso deixava
-- LISTAR o balde inteiro sem conta. A imagem continua abrindo para
-- qualquer um pela URL pública, que não consulta a RLS — ver o
-- cabeçalho do storage-sem-listagem.sql, que é a migração disto.
drop policy if exists "capas visíveis para todos" on storage.objects;  -- nome do painel
drop policy if exists "capas: leitura pública" on storage.objects;
drop policy if exists "capas: ler a própria pasta" on storage.objects;
create policy "capas: ler a própria pasta"
  on storage.objects for select to authenticated
  using (bucket_id = 'capas' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "usuario envia sua capa" on storage.objects;  -- nome do painel
drop policy if exists "capas: enviar na própria pasta" on storage.objects;
create policy "capas: enviar na própria pasta"
  on storage.objects for insert
  with check (bucket_id = 'capas' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "usuario atualiza sua capa" on storage.objects;  -- nome do painel
drop policy if exists "capas: trocar da própria pasta" on storage.objects;
create policy "capas: trocar da própria pasta"
  on storage.objects for update
  using (bucket_id = 'capas' and (storage.foldername(name))[1] = auth.uid()::text);

-- Uma só, e com este nome. O `correcoes-seguranca.sql` derrubou a
-- duplicada ("capas: apagar da própria pasta"), que dizia exatamente a
-- mesma coisa com outro nome — duas políticas iguais não somam
-- segurança, só somam lugares para conferir quando algo dá errado.
drop policy if exists "usuario apaga sua capa" on storage.objects;  -- nome do painel
drop policy if exists "capas: apagar arquivo da própria pasta" on storage.objects;
create policy "capas: apagar arquivo da própria pasta"
  on storage.objects for delete
  using (bucket_id = 'capas' and (storage.foldername(name))[1] = auth.uid()::text);

-- ------------------------------------------------------------
--  3) As políticas de `avatars` e `posts`
--
--  Elas nasceram no perfil-avatar-setup.sql e no posts-storage-setup.sql,
--  e vieram para cá pelo mesmo motivo que o `capas`: para os três
--  baldes serem UM arquivo só, que monta o Storage inteiro do zero. Os
--  dois originais continuam no repositório como registro — o de avatar
--  também cria colunas de `perfis`, que não são assunto daqui.
--
--  São as MESMAS regras, com os mesmos nomes: rodar isto num banco que
--  já as tem não muda nada.
-- ------------------------------------------------------------
drop policy if exists "avatares: leitura pública" on storage.objects;
drop policy if exists "avatares: ler a própria pasta" on storage.objects;
create policy "avatares: ler a própria pasta"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatares: enviar na própria pasta" on storage.objects;
create policy "avatares: enviar na própria pasta"
  on storage.objects for insert
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatares: trocar da própria pasta" on storage.objects;
create policy "avatares: trocar da própria pasta"
  on storage.objects for update
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- É esta que o `descartarAvatar` usa para desfazer um envio que o perfil
-- recusou. Sem ela, o arquivo novo fica órfão no balde.
drop policy if exists "avatares: apagar da própria pasta" on storage.objects;
create policy "avatares: apagar da própria pasta"
  on storage.objects for delete
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "imagens de post: leitura pública" on storage.objects;
drop policy if exists "imagens de post: ler a própria pasta" on storage.objects;
create policy "imagens de post: ler a própria pasta"
  on storage.objects for select to authenticated
  using (bucket_id = 'posts' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "imagens de post: enviar na própria pasta" on storage.objects;
create policy "imagens de post: enviar na própria pasta"
  on storage.objects for insert
  with check (bucket_id = 'posts' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "imagens de post: trocar da própria pasta" on storage.objects;
create policy "imagens de post: trocar da própria pasta"
  on storage.objects for update
  using (bucket_id = 'posts' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "imagens de post: apagar da própria pasta" on storage.objects;
create policy "imagens de post: apagar da própria pasta"
  on storage.objects for delete
  using (bucket_id = 'posts' and (storage.foldername(name))[1] = auth.uid()::text);


-- O banner segue as regras do avatar, com os mesmos quatro gestos.
drop policy if exists "banners: ler a própria pasta" on storage.objects;
create policy "banners: ler a própria pasta"
  on storage.objects for select to authenticated
  using (bucket_id = 'banners' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "banners: enviar na própria pasta" on storage.objects;
create policy "banners: enviar na própria pasta"
  on storage.objects for insert
  with check (bucket_id = 'banners' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "banners: trocar da própria pasta" on storage.objects;
create policy "banners: trocar da própria pasta"
  on storage.objects for update
  using (bucket_id = 'banners' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "banners: apagar da própria pasta" on storage.objects;
create policy "banners: apagar da própria pasta"
  on storage.objects for delete
  using (bucket_id = 'banners' and (storage.foldername(name))[1] = auth.uid()::text);


-- ------------------------------------------------------------
--  4) Conferência
--
--  Roda no fim e mostra uma tabela: cada balde, se tem limite, se tem
--  lista de tipos, e quantas políticas responde. O esperado é
--  5242880 / 3 tipos / 4 políticas em cada linha.
-- ------------------------------------------------------------
select
  b.id                                            as balde,
  b.public                                        as publico,
  b.file_size_limit                               as limite_bytes,
  coalesce(array_length(b.allowed_mime_types, 1), 0) as tipos,
  (select count(*)
     from pg_policies p
    where p.schemaname = 'storage'
      and p.tablename  = 'objects'
      -- Os parênteses importam: sem eles o `or` se solta do `and` e a
      -- conta passa a incluir política de qualquer balde.
      and (p.qual       like '%' || b.id || '%'
        or p.with_check like '%' || b.id || '%'))  as politicas
from storage.buckets b
where b.id in ('avatars', 'banners', 'capas', 'posts')
order by b.id;
