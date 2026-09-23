-- ============================================================
--  As políticas que o retrato do banco não guarda
--
--  ---------- PARA QUE SERVE ----------
--  Só para montar um banco NOVO a partir deste repositório. Em produção
--  ele não é necessário: lá cada migração já criou a sua política.
--
--  ---------- por que ele existe ----------
--  O `esquema-atual.sql` é o retrato do banco e a base de qualquer
--  instalação nova. Ele traz tabelas, constraints, índices, funções e
--  gatilhos — e NÃO traz políticas de RLS. O `politicas-atuais.sql`
--  cobre parte disso, mas é um retrato de 01/08/2026 e alcança só as
--  onze tabelas que existiam ali.
--
--  As outras onze nasceram depois, cada uma na sua migração, e as
--  políticas ficaram só lá. Somado ao `rls-ligada.sql`, o resultado era
--  uma instalação limpa com essas onze tabelas com RLS ligada e nenhuma
--  política: não vaza nada — o Postgres nega tudo —, e nada funciona.
--  Anotação não salva, meta não grava, coleção não abre, feed não
--  carrega, e nada disso dá mensagem que explique.
--
--  ---------- como este arquivo foi produzido ----------
--  NÃO foi copiado dos arquivos de migração. A primeira tentativa fez
--  isso e estava errada: `"dono publica sua atividade"` nasceu no
--  `atividades.sql` e foi SUBSTITUÍDA duas vezes depois — pelo
--  `repost.sql` e pelo `repost-fix-recursao.sql`, cujo nome já diz que
--  corrige uma recursão. Copiar do primeiro arquivo reverteria a
--  correção. E uma política do `feed-publico.sql` ficou de fora.
--
--  Então a história foi REPRODUZIDA num Postgres descartável, na ordem
--  das migrações, e o que está abaixo é o `pg_policies` do resultado —
--  ou seja, a última versão de cada uma, como o banco a guarda.
--
--  `drop` antes de cada `create` para poder rodar de novo: `create
--  policy` não tem "if not exists".
-- ============================================================

-- ------------------------------------------------------------
--  atividades — de atividades.sql, repost.sql, repost-fix-recursao.sql, feed-publico.sql
-- ------------------------------------------------------------
drop policy if exists "amigos veem a atividade" on public.atividades;
create policy "amigos veem a atividade" on public.atividades
  for select
  using ((EXISTS ( SELECT 1
   FROM amizades a
  WHERE ((a.status = 'aceita'::text) AND (((a.de = auth.uid()) AND (a.para = atividades.user_id)) OR ((a.para = auth.uid()) AND (a.de = atividades.user_id)))))));

-- ---------- esta fica DERRUBADA, e não é esquecimento ----------
-- O `feed-publico.sql` a criou: "qualquer pessoa logada vê a atividade
-- de qualquer perfil com visibilidade = 'publico'". E o padrão de
-- visibilidade virou 'publico' (visibilidade-publica-padrao.sql), que
-- também subiu quem já tinha conta e nunca mexeu nisso.
--
-- Somando os dois: a atividade de contas que NUNCA escolheram aparecer
-- para estranhos ficou legível por estranhos. O `feed-desligado.sql`
-- derrubou a política por isso — a tela do Feed saiu do app, mas tirar
-- a TELA não tira o ACESSO: a tabela é lida pela API com a chave
-- anônima, e quem decide o que ela devolve é a RLS.
--
-- Uma versão anterior deste arquivo a RECRIAVA, porque foi montada
-- reproduzindo as migrações sem incluir as que desfazem. Uma instalação
-- limpa reabriria o vazamento. Quem achou foi a conferência prévia
-- rodada em produção: lá `atividades` tem 5 políticas, e o repositório
-- montava 6.
drop policy if exists "atividade publica e publica" on public.atividades;


drop policy if exists "dono apaga sua atividade" on public.atividades;
create policy "dono apaga sua atividade" on public.atividades
  for delete
  using ((auth.uid() = user_id));

drop policy if exists "dono publica sua atividade" on public.atividades;
create policy "dono publica sua atividade" on public.atividades
  for insert
  with check (((auth.uid() = user_id) AND ((obra_id IS NULL) OR (EXISTS ( SELECT 1
   FROM obras o
  WHERE ((o.id = atividades.obra_id) AND (o.user_id = auth.uid()))))) AND ((repost_de IS NULL) OR atividade_visivel_para(repost_de, auth.uid()))));

drop policy if exists "dono ve sua atividade" on public.atividades;
create policy "dono ve sua atividade" on public.atividades
  for select
  using ((auth.uid() = user_id));

drop policy if exists "seguidores veem a atividade" on public.atividades;
create policy "seguidores veem a atividade" on public.atividades
  for select
  using ((EXISTS ( SELECT 1
   FROM (seguidores s
     JOIN perfis p ON ((p.user_id = s.seguido)))
  WHERE ((s.seguido = atividades.user_id) AND (s.seguidor = auth.uid()) AND (p.visibilidade = ANY (ARRAY['amigos'::text, 'publico'::text]))))));


-- ------------------------------------------------------------
--  buscas — de busca-cache.sql, e SUPERADA
-- ------------------------------------------------------------
-- A política "leitura para quem tem conta" (`using (true)`) deixava
-- qualquer conta listar todos os termos do cache. O
-- `buscas-so-pela-funcao.sql` a derrubou: a leitura é só pela
-- `busca_em_cache`, que é `security definer` e não depende de política.
-- Fica o `drop` sem `create`, como a "dono adiciona membros" logo
-- abaixo: recriá-la aqui reabriria a listagem a cada nova execução
-- deste arquivo.
drop policy if exists "cache de busca: leitura para quem tem conta" on public.buscas;


-- ------------------------------------------------------------
--  colecoes — de listas-publicas.sql
-- ------------------------------------------------------------
drop policy if exists "dono altera sua colecao" on public.colecoes;
create policy "dono altera sua colecao" on public.colecoes
  for update
  using ((auth.uid() = user_id))
  with check ((auth.uid() = user_id));

drop policy if exists "dono apaga sua colecao" on public.colecoes;
create policy "dono apaga sua colecao" on public.colecoes
  for delete
  using ((auth.uid() = user_id));

drop policy if exists "dono cria colecao" on public.colecoes;
create policy "dono cria colecao" on public.colecoes
  for insert
  with check ((auth.uid() = user_id));

drop policy if exists "dono ve suas colecoes" on public.colecoes;
create policy "dono ve suas colecoes" on public.colecoes
  for select
  using ((auth.uid() = user_id));


-- ------------------------------------------------------------
--  comentarios — de comentarios.sql
-- ------------------------------------------------------------
drop policy if exists "quem ve o post ve os comentarios" on public.comentarios;
create policy "quem ve o post ve os comentarios" on public.comentarios
  for select
  using ((EXISTS ( SELECT 1
   FROM atividades a
  WHERE (a.id = comentarios.atividade_id))));

drop policy if exists "so voce apaga seu comentario" on public.comentarios;
create policy "so voce apaga seu comentario" on public.comentarios
  for delete
  using ((auth.uid() = user_id));

drop policy if exists "so voce comenta por voce" on public.comentarios;
create policy "so voce comenta por voce" on public.comentarios
  for insert
  with check (((auth.uid() = user_id) AND (EXISTS ( SELECT 1
   FROM atividades a
  WHERE (a.id = comentarios.atividade_id)))));


-- ------------------------------------------------------------
--  curtidas_atividade — de curtidas-atividade.sql
-- ------------------------------------------------------------
drop policy if exists "quem ve o post ve quem curtiu" on public.curtidas_atividade;
create policy "quem ve o post ve quem curtiu" on public.curtidas_atividade
  for select
  using ((EXISTS ( SELECT 1
   FROM atividades a
  WHERE (a.id = curtidas_atividade.atividade_id))));

drop policy if exists "so voce curte por voce" on public.curtidas_atividade;
create policy "so voce curte por voce" on public.curtidas_atividade
  for insert
  with check (((auth.uid() = user_id) AND (EXISTS ( SELECT 1
   FROM atividades a
  WHERE (a.id = curtidas_atividade.atividade_id)))));

drop policy if exists "so voce descurte" on public.curtidas_atividade;
create policy "so voce descurte" on public.curtidas_atividade
  for delete
  using ((auth.uid() = user_id));


-- ------------------------------------------------------------
--  erros — de erros.sql
-- ------------------------------------------------------------
drop policy if exists "qualquer um registra erro" on public.erros;
create policy "qualquer um registra erro" on public.erros
  for insert
  with check (true);


-- ------------------------------------------------------------
--  metas — de meta-semanal.sql
-- ------------------------------------------------------------
drop policy if exists "so o dono cria sua meta" on public.metas;
create policy "so o dono cria sua meta" on public.metas
  for insert
  with check ((auth.uid() = user_id));

drop policy if exists "so o dono muda sua meta" on public.metas;
create policy "so o dono muda sua meta" on public.metas
  for update
  using ((auth.uid() = user_id))
  with check ((auth.uid() = user_id));

drop policy if exists "so o dono ve sua meta" on public.metas;
create policy "so o dono ve sua meta" on public.metas
  for select
  using ((auth.uid() = user_id));


-- ------------------------------------------------------------
--  midias — de midias.sql
-- ------------------------------------------------------------
drop policy if exists "catalogo: leitura para quem tem conta" on public.midias;
create policy "catalogo: leitura para quem tem conta" on public.midias
  for select
  to authenticated
  using (true);


-- ------------------------------------------------------------
--  obras_notas — de notas-em-tabela-propria.sql
-- ------------------------------------------------------------
drop policy if exists "so o dono apaga suas notas" on public.obras_notas;
create policy "so o dono apaga suas notas" on public.obras_notas
  for delete
  using ((auth.uid() = user_id));

drop policy if exists "so o dono cria suas notas" on public.obras_notas;
create policy "so o dono cria suas notas" on public.obras_notas
  for insert
  with check ((auth.uid() = user_id));

drop policy if exists "so o dono muda suas notas" on public.obras_notas;
create policy "so o dono muda suas notas" on public.obras_notas
  for update
  using ((auth.uid() = user_id))
  with check ((auth.uid() = user_id));

drop policy if exists "so o dono ve suas notas" on public.obras_notas;
create policy "so o dono ve suas notas" on public.obras_notas
  for select
  using ((auth.uid() = user_id));


-- ------------------------------------------------------------
--  perfis_share — de share-em-tabela-propria.sql
-- ------------------------------------------------------------
drop policy if exists "so o dono cria seu token" on public.perfis_share;
create policy "so o dono cria seu token" on public.perfis_share
  for insert
  with check ((auth.uid() = user_id));

drop policy if exists "so o dono liga e desliga" on public.perfis_share;
create policy "so o dono liga e desliga" on public.perfis_share
  for update
  using ((auth.uid() = user_id))
  with check ((auth.uid() = user_id));

drop policy if exists "so o dono ve seu token" on public.perfis_share;
create policy "so o dono ve seu token" on public.perfis_share
  for select
  using ((auth.uid() = user_id));


-- ------------------------------------------------------------
--  seguidores — de seguidores.sql
-- ------------------------------------------------------------
drop policy if exists "envolvidos veem quem segue quem" on public.seguidores;
create policy "envolvidos veem quem segue quem" on public.seguidores
  for select
  using (((auth.uid() = seguidor) OR (auth.uid() = seguido)));

drop policy if exists "so voce deixa de seguir" on public.seguidores;
create policy "so voce deixa de seguir" on public.seguidores
  for delete
  using ((auth.uid() = seguidor));

drop policy if exists "so voce segue por voce" on public.seguidores;
create policy "so voce segue por voce" on public.seguidores
  for insert
  with check ((auth.uid() = seguidor));

-- ------------------------------------------------------------
--  E as três que nasceram DEPOIS do retrato de 01/08
--
--  Estas são de tabelas que o `politicas-atuais.sql` cobre — mas ele é
--  um retrato daquele dia, e estas vieram depois:
--
--    grupo_membros  <- grupo-so-com-amigos.sql, que é conserto de FURO:
--                      qualquer pessoa adicionava a vítima a um grupo
--                      e lia a estante inteira dela, `notes` incluso.
--                      Ele DERRUBA a "dono adiciona membros" que o
--                      rodar-tudo.sql cria — por isso o drop abaixo, e
--                      por isso este arquivo roda DEPOIS dele.
--    perfis         <- feed-publico.sql e seguidores.sql
-- ------------------------------------------------------------

-- Superada pelo conserto logo abaixo: as duas juntas somariam, e a
-- permissiva mais frouxa venceria.
drop policy if exists "dono adiciona membros" on public.grupo_membros;

drop policy if exists "dono adiciona amigos, ou voce entra" on public.grupo_membros;
create policy "dono adiciona amigos, ou voce entra" on public.grupo_membros
  for insert
  with check (((EXISTS ( SELECT 1
   FROM grupos g
  WHERE ((g.id = grupo_membros.grupo_id) AND (g.dono = auth.uid())))) AND ((user_id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM amizades a
  WHERE ((a.status = 'aceita'::text) AND (((a.de = auth.uid()) AND (a.para = grupo_membros.user_id)) OR ((a.para = auth.uid()) AND (a.de = grupo_membros.user_id)))))))));

drop policy if exists "perfil publico e publico" on public.perfis;
create policy "perfil publico e publico" on public.perfis
  for select
  using (((visibilidade = 'publico'::text) AND (auth.uid() IS NOT NULL)));

drop policy if exists "seguidores veem o perfil" on public.perfis;
create policy "seguidores veem o perfil" on public.perfis
  for select
  using (((visibilidade = ANY (ARRAY['amigos'::text, 'publico'::text])) AND (EXISTS ( SELECT 1
   FROM seguidores s
  WHERE ((s.seguido = perfis.user_id) AND (s.seguidor = auth.uid()))))));

-- ============================================================
--  Conferência
--
--  Nenhuma linha significa: toda tabela de `public` com a RLS ligada tem
--  ao menos uma política. Linha aparecendo é tabela TRANCADA.
-- ============================================================
select c.relname as tabela_trancada
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
left join pg_policies p on p.schemaname = 'public' and p.tablename = c.relname
where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
group by c.relname
having count(p.policyname) = 0
order by c.relname;
