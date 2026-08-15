-- ============================================================
--  A meta semanal sai do aparelho e vai para o banco
--
--  RODE ANTES do deploy. Sem a tabela o app continua funcionando —
--  a meta só não acompanha entre aparelhos, que é como era antes.
--
--  ---------- o que estava acontecendo ----------
--  A meta morava no `localStorage`, e o comentário do lib/meta.js dizia
--  "não precisa de tabela no banco". Precisava, e o dono sentiu de três
--  jeitos:
--
--    troca de aparelho     por definição: `localStorage` é do navegador
--    site reiniciado       quando o depósito não está disponível (aba
--                          privada, permissão de cookies restrita), o
--                          app cai num guarda-memória que morre ao
--                          recarregar — ver lib/armazenamento.js
--    atualização do app    o `meta:` está na lista de chaves apagadas no
--                          logout (lib/cache.js), e qualquer perda de
--                          sessão zerava a meta junto
--
--  ---------- por que uma tabela própria, e não uma coluna em `perfis` ----------
--  A linha de `perfis` só nasce quando a pessoa salva alguma coisa nas
--  Configurações, e muita conta nunca abriu aquela tela. A meta é do
--  dia a dia: ela tem de poder ser gravada por quem nunca mexeu no
--  perfil.
--
--  ---------- e a semana vira 1h de segunda ----------
--  Não é meia-noite: quem lê até tarde na madrugada de domingo para
--  segunda estava vendo a meta zerar no meio da leitura. A hora de
--  virada mora no app (lib/meta.js) — aqui a `semana` é só a data que
--  ele mandar, e o banco não recalcula nada. Um lugar só decide.
-- ============================================================


-- ------------------------------------------------------------
-- 1) A tabela
-- ------------------------------------------------------------
-- Uma linha por pessoa: a meta é um estado, não um histórico. Quem
-- quiser histórico de semanas fechadas tem a `leituras`, que já guarda
-- cada capítulo com data.
create table if not exists public.metas (
  user_id    uuid        not null default auth.uid(),
  alvo       integer     not null default 30,
  -- a segunda-feira da semana corrente, no fuso de quem está lendo
  semana     date        not null,
  lidos      integer     not null default 0,
  updated_at timestamptz not null default now()
);

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'metas_pkey') then
    alter table public.metas add constraint metas_pkey primary key (user_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'metas_user_id_fkey') then
    alter table public.metas add constraint metas_user_id_fkey
      foreign key (user_id) references auth.users(id) on delete cascade;
  end if;
  -- Um alvo de zero dividiria por zero na barra, e um negativo desenharia
  -- a barra para trás. O app já recusa, mas o app não é a regra.
  if not exists (select 1 from pg_constraint where conname = 'metas_alvo_check') then
    alter table public.metas add constraint metas_alvo_check check (alvo >= 1 and alvo <= 9999);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'metas_lidos_check') then
    alter table public.metas add constraint metas_lidos_check check (lidos >= 0);
  end if;
end $$;


-- ------------------------------------------------------------
-- 2) Só o dono, em tudo
-- ------------------------------------------------------------
alter table public.metas enable row level security;

drop policy if exists "so o dono ve sua meta" on public.metas;
create policy "so o dono ve sua meta" on public.metas
  for select using (auth.uid() = user_id);

drop policy if exists "so o dono cria sua meta" on public.metas;
create policy "so o dono cria sua meta" on public.metas
  for insert with check (auth.uid() = user_id);

-- `with check` além do `using`: sem ele um UPDATE poderia mover a linha
-- para outro `user_id` — sair da posse de quem edita e entrar na de
-- outra pessoa. Mesmo par da `perfis_share`.
drop policy if exists "so o dono muda sua meta" on public.metas;
create policy "so o dono muda sua meta" on public.metas
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Sem DELETE: apagar a linha não é um gesto do app. Zerar é trocar o
-- alvo, e a virada de semana zera o `lidos` sozinha.

-- RLS filtra LINHAS; `grant` decide se o papel toca na tabela. O
-- Supabase costuma conceder por privilégio padrão, mas "costuma" não é
-- garantia — e o sintoma de faltar é a meta parar de gravar em silêncio.
grant select, insert, update on public.metas to authenticated;


-- ------------------------------------------------------------
-- 3) Relatório
-- ------------------------------------------------------------
-- Um `select` só: o editor do painel mostra o resultado do último
-- comando, e isso já enganou uma leitura neste projeto.
select
  case when to_regclass('public.metas') is not null
       then '✅ tabela criada' else '❌ não criou' end                  as tabela,
  case when (select relrowsecurity from pg_class where oid = 'public.metas'::regclass)
       then '✅ RLS ligada' else '❌ RLS DESLIGADA — qualquer um lê' end as rls,
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'metas')               as politicas,
  (select count(*) from public.metas)                                  as metas_gravadas,
  'agora publique o app novo — ele grava aqui a cada capítulo'         as proximo_passo;
