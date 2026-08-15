-- ============================================================
--  PARTE 1 de 2 — a anotação privada sai da tabela que os amigos leem
--
--  RODE ANTES do deploy. Esta parte é ADITIVA: cria a tabela nova, copia
--  o que já existe e não apaga nada. O app velho continua funcionando
--  enquanto ela estiver de pé sozinha.
--
--  A parte 2 (`notas-remover-de-obras.sql`) apaga a coluna `notes` e é
--  ela que fecha o furo. Rode só DEPOIS de o app novo estar publicado.
--
--  ---------- o furo ----------
--  `obras.notes` é a anotação privada — o lugar onde se escreve "parei
--  aqui porque enjoei" e coisa bem mais pessoal. O esquema já a marca
--  como PRIVADA em comentário.
--
--  Mas a RLS é por LINHA, não por coluna. E há três políticas de leitura
--  na `obras`:
--
--    "dono pode ver suas obras"
--    "amigos podem ver obras"          <- quem tem amizade aceita
--    "colegas de grupo veem obras"     <- quem está no mesmo grupo
--
--  Quem passa por qualquer uma delas recebe a LINHA INTEIRA se pedir.
--  O app tem o cuidado de nunca selecionar `notes` para outra pessoa —
--  há três arquivos de teste guardando exatamente isso — mas o app não é
--  a regra. Um amigo que monte a requisição na mão
--  (`?select=notes,name`) lê as anotações de todas as obras de quem o
--  aceitou.
--
--  ---------- por que MOVER, e não tentar fechar a coluna ----------
--  Não existe RLS de coluna. O `grant` por coluna também não resolve:
--  dono e amigo são o MESMO papel (`authenticated`), então qualquer
--  permissão dada a um vale para o outro.
--
--  Sobra tirar o dado de lá. Numa tabela em que só o dono tem política,
--  o vazamento deixa de depender de o app se comportar — e continua
--  fechado para qualquer política que alguém venha a criar na `obras`
--  amanhã. É a mesma decisão (e o mesmo desenho) do
--  `share-em-tabela-propria.sql`.
-- ============================================================


-- ------------------------------------------------------------
-- 1) A tabela
-- ------------------------------------------------------------
-- Uma linha por obra, e a chave primária é o próprio `obra_id`: a
-- anotação é um campo da obra que mudou de endereço, não um histórico.
--
-- `on delete cascade` nas duas pontas: apagar a obra leva a anotação
-- junto (senão sobraria texto pessoal órfão, sem dono visível), e apagar
-- a conta leva tudo.
create table if not exists public.obras_notas (
  obra_id    uuid        not null,
  user_id    uuid        not null default auth.uid(),
  texto      text,
  updated_at timestamptz not null default now()
);

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'obras_notas_pkey') then
    alter table public.obras_notas add constraint obras_notas_pkey primary key (obra_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'obras_notas_obra_fkey') then
    alter table public.obras_notas add constraint obras_notas_obra_fkey
      foreign key (obra_id) references public.obras(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'obras_notas_user_fkey') then
    alter table public.obras_notas add constraint obras_notas_user_fkey
      foreign key (user_id) references auth.users(id) on delete cascade;
  end if;
end $$;

-- A busca é sempre "as anotações desta pessoa", para juntar com a
-- estante que o app acabou de carregar.
create index if not exists obras_notas_user_idx on public.obras_notas (user_id);


-- ------------------------------------------------------------
-- 2) Só o dono, em tudo
-- ------------------------------------------------------------
-- Nenhuma política para amigo, nem para colega de grupo. É o ponto
-- inteiro deste arquivo.
alter table public.obras_notas enable row level security;

drop policy if exists "so o dono ve suas notas" on public.obras_notas;
create policy "so o dono ve suas notas" on public.obras_notas
  for select using (auth.uid() = user_id);

drop policy if exists "so o dono cria suas notas" on public.obras_notas;
create policy "so o dono cria suas notas" on public.obras_notas
  for insert with check (auth.uid() = user_id);

-- `with check` além do `using`: sem ele um UPDATE poderia mover a linha
-- para outro `user_id` — tirar a anotação da posse de quem a escreveu.
drop policy if exists "so o dono muda suas notas" on public.obras_notas;
create policy "so o dono muda suas notas" on public.obras_notas
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "so o dono apaga suas notas" on public.obras_notas;
create policy "so o dono apaga suas notas" on public.obras_notas
  for delete using (auth.uid() = user_id);

-- RLS filtra LINHAS; `grant` decide se o papel toca na tabela. O
-- sintoma de faltar é a anotação parar de salvar em silêncio.
grant select, insert, update, delete on public.obras_notas to authenticated;


-- ------------------------------------------------------------
-- 3) Copia o que já existe
-- ------------------------------------------------------------
-- Só o que tem texto de verdade: anotação vazia ou só espaço não vira
-- linha. `on conflict do nothing` para o arquivo poder ser rodado duas
-- vezes sem estragar o que já foi copiado.
insert into public.obras_notas (obra_id, user_id, texto)
select o.id, o.user_id, o.notes
from public.obras o
where o.notes is not null and btrim(o.notes) <> ''
on conflict (obra_id) do nothing;


-- ------------------------------------------------------------
-- 4) Relatório
-- ------------------------------------------------------------
-- Um `select` só: o editor do painel mostra o resultado do último
-- comando, e isso já enganou uma leitura neste projeto.
select
  case when to_regclass('public.obras_notas') is not null
       then '✅ tabela criada' else '❌ não criou' end                    as tabela,
  case when (select relrowsecurity from pg_class where oid = 'public.obras_notas'::regclass)
       then '✅ RLS ligada' else '❌ RLS DESLIGADA' end                   as rls,
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'obras_notas')            as politicas,
  (select count(*) from public.obras
    where notes is not null and btrim(notes) <> '')                       as notas_na_obras,
  (select count(*) from public.obras_notas)                               as notas_copiadas,
  -- Estes dois números TÊM de bater. Se não baterem, não rode a parte 2:
  -- ela apaga a coluna de origem.
  case when (select count(*) from public.obras where notes is not null and btrim(notes) <> '')
          = (select count(*) from public.obras_notas)
       then '✅ copiou tudo — pode publicar o app e depois rodar a parte 2'
       else '❌ FALTOU COPIAR — não rode a parte 2' end                    as veredito;
