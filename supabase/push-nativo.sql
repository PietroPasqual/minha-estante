-- ============================================================
--  Tokens de push do app nativo — tabela PRÓPRIA, e não `push_inscricoes`
--
--  Rodar no editor SQL do painel. Aditivo e idempotente: pode rodar de
--  novo sem estragar nada. O rollback está no fim do arquivo, comentado.
--
--  ---------- por que não reusar a `push_inscricoes` ----------
--  Ela é de Web Push, e a forma do dado é outra. Web Push guarda um
--  `endpoint` (uma URL do serviço do navegador) mais duas chaves de
--  criptografia (`p256dh`, `auth`) que o servidor usa para cifrar o
--  conteúdo antes de entregar. O push nativo não tem nada disso: tem um
--  token opaco emitido pela Apple ou pelo Google, e quem cifra é a
--  plataforma.
--
--  Espremer os dois na mesma tabela exigiria três colunas anuláveis que
--  só valem para metade das linhas, e um `endpoint` de mentira para
--  satisfazer o `not null unique`. A função de envio teria de perguntar
--  "que tipo de linha é esta?" antes de cada entrega — e errar essa
--  pergunta manda o conteúdo pelo protocolo errado.
--
--  Duas tabelas, duas formas, nenhuma coluna anulável por acidente.
--
--  ---------- a chave é (instalação), e não (usuário) ----------
--  A mesma pessoa tem celular e tablet; o mesmo aparelho recebe duas
--  contas. O que identifica o destino de uma notificação não é nenhum
--  dos dois sozinho: é a INSTALAÇÃO. `instalacao_id` é um uuid que o app
--  gera na primeira abertura e guarda no armazenamento seguro.
--
--  A unicidade vai no `token`, e não no par: a plataforma pode reemitir
--  o mesmo token para outra instalação depois de uma reinstalação, e
--  duas linhas com o mesmo token fariam a pessoa receber tudo em
--  duplicata.
--
--  ---------- `ambiente` existe para o dia do engano ----------
--  Um token de desenvolvimento não recebe de um servidor de produção, e
--  vice-versa. Sem a coluna, esse engano aparece como "a notificação não
--  chega" — sem erro em lugar nenhum, que é o pior formato possível.
-- ============================================================

create table if not exists public.push_nativo (
  id             uuid        primary key default gen_random_uuid(),
  user_id        uuid        not null references auth.users (id) on delete cascade,
  instalacao_id  uuid        not null,
  plataforma     text        not null,
  ambiente       text        not null default 'producao',
  token          text        not null unique,
  criado_em      timestamptz not null default now(),
  visto_em       timestamptz not null default now(),
  revogado_em    timestamptz,
  constraint push_nativo_plataforma_conhecida
    check (plataforma in ('ios', 'android')),
  constraint push_nativo_ambiente_conhecido
    check (ambiente in ('desenvolvimento', 'preview', 'producao'))
);

-- Uma linha VIVA por instalação. Parcial, e não único da tabela: depois
-- de revogada, a mesma instalação pode registrar um token novo — é o que
-- acontece quando a pessoa reinstala o app. Sem o `where`, a segunda
-- instalação seria recusada e o aparelho ficaria mudo para sempre.
create unique index if not exists push_nativo_instalacao_viva_idx
  on public.push_nativo (instalacao_id)
  where revogado_em is null;

-- O envio pergunta "quais tokens vivos desta pessoa, neste ambiente?".
-- Parcial pelo mesmo motivo: linha revogada nunca entra nessa resposta e
-- não tem por que ocupar o índice.
create index if not exists push_nativo_entrega_idx
  on public.push_nativo (user_id, ambiente)
  where revogado_em is null;

alter table public.push_nativo enable row level security;

-- ---------- a segunda tranca, além da política ----------
-- O Supabase concede os direitos de tabela a `anon` e `authenticated` por
-- padrão. A política decide QUAIS LINHAS; o `revoke` decide se a tabela
-- é alcançável. Mesmo padrão do `denuncias.sql`.
revoke all on public.push_nativo from anon;
grant select, insert, update, delete on public.push_nativo to authenticated;

drop policy if exists "próprio token: ler" on public.push_nativo;
create policy "próprio token: ler"
  on public.push_nativo for select
  using ((select auth.uid()) = user_id);

drop policy if exists "próprio token: registrar" on public.push_nativo;
create policy "próprio token: registrar"
  on public.push_nativo for insert
  with check ((select auth.uid()) = user_id);

-- O app atualiza `visto_em` a cada abertura e carimba `revogado_em` no
-- logout. O `with check` repete a condição do `using` para que um update
-- não consiga MOVER a linha para outra conta.
drop policy if exists "próprio token: atualizar" on public.push_nativo;
create policy "próprio token: atualizar"
  on public.push_nativo for update
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "próprio token: apagar" on public.push_nativo;
create policy "próprio token: apagar"
  on public.push_nativo for delete
  using ((select auth.uid()) = user_id);

notify pgrst, 'reload schema';

-- ---------- conferência ----------
-- Espera-se: rls_ligada = true, e quatro políticas.
select
  (select relrowsecurity
     from pg_class
    where oid = 'public.push_nativo'::regclass)              as rls_ligada,
  (select count(*)
     from pg_policies
    where schemaname = 'public'
      and tablename = 'push_nativo')                         as politicas,
  (select count(*)
     from pg_indexes
    where schemaname = 'public'
      and tablename = 'push_nativo')                         as indices;

-- ---------- rollback ----------
-- Apaga a tabela e tudo que pende dela. Não há dado de outra pessoa
-- aqui, e nenhum outro objeto referencia esta tabela — por isso o
-- rollback cabe num comando.
--
--   drop table if exists public.push_nativo;
--   notify pgrst, 'reload schema';
