-- ============================================================
--  A prévia do link da estante pública
--
--  RODE ANTES do deploy. Sem esta função a prévia continua sendo a
--  genérica de hoje — nada quebra, só não melhora.
--
--  ---------- o que estava acontecendo ----------
--  Quando alguém cola o link da própria estante no WhatsApp, no Discord
--  ou no Telegram, o cartão que aparece é sempre o mesmo: "Estanty 📚" e
--  a descrição do site. Igual para todas as contas. Esse link é o único
--  jeito natural de o app se espalhar — é a pessoa divulgando por conta
--  própria, para quem já se interessa pelo assunto — e ele estava
--  parecendo propaganda em vez de convite.
--
--  ---------- por que uma função NOVA, e não a `estante_publica` ----------
--  A `estante_publica` devolve TODA obra com título, capa, nota e tags.
--  Para montar "39 obras · 12 lendo agora" isso é duas coisas ruins de
--  uma vez: carrega a lista inteira para contar duas linhas, e faz os
--  títulos do que a pessoa lê viajarem até a borda da Cloudflare — onde
--  o código não vai usá-los.
--
--  "Não usar" não é a mesma coisa que "não receber". Aqui os títulos NÃO
--  SAEM do banco: a função devolve três valores e nada mais. É a
--  diferença entre confiar no código da prévia e não precisar confiar.
--
--  ---------- o que a prévia passa a revelar ----------
--  O nome de quem é a estante e duas contagens. Menos do que o próprio
--  link já entrega a qualquer pessoa que o abra — a `estante_publica` já
--  devolve o nome e todas as obras, sem pedir conta. A diferença é que
--  agora isso aparece no cartão da mensagem, sem precisar clicar: quem
--  está no grupo vê o nome mesmo sem abrir.
--
--  Os títulos das obras ficam de fora de propósito. É o dado que alguém
--  pode não querer anunciado num grupo, e ele quase não muda o clique.
-- ============================================================


-- ------------------------------------------------------------
-- 1) A função
-- ------------------------------------------------------------
-- `security definer` porque quem abre o link não tem sessão: é o mesmo
-- motivo da `estante_publica`. E `set search_path` porque sem ele uma
-- tabela plantada num schema à frente do `public` mudaria o que a
-- função lê, com os poderes do dono dela.
create or replace function public.resumo_publico(share uuid)
returns table (dono text, obras bigint, lendo bigint)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select
    coalesce(u.raw_user_meta_data ->> 'display_name', 'Leitor') as dono,
    count(o.id)                                                 as obras,
    count(*) filter (where o.status = 'lendo')                  as lendo
  -- ---------- a fonte é a `perfis_share`, e NÃO a `perfis` ----------
  -- O token do link morava em `perfis.share_id`, e saiu de lá: a política
  -- "perfil publico e publico" entregava a linha inteira do perfil para
  -- qualquer pessoa logada, token incluso. O `share-em-tabela-propria.sql`
  -- mudou as duas colunas para uma tabela própria e o
  -- `share-remover-do-perfis.sql` as apagou do perfil.
  --
  -- A primeira versão deste arquivo lia `perfis` e morria com
  -- "column p.share_id does not exist" — escrita olhando a versão ANTIGA
  -- da `estante_publica` (a do correcoes-seguranca.sql) em vez da que
  -- está de pé. Se um dia isto mudar de novo, quem manda é a
  -- `estante_publica` atual: as duas têm de ler a mesma coisa.
  from public.perfis_share s
  join auth.users u on u.id = s.user_id
  -- `left join`: estante vazia devolve 0 em vez de linha nenhuma. Quem
  -- decide o que fazer com o zero é a prévia, não o banco.
  left join public.obras o on o.user_id = s.user_id
  where s.share_id = share
    -- A MESMA condição da `estante_publica`. É ela que faz desligar o
    -- compartilhamento desligar a prévia junto: sem esta linha, o cartão
    -- continuaria anunciando o nome de quem já fechou a estante.
    and s.share_enabled = true
  group by u.raw_user_meta_data ->> 'display_name'
$function$;

-- Quem abre o link não tem conta. Sem isto o `anon` não pode chamar, e a
-- prévia silenciosamente volta a ser a genérica.
grant execute on function public.resumo_publico(uuid) to anon, authenticated;


-- ------------------------------------------------------------
-- 2) Relatório
-- ------------------------------------------------------------
-- Um `select` só: o editor do painel mostra o resultado do último
-- comando, e isso já enganou uma leitura neste projeto.
select
  case when exists (
         select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname = 'resumo_publico'
       ) then '✅ função criada' else '❌ não criou' end                 as funcao,
  case when has_function_privilege('anon', 'public.resumo_publico(uuid)', 'execute')
       then '✅ o visitante pode chamar'
       else '❌ anon sem permissão — a prévia não vai mudar' end        as permissao,
  case when (select prosecdef from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'resumo_publico')
       then '✅ security definer' else '❌ sem definer — não vai ler nada' end as modo,
  (select count(*) from public.perfis_share where share_enabled = true) as estantes_com_link,
  'agora publique o app novo — a prévia sai da Function da Cloudflare'  as proximo_passo;
