-- ============================================================
--  "Não lidas" deixa de contar mensagem de quem você bloqueou
--
--  PARA REVISAR E RODAR no editor SQL do painel, DEPOIS do
--  `bloqueio.sql` (usa a `ha_bloqueio`). Idempotente. Não muda dado
--  nenhum, e não muda a assinatura da função: o app publicado lê o mesmo
--  formato.
--
--  ---------- o que estava errado ----------
--  O `bloqueio.sql` costurou o bloqueio em 14 políticas e 4 funções, e a
--  `nao_lidas()` (do `nao-lidas.sql`) ficou de fora. Ela é `security
--  definer` — conta por conta própria, sem passar pela RLS — e por isso
--  contava o que a RLS esconde:
--
--    - no GRUPO, a política "membros leem o chat do grupo" esconde a
--      mensagem de quem você bloqueou, e a contagem a incluía. O selo
--      dizia "3 não lidas", e a conversa aberta mostrava duas;
--    - na conversa de AMIGO, o `bloquear()` apaga a amizade, a conversa
--      some da lista — e a mensagem antiga, não lida, continuava
--      acendendo o selo da aba Social, apontando para uma conversa que
--      a pessoa não consegue abrir.
--
--  Não é vazamento de conteúdo (a função devolve número), mas é a
--  pessoa bloqueada continuando a aparecer — que é exatamente o que o
--  bloqueio existe para impedir. Mesma forma de conferir das outras:
--  `ha_bloqueio(eu, autor)`, que já olha os dois sentidos.
-- ============================================================

create or replace function public.nao_lidas()
returns table (tipo text, alvo_id uuid, quantas bigint, ultima timestamptz)
language sql
stable
security definer
set search_path = ''
as $function$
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
     and not public.ha_bloqueio(eu.id, m.de)
     and (c.lido_em is null or m.created_at > c.lido_em)
   group by m.de

  union all

  -- grupos de que eu participo, sem contar o que eu mesmo escrevi nem o
  -- que a RLS me esconde (mensagem de quem eu bloqueei, ou me bloqueou)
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
     and not public.ha_bloqueio(eu.id, g.de)
     and (c.lido_em is null or g.created_at > c.lido_em)
   group by g.grupo_id
$function$;

-- `create or replace` mantém os grants, mas o padrão da revisão é dizer
-- quem chama em vez de supor: só quem tem conta.
revoke all on function public.nao_lidas() from public;
revoke all on function public.nao_lidas() from anon;
revoke all on function public.nao_lidas() from authenticated;
grant execute on function public.nao_lidas() to authenticated;

-- Esperado: costurada true, anon_executa false, logado_executa true.
select
  pg_get_functiondef('public.nao_lidas()'::regprocedure) like '%ha_bloqueio%' as costurada,
  has_function_privilege('anon', 'public.nao_lidas()', 'EXECUTE')          as anon_executa,
  has_function_privilege('authenticated', 'public.nao_lidas()', 'EXECUTE') as logado_executa;

-- ---------- para desfazer ----------
-- A versão anterior é a do `nao-lidas.sql` (seção "Quantas não lidas,
-- por conversa"): rode aquela `create or replace` de novo.
