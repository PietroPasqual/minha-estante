-- ============================================================
--  Molduras cedidas: a cortesia que só o painel concede
--
--  Pode rodar antes ou depois do app novo: sem a tabela o app segue
--  como era (a busca das cedidas falha e vira lista vazia), e com a
--  tabela e o app antigo nada muda (ninguém a lê).
--
--  ---------- o que faltava ----------
--  A moldura se GANHA: o app recalcula, a cada desenho, se a conquista
--  ou a sequência de leitura da pessoa ainda a justificam (ver
--  `app-react/src/lib/molduras.js` e a seção 3 do `perfil-fase-2.sql`).
--  Não existia jeito de dar uma moldura a alguém — nem à conta de
--  testes do dono, que precisa ver todas no avatar para conferir a
--  aparência. Inventar obras e leituras para disparar as conquistas
--  sujaria as estatísticas da conta e o "Em alta".
--
--  ---------- por que uma tabela própria, e não uma coluna em `perfis` ----------
--  O dono do perfil ESCREVE na própria linha de `perfis` (é assim que
--  ele escolhe cor, título, moldura). Uma coluna "molduras liberadas"
--  ali seria uma cortesia que cada um se dá. Aqui não há política de
--  escrita nem grant de escrita para `anon` ou `authenticated`: quem
--  concede é o editor do painel (ou a `service_role`), e o cliente só
--  LÊ as próprias linhas.
--
--  ---------- o que ela NÃO muda ----------
--  A escolha continua em `perfis.moldura`, com o mesmo CHECK. Quem
--  visita continua vendo o valor guardado, como sempre viu. Esta tabela
--  só responde a pergunta que o app do DONO faz antes de desenhar:
--  "posso usar esta?".
--
--  ---------- para ceder (no SQL Editor do painel) ----------
--  Todas, para uma conta:
--
--    insert into public.molduras_cedidas (user_id, moldura)
--    select u.id, m.id
--      from auth.users u
--     cross join unnest(array['anel','anel-duplo','pontilhada','tracejada',
--       'serrilha','brilho','cantos','chama','orelhas','sombra',
--       'soneca','arvore','vampiro','inverno']) as m(id)
--     where lower(u.email) = lower('conta@exemplo.com')
--    on conflict do nothing;
--
--  Para tirar: `delete from public.molduras_cedidas where user_id = ...`.
--  Apagar a conta apaga as cedidas junto (`on delete cascade`).
-- ============================================================


-- ------------------------------------------------------------
-- 1) A tabela
-- ------------------------------------------------------------
-- A lista fechada é a mesma do `perfis.moldura`: a `moldura_valida`
-- nasce no `perfil-fase-2.sql`, e por isso este arquivo vem depois dele.
create table if not exists public.molduras_cedidas (
  user_id   uuid        not null references auth.users(id) on delete cascade,
  moldura   text        not null,
  cedida_em timestamptz not null default now(),
  primary key (user_id, moldura)
);

alter table public.molduras_cedidas drop constraint if exists molduras_cedidas_moldura_valida;
alter table public.molduras_cedidas
  add constraint molduras_cedidas_moldura_valida
  check (public.moldura_valida(moldura));


-- ------------------------------------------------------------
-- 2) Cada um lê as suas; ninguém escreve pela API
-- ------------------------------------------------------------
alter table public.molduras_cedidas enable row level security;

-- `(select auth.uid())` já na forma que o `rls-uma-vez-por-consulta.sql`
-- deixaria: avaliada uma vez por consulta, e não por linha.
drop policy if exists "molduras cedidas: só as suas" on public.molduras_cedidas;
create policy "molduras cedidas: só as suas" on public.molduras_cedidas
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Sem política de INSERT, UPDATE ou DELETE — e, além disso, sem o
-- privilégio: o `revoke` tira o que o privilégio padrão do Supabase
-- concede a toda tabela nova do `public`. As duas travas, e não uma:
-- uma política permissiva criada por engano no futuro ainda esbarraria
-- no grant.
revoke all on public.molduras_cedidas from public, anon, authenticated;
grant select on public.molduras_cedidas to authenticated;


-- ------------------------------------------------------------
-- 3) Relatório
-- ------------------------------------------------------------
-- Um `select` só: o editor do painel mostra o resultado do último
-- comando.
select
  to_regclass('public.molduras_cedidas') is not null                          as tabela,
  (select relrowsecurity from pg_class
    where oid = 'public.molduras_cedidas'::regclass)                           as rls,
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'molduras_cedidas')           as politicas,
  has_table_privilege('anon', 'public.molduras_cedidas', 'SELECT')            as anon_le,
  has_table_privilege('authenticated', 'public.molduras_cedidas', 'INSERT')
    or has_table_privilege('authenticated', 'public.molduras_cedidas', 'UPDATE')
    or has_table_privilege('authenticated', 'public.molduras_cedidas', 'DELETE') as logado_escreve,
  has_table_privilege('authenticated', 'public.molduras_cedidas', 'SELECT')   as logado_le,
  (select count(*) from public.molduras_cedidas)                              as cedidas;
-- Esperado: tabela true, rls true, politicas 1, anon_le false,
-- logado_escreve false, logado_le true.
