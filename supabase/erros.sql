-- ============================================================
--  Tabela de erros de produção
--
--  Cole no editor SQL do Supabase e rode. Sem ela, o app continua
--  funcionando igual — o relator falha em silêncio de propósito, porque
--  um rastreador que derruba o app que observa é pior que nenhum.
--
--  Por que uma tabela e não o Sentry: medido no build deste app, o SDK
--  custa +154 kB gzip, 69% de crescimento sobre 222 kB, num app que abre
--  no celular. O que ele dá a mais é painel, agrupamento e alerta.
--
--  O que É gravado: mensagem, pilha, endereço da página e navegador.
--  O que NÃO é: nada que identifique pessoa ou dê acesso. A limpeza
--  acontece ANTES do insert, em app-react/src/lib/scrub.js, com teste em
--  cima de cada caso — inclusive o `?share=`, que é credencial e não
--  identificador: quem tem aquele link abre a estante sem login.
-- ============================================================

create table if not exists public.erros (
  id         uuid        not null default gen_random_uuid(),
  mensagem   text        not null,
  pilha      text,
  url        text,
  agente     text,
  contexto   text,
  created_at timestamptz not null default now()
);

alter table public.erros
  drop constraint if exists erros_pkey;
alter table public.erros
  add constraint erros_pkey primary key (id);

-- Limites de tamanho no BANCO, não só no cliente. O cliente já corta,
-- mas quem escreve aqui é o navegador de qualquer visitante — e sem
-- limite do lado de cá a tabela vira depósito de texto arbitrário.
alter table public.erros drop constraint if exists erros_tamanho_check;
alter table public.erros add constraint erros_tamanho_check check (
  char_length(mensagem) <= 2000
  and char_length(coalesce(pilha, '')) <= 8000
  and char_length(coalesce(url, '')) <= 500
  and char_length(coalesce(agente, '')) <= 300
  and char_length(coalesce(contexto, '')) <= 200
);

create index if not exists erros_data_idx on public.erros (created_at desc);

alter table public.erros enable row level security;

-- Escrita aberta, e isso é deliberado: erro na estante pública acontece
-- com quem NÃO tem login, e é justamente o caso que ninguém reporta.
-- Sem user_id na tabela, um insert não diz quem é ninguém.
drop policy if exists "qualquer um registra erro" on public.erros;
create policy "qualquer um registra erro" on public.erros
  for insert with check (true);

-- LEITURA NENHUMA pela API — nem para você. Sem política de SELECT, a
-- RLS bloqueia todo mundo, e a tabela só se lê pelo editor SQL do
-- painel, que roda como dono. Isso impede que um erro de um amigo,
-- com o endereço da tela em que ele estava, seja lido por outro.

-- Consultar (no editor do painel):
--   select created_at, mensagem, contexto, url
--   from erros order by created_at desc limit 50;
--
-- Agrupar por erro repetido:
--   select mensagem, count(*), max(created_at) as ultima
--   from erros group by mensagem order by 2 desc;
--
-- Faxina do que já foi resolvido:
--   delete from erros where created_at < now() - interval '90 days';
