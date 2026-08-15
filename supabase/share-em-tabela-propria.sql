-- ============================================================
--  O token do link sai do perfil — PARTE 1 de 2
--
--  RODE ESTA PRIMEIRO, e ela sozinha NÃO fecha nada: é aditiva de
--  propósito. Depois dela o app velho continua funcionando (as colunas
--  antigas seguem lá) e o app novo já funciona (a tabela nova existe).
--  Quem fecha o vazamento é a PARTE 2 — o `share-remover-do-perfis.sql`
--  —, e ela só pode rodar depois que o app novo estiver no ar.
--
--  ---------- o vazamento ----------
--  `perfis.share_id` é o token do link da estante pública: quem o tem,
--  lê a estante. E a política "perfil publico e publico" diz
--
--      (visibilidade = 'publico') AND (auth.uid() IS NOT NULL)
--
--  ou seja: QUALQUER pessoa logada lê a linha inteira de QUALQUER perfil
--  público — token incluso. E `visibilidade` nasce 'publico' desde o
--  visibilidade-publica-padrao.sql, então isso vale para todo mundo por
--  padrão.
--
--  Verificado no banco, com dois usuários e RLS ligada:
--
--    Vitima | share_id=18755934-8179-4bca-921f-42c363e45576 | share_enabled=false
--
--  ---------- por que isso não é urgente, e mesmo assim é ----------
--  Com `share_enabled = false` o token não abre nada: a
--  `estante_publica()` confere as duas coisas, e foi medido devolvendo
--  zero. O problema é o DIA em que a pessoa liga o compartilhamento —
--  quem colheu o token antes entra sem nunca ter recebido link, e o
--  dono não tem como saber. É risco que se acumula parado.
--
--  ---------- por que uma TABELA, e não `revoke` da coluna ----------
--  O Postgres tem permissão por coluna, e ela não serve aqui: dono e
--  estranho são o MESMO papel (`authenticated`). Tirar a coluna desse
--  papel tira do dono junto. A separação que existe é por LINHA, e é a
--  RLS que a faz — então o token precisa morar numa linha própria, numa
--  tabela cuja única política é "só o dono".
-- ============================================================


-- ------------------------------------------------------------
-- 1) A tabela do token
-- ------------------------------------------------------------
create table if not exists public.perfis_share (
  user_id       uuid not null default auth.uid(),
  share_id      uuid not null default gen_random_uuid(),
  share_enabled boolean not null default false
);

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'perfis_share_pkey') then
    alter table public.perfis_share add constraint perfis_share_pkey primary key (user_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'perfis_share_share_id_key') then
    alter table public.perfis_share add constraint perfis_share_share_id_key unique (share_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'perfis_share_user_id_fkey') then
    alter table public.perfis_share add constraint perfis_share_user_id_fkey
      foreign key (user_id) references auth.users(id) on delete cascade;
  end if;
end $$;


-- ------------------------------------------------------------
-- 2) O token de cada um vai junto — o MESMO, não um novo
-- ------------------------------------------------------------
-- Gerar token novo aqui quebraria todo link já compartilhado por aí. O
-- `on conflict do nothing` deixa rodar de novo sem estragar nada.
insert into public.perfis_share (user_id, share_id, share_enabled)
select user_id, share_id, share_enabled from public.perfis
on conflict (user_id) do nothing;


-- ------------------------------------------------------------
-- 3) A trava: só o dono, e ninguém mais
-- ------------------------------------------------------------
alter table public.perfis_share enable row level security;

drop policy if exists "so o dono ve seu token" on public.perfis_share;
create policy "so o dono ve seu token" on public.perfis_share
  for select using (auth.uid() = user_id);

drop policy if exists "so o dono cria seu token" on public.perfis_share;
create policy "so o dono cria seu token" on public.perfis_share
  for insert with check (auth.uid() = user_id);

-- O `with check` além do `using` não é repetição: sem ele, um UPDATE
-- poderia mover a linha para OUTRO `user_id` — sair da posse de quem
-- edita e entrar na de outra pessoa.
drop policy if exists "so o dono liga e desliga" on public.perfis_share;
create policy "so o dono liga e desliga" on public.perfis_share
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Sem política de DELETE: apagar a linha significaria perder o token, e
-- com ele todo link já compartilhado. Desligar é o gesto certo, e é o
-- que o UPDATE acima faz.

-- ---------- e a permissão de tabela, que é OUTRA camada ----------
-- RLS filtra LINHAS; `grant` decide se o papel toca na tabela. O
-- Supabase costuma conceder isso sozinho para tabela nova no `public`,
-- por privilégio padrão — mas "costuma" não é garantia, e o sintoma de
-- faltar é um "permission denied for table perfis_share" que derruba a
-- tela do perfil inteira. Escrito à mão, é redundante no melhor caso e
-- decisivo no pior.
--
-- `anon` fica de fora: quem não tem conta chega ao token só pelas duas
-- funções `security definer`, e elas não passam pela tabela.
grant select, insert, update on public.perfis_share to authenticated;


-- ------------------------------------------------------------
-- 4) As duas funções do link passam a ler a tabela nova
-- ------------------------------------------------------------
-- As duas são `security definer`: rodam com os privilégios do dono do
-- banco e por isso ATRAVESSAM a RLS da `perfis_share`. É o que faz o
-- link público funcionar para quem não é dono de nada — e é exatamente
-- o motivo de elas serem a ÚNICA porta para esse token.
--
-- `set search_path to 'public'` continua obrigatório: numa função
-- `definer`, sem ele, um schema plantado na frente faz `perfis_share`
-- resolver para outra tabela, e a função lê o que mandarem ela ler.

create or replace function public.registrar_visita_share(share uuid)
returns void language sql security definer set search_path to 'public'
as $$
  insert into public.visitas (dono, total)
  select s.user_id, 1 from public.perfis_share s
  where s.share_id = share and s.share_enabled = true
  on conflict (dono) do update set total = public.visitas.total + 1;
$$;

-- Mesma assinatura e mesmas colunas de antes: só troca de onde vem o
-- par (share_id, share_enabled). `notes` continua FORA — ver o
-- listas-publicas.sql para o porquê.
drop function if exists public.estante_publica(uuid);

create function public.estante_publica(share uuid)
returns table (
  id uuid, name text, link text, chapter numeric, status text,
  favorite boolean, rating numeric, cover_url text, tags text[],
  last_chapter numeric, first_chapter numeric, serie text,
  updated_at timestamptz, dono text, tipo text
)
language sql stable security definer set search_path to 'public'
as $function$
  select
    o.id, o.name, o.link, o.chapter, o.status, o.favorite,
    o.rating, o.cover_url, o.tags, o.last_chapter, o.first_chapter,
    o.serie, o.updated_at,
    coalesce(u.raw_user_meta_data ->> 'display_name', 'Leitor') as dono,
    o.tipo
  from public.perfis_share s
  join public.obras o on o.user_id = s.user_id
  join auth.users u on u.id = s.user_id
  where s.share_id = share and s.share_enabled = true
$function$;

grant execute on function public.estante_publica(uuid) to anon, authenticated;
grant execute on function public.registrar_visita_share(uuid) to anon, authenticated;


-- ------------------------------------------------------------
-- 5) Relatório
-- ------------------------------------------------------------
-- Um `select` só: o editor do painel mostra o resultado do último
-- comando, e isso já enganou uma leitura neste projeto.
select
  (select count(*) from public.perfis)                          as perfis,
  (select count(*) from public.perfis_share)                    as tokens_copiados,
  (select count(*) from public.perfis p
     join public.perfis_share s using (user_id)
    where p.share_id <> s.share_id)                             as tokens_diferentes,
  case when exists (select 1 from information_schema.columns
                     where table_schema='public' and table_name='perfis'
                       and column_name='share_id')
       then '⚠️ ainda em perfis — o vazamento SÓ fecha na parte 2'
       else '✅ já saiu de perfis' end                           as coluna_antiga,
  'agora publique o app novo; depois rode o share-remover-do-perfis.sql' as proximo_passo;
