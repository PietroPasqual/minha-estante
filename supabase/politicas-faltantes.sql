-- ============================================================
--  As políticas que o retrato do banco não guarda
--  Rode este SQL uma vez no editor SQL do Supabase.
--
--  ---------- por que este arquivo existe ----------
--  O `esquema-atual.sql` é o retrato do banco e a base de qualquer
--  instalação nova. Ele traz tabelas, constraints, índices, funções e
--  gatilhos — e NÃO traz políticas de RLS. O `politicas-atuais.sql`
--  cobre esse buraco, mas é um retrato de 01/08/2026 e alcança só onze
--  tabelas: as que existiam ali.
--
--  As outras onze nasceram DEPOIS, cada uma na sua migração, e as
--  políticas delas ficaram só lá — em arquivos que a ordem de
--  instalação classificava como "histórico, já no retrato". Estavam no
--  retrato as TABELAS; as políticas, não.
--
--  O efeito, numa instalação limpa: onze tabelas com a RLS ligada
--  (`rls-ligada.sql`) e nenhuma política. Isso não vaza nada — o
--  Postgres nega tudo por padrão —, mas TRANCA: anotação não salva,
--  meta não grava, coleção não abre, feed não carrega, e nada disso dá
--  mensagem de erro que explique.
--
--  Quem achou foi a conferência prévia do `rls-ligada.sql`, que conta
--  políticas por tabela antes de ligar qualquer coisa.
--
--  EM PRODUÇÃO ISTO NÃO MUDA NADA: lá cada migração criou a sua. É
--  `drop` antes de `create`, com o mesmo nome e a mesma regra.
--
--  As políticas abaixo foram EXTRAÍDAS dos arquivos originais, e não
--  reescritas: cada bloco diz de onde veio.
-- ============================================================

-- ------------------------------------------------------------
--  atividades — de atividades.sql, seguidores.sql
-- ------------------------------------------------------------
drop policy if exists "dono ve sua atividade" on public.atividades;
create policy "dono ve sua atividade" on public.atividades for select
  using (auth.uid() = user_id);

drop policy if exists "amigos veem a atividade" on public.atividades;
create policy "amigos veem a atividade" on public.atividades for select
  using (exists (
    select 1 from public.amizades a
    where a.status = 'aceita'
      and ((a.de = auth.uid()   and a.para = atividades.user_id)
        or (a.para = auth.uid() and a.de   = atividades.user_id))));

drop policy if exists "dono publica sua atividade" on public.atividades;
create policy "dono publica sua atividade" on public.atividades for insert
  with check (
    auth.uid() = user_id
    and (obra_id is null or exists (
      select 1 from public.obras o
      where o.id = atividades.obra_id and o.user_id = auth.uid()))
  );

drop policy if exists "dono apaga sua atividade" on public.atividades;
create policy "dono apaga sua atividade" on public.atividades for delete
  using (auth.uid() = user_id);

drop policy if exists "seguidores veem a atividade" on public.atividades;
create policy "seguidores veem a atividade" on public.atividades for select
  using (
    exists (
      select 1 from public.seguidores s
      join public.perfis p on p.user_id = s.seguido
      where s.seguido = atividades.user_id
        and s.seguidor = auth.uid()
        and p.visibilidade in ('amigos', 'publico'))
  );


-- ------------------------------------------------------------
--  buscas — de busca-cache.sql
-- ------------------------------------------------------------
drop policy if exists "cache de busca: leitura para quem tem conta" on public.buscas;
create policy "cache de busca: leitura para quem tem conta"
  on public.buscas for select to authenticated using (true);


-- ------------------------------------------------------------
--  colecoes — de listas-publicas.sql
-- ------------------------------------------------------------
drop policy if exists "dono ve suas colecoes" on public.colecoes;
create policy "dono ve suas colecoes" on public.colecoes for select
  using (auth.uid() = user_id);

drop policy if exists "dono cria colecao" on public.colecoes;
create policy "dono cria colecao" on public.colecoes for insert
  with check (auth.uid() = user_id);

drop policy if exists "dono altera sua colecao" on public.colecoes;
create policy "dono altera sua colecao" on public.colecoes for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "dono apaga sua colecao" on public.colecoes;
create policy "dono apaga sua colecao" on public.colecoes for delete
  using (auth.uid() = user_id);


-- ------------------------------------------------------------
--  comentarios — de comentarios.sql
-- ------------------------------------------------------------
drop policy if exists "quem ve o post ve os comentarios" on public.comentarios;
create policy "quem ve o post ve os comentarios" on public.comentarios for select
  using (exists (
    select 1 from public.atividades a where a.id = comentarios.atividade_id));

drop policy if exists "so voce comenta por voce" on public.comentarios;
create policy "so voce comenta por voce" on public.comentarios for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.atividades a where a.id = comentarios.atividade_id)
  );

drop policy if exists "so voce apaga seu comentario" on public.comentarios;
create policy "so voce apaga seu comentario" on public.comentarios for delete
  using (auth.uid() = user_id);


-- ------------------------------------------------------------
--  curtidas_atividade — de curtidas-atividade.sql
-- ------------------------------------------------------------
drop policy if exists "quem ve o post ve quem curtiu" on public.curtidas_atividade;
create policy "quem ve o post ve quem curtiu" on public.curtidas_atividade for select
  using (exists (
    select 1 from public.atividades a where a.id = curtidas_atividade.atividade_id));

drop policy if exists "so voce curte por voce" on public.curtidas_atividade;
create policy "so voce curte por voce" on public.curtidas_atividade for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.atividades a where a.id = curtidas_atividade.atividade_id)
  );

drop policy if exists "so voce descurte" on public.curtidas_atividade;
create policy "so voce descurte" on public.curtidas_atividade for delete
  using (auth.uid() = user_id);


-- ------------------------------------------------------------
--  erros — de erros.sql
-- ------------------------------------------------------------
drop policy if exists "qualquer um registra erro" on public.erros;
create policy "qualquer um registra erro" on public.erros
  for insert with check (true);


-- ------------------------------------------------------------
--  metas — de meta-semanal.sql
-- ------------------------------------------------------------
drop policy if exists "so o dono ve sua meta" on public.metas;
create policy "so o dono ve sua meta" on public.metas
  for select using (auth.uid() = user_id);

drop policy if exists "so o dono cria sua meta" on public.metas;
create policy "so o dono cria sua meta" on public.metas
  for insert with check (auth.uid() = user_id);

drop policy if exists "so o dono muda sua meta" on public.metas;
create policy "so o dono muda sua meta" on public.metas
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);


-- ------------------------------------------------------------
--  midias — de midias.sql
-- ------------------------------------------------------------
drop policy if exists "catalogo: leitura para quem tem conta" on public.midias;
create policy "catalogo: leitura para quem tem conta"
  on public.midias for select to authenticated using (true);


-- ------------------------------------------------------------
--  obras_notas — de notas-em-tabela-propria.sql
-- ------------------------------------------------------------
drop policy if exists "so o dono ve suas notas" on public.obras_notas;
create policy "so o dono ve suas notas" on public.obras_notas
  for select using (auth.uid() = user_id);

drop policy if exists "so o dono cria suas notas" on public.obras_notas;
create policy "so o dono cria suas notas" on public.obras_notas
  for insert with check (auth.uid() = user_id);

drop policy if exists "so o dono muda suas notas" on public.obras_notas;
create policy "so o dono muda suas notas" on public.obras_notas
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "so o dono apaga suas notas" on public.obras_notas;
create policy "so o dono apaga suas notas" on public.obras_notas
  for delete using (auth.uid() = user_id);


-- ------------------------------------------------------------
--  perfis_share — de share-em-tabela-propria.sql
-- ------------------------------------------------------------
drop policy if exists "so o dono ve seu token" on public.perfis_share;
create policy "so o dono ve seu token" on public.perfis_share
  for select using (auth.uid() = user_id);

drop policy if exists "so o dono cria seu token" on public.perfis_share;
create policy "so o dono cria seu token" on public.perfis_share
  for insert with check (auth.uid() = user_id);

drop policy if exists "so o dono liga e desliga" on public.perfis_share;
create policy "so o dono liga e desliga" on public.perfis_share
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);


-- ------------------------------------------------------------
--  seguidores — de seguidores.sql
-- ------------------------------------------------------------
drop policy if exists "envolvidos veem quem segue quem" on public.seguidores;
create policy "envolvidos veem quem segue quem" on public.seguidores for select
  using (auth.uid() = seguidor or auth.uid() = seguido);

drop policy if exists "so voce segue por voce" on public.seguidores;
create policy "so voce segue por voce" on public.seguidores for insert
  with check (auth.uid() = seguidor);

drop policy if exists "so voce deixa de seguir" on public.seguidores;
create policy "so voce deixa de seguir" on public.seguidores for delete
  using (auth.uid() = seguidor);

-- ============================================================
--  Conferência
--
--  Nenhuma linha aqui significa: toda tabela de `public` com a RLS
--  ligada tem ao menos uma política. Linha aparecendo é tabela trancada.
-- ============================================================
select c.relname as tabela_trancada, c.relrowsecurity as rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
left join pg_policies p on p.schemaname = 'public' and p.tablename = c.relname
where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
group by c.relname, c.relrowsecurity
having count(p.policyname) = 0
order by c.relname;
