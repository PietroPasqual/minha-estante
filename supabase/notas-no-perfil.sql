-- ============================================================
--  A anotação escolhida aparece no perfil — uma obra de cada vez
--
--  RODE no SQL Editor do painel. É ADITIVO e idempotente: pode rodar
--  mais de uma vez, não apaga nada e não muda nenhuma linha que já
--  existe. No fim sai um relatório.
--
--  ---------- o que este arquivo NÃO faz ----------
--  Ele não abre a `obras_notas`. A tabela continua com as quatro
--  políticas de dono que o `notas-em-tabela-propria.sql` criou, e
--  continua sem política nenhuma para amigo ou colega de grupo. Quem
--  montar a requisição na mão contra a tabela recebe o mesmo nada de
--  antes. É de propósito, e é a lição daquele arquivo: RLS é por LINHA,
--  então a única defesa que não depende de o app se comportar é a linha
--  não estar ao alcance.
--
--  O que sai daqui é uma COLUNA a mais na `estante_do_perfil`, que é
--  `security definer` e já existe para isto: responder "estas colunas
--  destas obras" sem dar acesso à tabela. A função é quem lê a
--  anotação, e só devolve a que foi marcada.
--
--  O link público `?share=` (`estante_publica`) NÃO é tocado. São duas
--  portas com interruptores separados — o cabeçalho do
--  `estante-visivel.sql` explica por que fundi-las é perigoso —, e esta
--  mudança é só da porta de dentro do app, onde quem olha está logado e
--  passa pelo `pode_ver_estante`.
--
--  ---------- por que uma marca POR OBRA, e não uma chave da conta ----------
--  Toda anotação que já está no banco foi escrita sob a promessa de que
--  ninguém mais leria — o cabeçalho do `notas-em-tabela-propria.sql` diz
--  o que costuma haver ali ("parei aqui porque enjoei", e coisa bem mais
--  pessoal). Uma chave única da conta transformaria um toque em
--  publicação retroativa de tudo que a pessoa escreveu desde sempre, e
--  um toque por engano não teria desfazer que valesse: o que foi lido,
--  foi lido.
--
--  Com a marca por obra, publicar é sempre um ato sobre UM texto que a
--  pessoa está olhando na hora.
--
--  ---------- a migração ----------
--  `default false` e NENHUM `update` em linha existente. Ninguém acorda
--  com anotação publicada. É a mesma regra que o `estante-visivel.sql`
--  seguiu para a estante, e pelo mesmo motivo — é a única migração
--  aceitável para um campo de privacidade.
-- ============================================================


-- ------------------------------------------------------------
-- 1) A marca
-- ------------------------------------------------------------
-- `not null default false`: linha que já existe recebe `false` sem
-- `update`, e linha nova nasce fechada. Um `boolean` nulo aqui seria
-- pior do que inútil — `where n.publica` descartaria o nulo, mas
-- qualquer leitura futura teria de lembrar do terceiro estado.
alter table public.obras_notas
  add column if not exists publica boolean not null default false;

comment on column public.obras_notas.publica is
  'A pessoa marcou ESTA anotação para aparecer no perfil dela. Só a '
  'estante_do_perfil lê isto; a RLS da tabela continua sendo só do dono.';


-- ------------------------------------------------------------
-- 2) A função devolve a anotação marcada
-- ------------------------------------------------------------
-- As mesmas treze colunas de antes, mais `nota`. A lista branca continua
-- sendo o ponto: `resenha`, `link` e `serie` seguem fora, e a anotação
-- só entra na forma abaixo — filtrada, nunca crua.
--
-- ---------- o `and n.publica` mora no JOIN, não num `case` ----------
-- Num `case` ele seria uma decisão sobre um valor JÁ LIDO: a anotação
-- inteira viria do disco para a função e dependeria de a expressão estar
-- certa para não sair. No join, a linha não marcada simplesmente não
-- casa, e `nota` vem nula porque não há o que ler. A diferença aparece
-- no dia em que alguém mexer na projeção sem olhar o filtro.
--
-- ---------- o dono vê o que os outros veem ----------
-- Sem exceção para `auth.uid() = dono`, e isso é decisão: esta função
-- responde "o que o perfil mostra". Quem abre o próprio perfil está
-- conferindo como ele aparece, e uma prévia que mostra a mais mente
-- justamente sobre a pergunta que a pessoa foi lá fazer. A anotação
-- própria continua inteira na estante e no formulário da obra, que é
-- por onde ela se lê e se edita.
--
-- `security definer` + `search_path = ''` obrigam o nome completo em
-- tudo — inclusive na tabela nova.
drop function if exists public.estante_do_perfil(uuid);

create function public.estante_do_perfil(dono uuid)
returns table (
  id uuid, user_id uuid, name text, chapter numeric, last_chapter numeric,
  status text, tipo text, cover_url text, favorite boolean, rating numeric,
  tags text[], updated_at timestamptz, midia_id uuid, nota text
)
language sql stable security definer set search_path = ''
as $$
  select
    o.id, o.user_id, o.name, o.chapter, o.last_chapter,
    o.status, o.tipo, o.cover_url, o.favorite, o.rating,
    o.tags, o.updated_at, o.midia_id,
    n.texto as nota
  from public.obras o
  left join public.obras_notas n
    on n.obra_id = o.id
   and n.user_id = o.user_id
   and n.publica
 where o.user_id = dono
   and public.pode_ver_estante(dono)
 order by o.updated_at desc
$$;


-- ------------------------------------------------------------
-- 3) Quem pode chamar
-- ------------------------------------------------------------
-- O `drop function` acima levou os grants junto, então eles voltam aqui
-- — e fechados para o `anon` pelo mesmo motivo de sempre: o
-- `revoke ... from public` NÃO tira o direito do `anon`, que o Supabase
-- concede direto ao papel (ver `fechar-anon.sql`). Sem este bloco, a
-- função voltaria com o padrão do Postgres e a anotação marcada ficaria
-- ao alcance de quem não tem conta — que é exatamente a porta que este
-- arquivo não quer abrir.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname = 'estante_do_perfil'
  loop
    execute format('revoke execute on function %s from anon',   f.assinatura);
    execute format('revoke execute on function %s from public', f.assinatura);
    execute format('grant  execute on function %s to authenticated', f.assinatura);
    raise notice 'fechada para anon: %', f.assinatura;
  end loop;
end $$;


-- ------------------------------------------------------------
-- 4) Relatório
-- ------------------------------------------------------------
-- Não muda nada; só mostra. A linha 4 é a que importa depois de rodar
-- num banco com gente: tem de ser zero, porque nenhum `update` foi
-- feito. Se não for, alguém publicou anotação por engano — e o item 5 do
-- PENDENTE.md diz como devolver tudo ao fechado.
select item, situacao from (

  select 1 as n,
    'coluna obras_notas.publica existe' as item,
    case when exists (
      select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'obras_notas'
         and column_name = 'publica'
    ) then 'ok' else 'FALHOU' end as situacao

  union all select 2,
    'padrao da coluna e false',
    coalesce((
      select column_default from information_schema.columns
       where table_schema = 'public' and table_name = 'obras_notas'
         and column_name = 'publica'
    ), 'SEM PADRAO')

  union all select 3,
    'estante_do_perfil devolve nota',
    case when exists (
      select 1 from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
       where ns.nspname = 'public' and p.proname = 'estante_do_perfil'
         and pg_get_function_result(p.oid) like '%nota text%'
    ) then 'ok' else 'FALHOU' end

  union all select 4,
    'anotacoes publicadas neste banco',
    (select count(*)::text from public.obras_notas where publica)

  union all select 5,
    'obras_notas continua so do dono',
    -- ---------- por que não um `like` direto no `qual` ----------
    -- O `rls-uma-vez-por-consulta.sql` (se já rodou neste banco) reescreve
    -- `auth.uid() = user_id` para `( SELECT auth.uid() AS uid) = user_id`
    -- — mesma regra, outro texto. Um `like '%auth.uid() = user_id%'`
    -- direto não bate mais, porque "AS uid)" entra no meio da substring.
    -- Foi um falso positivo real, achado rodando este arquivo contra um
    -- banco que já tinha passado por aquela otimização: o relatório
    -- acusou "POLITICA ESTRANHA" numa política que continuava correta.
    --
    -- O `regexp_replace` desfaz só esse embrulho específico antes de
    -- comparar, então aceita as duas formas — a normal e a otimizada — e
    -- continua reprovando qualquer outra coisa (testado com uma política
    -- `using (true)` de propósito, que ele pega).
    case when not exists (
      select 1 from pg_policies
       where schemaname = 'public' and tablename = 'obras_notas'
         and regexp_replace(
               coalesce(qual, '') || ' ' || coalesce(with_check, ''),
               '\(\s*SELECT\s+auth\.uid\(\)\s+AS\s+uid\s*\)', 'auth.uid()', 'gi'
             ) not like '%auth.uid() = user_id%'
    ) then 'ok' else 'POLITICA ESTRANHA'  end

  union all select 6,
    'estante_publica NAO devolve nota',
    case when not exists (
      select 1 from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
       where ns.nspname = 'public' and p.proname = 'estante_publica'
         and pg_get_function_result(p.oid) like '%nota%'
    ) then 'ok' else 'LINK PUBLICO ABERTO' end

  union all select 7,
    'estante_do_perfil fechada para anon',
    case when not exists (
      select 1
        from pg_proc p
        join pg_namespace ns on ns.oid = p.pronamespace
       where ns.nspname = 'public' and p.proname = 'estante_do_perfil'
         and has_function_privilege('anon', p.oid, 'execute')
    ) then 'ok' else 'ABERTA PARA ANON' end

) r order by n;
