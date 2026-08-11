-- ============================================================
--  Curtir um post do feed
--
--  PARA REVISAR E RODAR no editor SQL do painel. Depende de
--  atividades.sql.
--
--  ---------- por que uma tabela nova, e não a `curtidas` que já existe ----------
--  `curtidas` (obra_id, user_id) é "curtir uma obra na estante de um
--  amigo" — EstanteAmigo.jsx, chave e assunto diferentes. Aqui o
--  assunto é o POST do feed (a linha de `atividades`), não a obra.
--  Juntar as duas em uma coluna só faria `obra_id` e `atividade_id`
--  disputarem o mesmo lugar por coincidência de nome, quando são
--  conceitos diferentes: uma obra pode não ter atividade nenhuma
--  (importada em lote, sem publicar) e uma atividade pode não ter obra
--  (o `listou`). Portas diferentes, chaves diferentes — o mesmo
--  princípio de listas-publicas.sql.
-- ============================================================

create table if not exists public.curtidas_atividade (
  atividade_id uuid        not null,
  user_id      uuid        not null default auth.uid(),
  created_at   timestamptz not null default now()
);

-- A chave primária é o PAR, do mesmo jeito que `curtidas`: curtir duas
-- vezes não é um estado que exista, e o banco recusa a segunda em vez
-- de o app precisar lembrar de conferir antes. É também o que torna o
-- curtir seguro contra um clique duplo ou uma reenvio de rede.
alter table public.curtidas_atividade drop constraint if exists curtidas_atividade_pkey cascade;
alter table public.curtidas_atividade
  add constraint curtidas_atividade_pkey primary key (atividade_id, user_id);

alter table public.curtidas_atividade
  drop constraint if exists curtidas_atividade_atividade_id_fkey,
  drop constraint if exists curtidas_atividade_user_id_fkey;

alter table public.curtidas_atividade
  add constraint curtidas_atividade_atividade_id_fkey foreign key (atividade_id)
      references public.atividades(id) on delete cascade,
  add constraint curtidas_atividade_user_id_fkey foreign key (user_id)
      references auth.users(id) on delete cascade;


-- ------------------------------------------------------------
-- RLS
-- ------------------------------------------------------------
-- Quem pode ver o POST pode ver (e contar) quem curtiu. O `exists`
-- abaixo não reescreve as três regras de visibilidade de `atividades`
-- (dono, amigo, seguidor) — só PERGUNTA a ela: a subconsulta roda com a
-- mesma sessão de quem está perguntando, então ela já vem filtrada pela
-- RLS de `atividades` sozinha. "Curtidas de um post que eu não
-- enxergo" nunca aparece, sem eu copiar aqui o que já está lá.
alter table public.curtidas_atividade enable row level security;

drop policy if exists "quem ve o post ve quem curtiu" on public.curtidas_atividade;
drop policy if exists "so voce curte por voce"        on public.curtidas_atividade;
drop policy if exists "so voce descurte"              on public.curtidas_atividade;

create policy "quem ve o post ve quem curtiu" on public.curtidas_atividade for select
  using (exists (
    select 1 from public.atividades a where a.id = curtidas_atividade.atividade_id));

-- Curtir é ato próprio, e só vale para um post que dá para ver — sem a
-- segunda metade, um id de atividade adivinhado virava um jeito de
-- descobrir se ele existe pela resposta (insert aceito x recusado).
create policy "so voce curte por voce" on public.curtidas_atividade for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.atividades a where a.id = curtidas_atividade.atividade_id)
  );

create policy "so voce descurte" on public.curtidas_atividade for delete
  using (auth.uid() = user_id);

-- Sem policy de UPDATE: curtir é binário, existe ou não existe.


-- ------------------------------------------------------------
-- Índice
-- ------------------------------------------------------------
-- A chave primária (atividade_id, user_id) já atende "quantas curtidas
-- tem o post X" — é o prefixo dela. Falta o outro lado: "quais posts EU
-- curti", para marcar o coração cheio ao carregar a página sem uma
-- consulta por post.
create index if not exists curtidas_atividade_user_idx
  on public.curtidas_atividade (user_id);


-- ------------------------------------------------------------
-- Relatório
-- ------------------------------------------------------------
select
  (select count(*) from information_schema.tables
    where table_schema = 'public' and table_name = 'curtidas_atividade')  as tabela_existe,
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'curtidas_atividade')     as politicas,
  (select relrowsecurity from pg_class
    where oid = 'public.curtidas_atividade'::regclass)                   as rls_ligada;

-- Esperado: tabela_existe 1, politicas 3, rls_ligada true.
--
-- Para desfazer:
--   drop table if exists public.curtidas_atividade;
