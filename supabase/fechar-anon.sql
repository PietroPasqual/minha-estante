-- ============================================================
--  Fecha o EXECUTE do `anon` nas funções que só o app logado usa
--
--  POR QUE ISTO EXISTE, e é correção de um erro meu:
--
--  O `busca-cache.sql` e o `midias.sql` escreveram
--
--      revoke execute on function ... from public;
--      grant  execute on function ... to authenticated;
--
--  acreditando que isso barrava o visitante não logado. NÃO BARRA. O
--  Supabase configura `alter default privileges ... grant execute on
--  functions to anon, authenticated, service_role` no schema public, e
--  esse direito é concedido DIRETAMENTE ao papel `anon` — não através do
--  PUBLIC. Tirar do PUBLIC deixa o do `anon` intacto.
--
--  Medido num PostgreSQL 16 local: com o privilégio padrão configurado
--  como o Supabase faz, `revoke ... from public` e o papel continuou
--  executando a função; só `revoke ... from anon` negou.
--
--  O relatório do linter do Supabase apontou isso em nove funções.
--
--  ---------- o que continua aberto ao visitante, de propósito ----------
--  Três funções PRECISAM do anon, porque é assim que link público
--  funciona para quem não tem conta:
--
--      estante_publica(uuid)        a estante por link
--      colecao_publica(uuid)        a lista por link
--      registrar_visita_share(uuid) o contador de visita daquele link
--
--  Se um dia alguma delas parar de responder para visitante, o recurso
--  de compartilhar por link morre — e o sintoma aparece longe daqui.
--
--  ---------- como rodar ----------
--  Cole no SQL Editor do painel do Supabase e execute. Pode rodar mais de
--  uma vez: `revoke` de algo que já foi revogado não é erro. No fim sai
--  um relatório dizendo quem ficou com quê.
-- ============================================================


-- ------------------------------------------------------------
-- 1) As funções que só quem tem login deve poder chamar
-- ------------------------------------------------------------
-- Buscadas pelo NOME, não pela assinatura completa. São onze funções com
-- listas de parâmetros longas (o `vincular_midia` tem onze), e digitar
-- cada assinatura à mão é onde se erra — um tipo trocado e o revoke não
-- acha a função, não reclama, e você fica achando que fechou.
do $$
declare
  f record;
  nomes text[] := array[
    -- escrevem no catálogo compartilhado
    'registrar_total', 'marcar_busca', 'registrar_busca', 'vincular_midia',
    -- leem o catálogo: só quem busca precisa, e buscar exige login
    'busca_em_cache',
    -- social: chamadas de dentro do app, com sessão
    'buscar_por_nick', 'registrar_visita',
    -- ---------- o `nick_disponivel` SAIU desta lista ----------
    -- Ele estava aqui, e foi tirado quando o cadastro passou a deixar a
    -- pessoa escolher o @nick na hora de criar a conta: nessa tela
    -- ninguém tem sessão, e sem o visitante poder perguntar não há como
    -- avisar "esse já está em uso" antes de a conta existir.
    --
    -- A decisão é do dono, com o custo escrito: qualquer um passa a
    -- poder descobrir se um @nick existe — o mesmo que todo cadastro da
    -- internet expõe. A função devolve um booleano e nada mais.
    --
    -- Ver supabase/nick-no-cadastro.sql, que reabre e conserta junto um
    -- defeito que só aparecia sem sessão. Recolocar o nome aqui quebra
    -- o aviso do cadastro.
    -- auxiliar das políticas de grupo; ninguém chama pela API
    'eh_membro'
  ];
begin
  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname = any (nomes)
  loop
    execute format('revoke execute on function %s from anon', f.assinatura);
    execute format('revoke execute on function %s from public', f.assinatura);
    execute format('grant  execute on function %s to authenticated', f.assinatura);
    raise notice 'fechada para anon: %', f.assinatura;
  end loop;
end $$;


-- ------------------------------------------------------------
-- 2) O `search_path` da função de gatilho
-- ------------------------------------------------------------
-- O linter aponta `carimbar_updated_at` com search_path mutável. Numa
-- função de gatilho isso importa: ela roda com os privilégios de quem
-- disparou, e um schema plantado na frente do `public` pode fazer uma
-- chamada não qualificada resolver para outra função.
--
-- `set search_path = ''` obriga tudo dentro dela a ser qualificado, que
-- é a recomendação da própria documentação. Se a função usar algo sem
-- schema, ela vai falhar AQUI, na hora de rodar este arquivo — e não
-- depois, em produção.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = 'carimbar_updated_at'
  loop
    execute format('alter function %s set search_path = ''''', f.assinatura);
    raise notice 'search_path fixado: %', f.assinatura;
  end loop;
end $$;


-- ------------------------------------------------------------
-- 3) Relatório: quem o `anon` ainda pode chamar
-- ------------------------------------------------------------
-- Não muda nada; só mostra. As três de link público TÊM de aparecer
-- aqui — se sumirem, o compartilhamento quebrou.
select
  p.proname                                             as funcao,
  has_function_privilege('anon', p.oid, 'EXECUTE')      as anon_pode,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as logado_pode,
  case
    when p.proname in ('estante_publica', 'colecao_publica', 'registrar_visita_share')
      then 'aberta de propósito (link público)'
    when has_function_privilege('anon', p.oid, 'EXECUTE')
      then 'ATENÇÃO: ainda aberta ao visitante'
    else 'fechada, como deve ser'
  end                                                   as situacao
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prosecdef                       -- só as security definer
order by anon_pode desc, p.proname;
