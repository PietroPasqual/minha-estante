-- ============================================================
--  Mensagem não lida que sobrevive a fechar o app
--  Rode este SQL uma vez no editor SQL do Supabase.
--
--  ---------- o que estava quebrado ----------
--  O aviso de não lida vivia SÓ na memória do navegador: uma lista no
--  store, preenchida por um evento do Realtime que chega ao vivo. Não
--  havia tabela nenhuma guardando o que foi lido.
--
--  Os cinco casos, todos falhando:
--
--    * app FECHADO — a mensagem chega, ninguém está ouvindo, e reabrir
--      começa com a lista vazia: o aviso nunca existiu;
--    * OUTRO APARELHO — ler no celular não apaga o pontinho do PC, e
--      vice-versa: são duas memórias que não se falam;
--    * GRUPO — o `useMensagens` assina só `mensagens`. Chat de grupo não
--      tinha aviso nenhum, nunca;
--    * RECONEXÃO do Realtime — o que chegou enquanto o canal estava
--      caído não volta;
--    * TROCA DE CONTA — o `setUser` zera a lista, e nada a recarrega.
--
--  ---------- o desenho ----------
--  Uma linha por conversa, guardando QUANDO foi lida. A contagem é
--  DERIVADA disso na hora de perguntar — não há contador para manter em
--  dia, e por isso não há contador para dessincronizar.
--
--  É aditivo: tabela nova e funções novas. O app antigo continua
--  funcionando sem saber que elas existem.
-- ============================================================

create table if not exists public.conversas_lidas (
  user_id  uuid        not null default auth.uid(),
  -- 'amigo' guarda o id da outra pessoa; 'grupo', o id do grupo.
  tipo     text        not null,
  alvo_id  uuid        not null,
  lido_em  timestamptz not null default now(),
  primary key (user_id, tipo, alvo_id)
);

-- O `drop if exists` antes do `add` não é enfeite: `create table if not
-- exists` faz este arquivo PARECER que pode rodar de novo, mas
-- `add constraint` estoura com "already exists" na segunda vez. Rodar de
-- novo é o normal — basta um passo falhar no meio e a pessoa colar tudo
-- outra vez. Medido: sem esta linha, a segunda execução para aqui.
alter table public.conversas_lidas
  drop constraint if exists conversas_lidas_tipo_check;
alter table public.conversas_lidas
  add constraint conversas_lidas_tipo_check check (tipo in ('amigo', 'grupo'));

alter table public.conversas_lidas
  drop constraint if exists conversas_lidas_user_fkey;
alter table public.conversas_lidas
  add constraint conversas_lidas_user_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;

alter table public.conversas_lidas enable row level security;

-- Só o dono, nas quatro. É marcador de leitura: ninguém precisa saber
-- quando outra pessoa leu, e essa informação já é constrangedora em
-- todo app que a expõe.
drop policy if exists "so o dono ve suas leituras de conversa" on public.conversas_lidas;
create policy "so o dono ve suas leituras de conversa" on public.conversas_lidas
  for select using (auth.uid() = user_id);

drop policy if exists "so o dono marca sua leitura" on public.conversas_lidas;
create policy "so o dono marca sua leitura" on public.conversas_lidas
  for insert with check (auth.uid() = user_id);

drop policy if exists "so o dono atualiza sua leitura" on public.conversas_lidas;
create policy "so o dono atualiza sua leitura" on public.conversas_lidas
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "so o dono apaga sua leitura" on public.conversas_lidas;
create policy "so o dono apaga sua leitura" on public.conversas_lidas
  for delete using (auth.uid() = user_id);

-- RLS filtra LINHAS; `grant` decide se o papel toca na tabela.
grant select, insert, update, delete on public.conversas_lidas to authenticated;

-- ---------- os índices que a contagem usa ----------
-- Sem eles, contar não lidas vira varredura de `mensagens` inteira a
-- cada abertura do app.
create index if not exists mensagens_para_de_em_idx
  on public.mensagens (para, de, created_at desc);

create index if not exists grupo_mensagens_grupo_em_idx
  on public.grupo_mensagens (grupo_id, created_at desc);


-- ============================================================
--  Quantas não lidas, por conversa
--
--  `security definer` para contar mensagens de grupo sem depender de a
--  RLS de `grupo_mensagens` deixar o SELECT passar linha a linha — a
--  função devolve NÚMERO, nunca conteúdo, e filtra por `auth.uid()`
--  logo na primeira linha.
--
--  `set search_path = ''` porque `security definer` sem isso é a receita
--  clássica de sequestro por schema.
-- ============================================================
create or replace function public.nao_lidas()
returns table (tipo text, alvo_id uuid, quantas bigint, ultima timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  with eu as (select auth.uid() as id)
  -- conversas de amigo: quem me mandou mensagem depois do meu marcador
  select 'amigo'::text                              as tipo,
         m.de                                       as alvo_id,
         count(*)                                   as quantas,
         max(m.created_at)                          as ultima
    from public.mensagens m
    cross join eu
    left join public.conversas_lidas c
           on c.user_id = eu.id and c.tipo = 'amigo' and c.alvo_id = m.de
   where eu.id is not null
     and m.para = eu.id
     and m.de  <> eu.id
     and (c.lido_em is null or m.created_at > c.lido_em)
   group by m.de

  union all

  -- grupos de que eu participo, sem contar o que eu mesmo escrevi
  select 'grupo'::text,
         g.grupo_id,
         count(*),
         max(g.created_at)
    from public.grupo_mensagens g
    cross join eu
    join public.grupo_membros mb
      on mb.grupo_id = g.grupo_id and mb.user_id = eu.id
    left join public.conversas_lidas c
           on c.user_id = eu.id and c.tipo = 'grupo' and c.alvo_id = g.grupo_id
   where eu.id is not null
     and g.de <> eu.id
     and (c.lido_em is null or g.created_at > c.lido_em)
   group by g.grupo_id
$$;

grant execute on function public.nao_lidas() to authenticated;

-- ---------- o `grant` não é a história toda ----------
-- O Postgres dá EXECUTE a PUBLIC em toda função nova, e o Supabase ainda
-- concede a `anon` por cima. Um `grant ... to authenticated` acrescenta;
-- não tira o que já estava lá. Resultado: a função ficava chamável por
-- quem não fez login — foi o que o advisor de segurança do painel
-- apontou (`anon_security_definer_function_executable`).
--
-- Na prática ela já se defendia sozinha (sem sessão, `auth.uid()` é nulo
-- e a função devolve vazio ou levanta erro), mas uma função
-- `security definer` alcançável sem login é superfície que não precisa
-- existir. Aplicado em produção em 02/09/2026; fica aqui para a
-- instalação limpa nascer igual.
revoke execute on function public.nao_lidas() from public, anon;


-- ============================================================
--  Marcar uma conversa como lida
--
--  Função, e não `upsert` do cliente, por um motivo: o horário é o do
--  SERVIDOR. O relógio do celular pode estar adiantado, e um `lido_em`
--  no futuro esconderia mensagem que ainda vai chegar.
--
--  `greatest` para o marcador nunca ANDAR PARA TRÁS: dois aparelhos
--  sincronizando fora de ordem não podem fazer mensagem já lida voltar
--  a piscar.
-- ============================================================
create or replace function public.marcar_lida(p_tipo text, p_alvo uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_em  timestamptz;
begin
  if v_uid is null then
    raise exception 'sem sessão';
  end if;
  if p_tipo not in ('amigo', 'grupo') then
    raise exception 'tipo desconhecido';
  end if;

  insert into public.conversas_lidas (user_id, tipo, alvo_id, lido_em)
  values (v_uid, p_tipo, p_alvo, now())
  on conflict (user_id, tipo, alvo_id)
    do update set lido_em = greatest(public.conversas_lidas.lido_em, excluded.lido_em)
  returning lido_em into v_em;

  return v_em;
end;
$$;

grant execute on function public.marcar_lida(text, uuid) to authenticated;

revoke execute on function public.marcar_lida(text, uuid) from public, anon;


-- ============================================================
--  Conferência
-- ============================================================
select
  (select count(*) from pg_class
    where relname = 'conversas_lidas' and relnamespace = 'public'::regnamespace) as tabela,
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'conversas_lidas')               as politicas,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('nao_lidas', 'marcar_lida'))    as funcoes;
