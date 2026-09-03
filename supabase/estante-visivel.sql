-- ============================================================
--  A estante ganha eixo próprio: `perfis.estante_visivel`
--
--  PARA REVISAR E RODAR no editor SQL do painel. Depende do
--  `seguidores.sql` (que criou `perfis.visibilidade`) e do
--  `notas-em-tabela-propria.sql` (que tirou as anotações de `obras`).
--
--  ---------- o buraco que este arquivo tapa ----------
--  `perfis.visibilidade` governa PERFIL e FEED. A estante não: ela
--  continua presa à política "amigos podem ver obras". O efeito é uma
--  tela que promete e não entrega — eu ponho meu perfil em `publico`,
--  alguém abre, e não vê nada além de nome e bio, porque os cartões de
--  estatística e favoritos do `PerfilAmigo.jsx` vêm de `obrasDoAmigo`,
--  que a RLS recusa para quem não é amigo.
--
--  ---------- por que um SEGUNDO eixo, e não um valor a mais ----------
--  São duas perguntas diferentes:
--
--    visibilidade      quem me vê         (perfil e feed)
--    estante_visivel   quem vê o que leio (obras, com nota)
--
--  Fundir as duas obrigaria quem quer só aparecer — para ser sugerido,
--  para ser seguido — a abrir a estante inteira junto. São escolhas
--  separadas porque as consequências são separadas.
--
--  ---------- a decisão sobre as COLUNAS, que é a principal ----------
--  `obras` carrega coisa que não é "avaliação": `resenha` são 2.000
--  caracteres de texto pessoal, e `link` é o endereço de onde a pessoa
--  lê. Abrir a estante NÃO pode abrir isso, e uma política de select
--  em `obras` abre a LINHA INTEIRA — a partir daí qualquer um monta a
--  consulta que quiser com a chave anon, que está no bundle.
--
--  Então a leitura de estante alheia passa a ser uma FUNÇÃO com lista
--  branca de colunas, `estante_do_perfil()`, e nenhuma política nova de
--  select entra em `obras`. É a mesma escolha, pelo mesmo motivo, que o
--  `listas-publicas.sql` já tinha tomado e escrito no cabeçalho dele —
--  este arquivo não está inventando um caminho, está seguindo o que a
--  casa decidiu.
--
--  ---------- `privado` tem de fechar DE VERDADE ----------
--  Oferecer "Só eu" na tela e deixar a política "amigos podem ver
--  obras" de pé seria o defeito mais caro que existe aqui, e ao
--  contrário do de sempre: a tela prometeria PRIVACIDADE e o banco não
--  entregaria. Por isso os passos 2 e 3 reescrevem as duas políticas de
--  leitura por terceiros (amigos e colegas de grupo) para respeitarem o
--  valor. Quem escolhe `privado` some da trilha e do ranking também —
--  é o que "só eu" quer dizer.
--
--  ---------- o que este arquivo NÃO toca ----------
--  A `estante_publica(share uuid)`. O link `?share=` é a outra porta, a
--  de quem não tem conta, e tem interruptor próprio
--  (`perfis_share.share_enabled`). O cabeçalho do `seguidores.sql`
--  explica por que fundir as duas é perigoso: "abrir a estante para
--  quem me segue" ligaria o link público para a internet inteira. Quem
--  põe a estante em `privado` e deixa o link ligado continua com o link
--  ligado — e a tela de Configurações diz isso, ao lado do controle.
--
--  ---------- migração ----------
--  `default 'amigos'`, que é exatamente o que o app pratica hoje, e
--  NENHUM `update` em linha que já existe. Ninguém acorda com a estante
--  aberta nem com ela fechada. É a única migração aceitável para um
--  campo de privacidade, e o `feed-desligado.sql` está aí para lembrar
--  o que acontece quando não é assim.
--
--  ---------- como rodar ----------
--  Cole no SQL Editor do painel e execute. Pode rodar mais de uma vez.
--  No fim sai um relatório com o estado de cada peça e a distribuição
--  dos valores.
-- ============================================================


-- ------------------------------------------------------------
-- 1) A coluna
-- ------------------------------------------------------------
--   privado   só você. Nem amigo, nem colega de grupo.
--   amigos    (padrão) amizade aceita e colega de grupo veem — o que o
--             banco já fazia antes desta coluna existir.
--   publico   qualquer pessoa LOGADA vê, pela função do passo 4.
--
-- Os mesmos três nomes de `perfis.visibilidade`, de propósito: dois
-- vocabulários para a mesma ideia obrigariam a tela a traduzir, e a
-- tradução é onde os dois eixos se confundiriam.
alter table public.perfis
  add column if not exists estante_visivel text not null default 'amigos';

alter table public.perfis drop constraint if exists perfis_estante_visivel_check;
alter table public.perfis
  add constraint perfis_estante_visivel_check
  check (estante_visivel in ('privado', 'amigos', 'publico'));


-- ------------------------------------------------------------
-- 2) `privado` fecha para os amigos
-- ------------------------------------------------------------
-- A política continua a mesma em tudo o mais; ganhou uma condição. O
-- `coalesce` importa: perfil que ainda não tem linha em `perfis` (dá
-- para ter obra antes de salvar o perfil) cai no padrão, e não em
-- "nulo", que faria o `exists` recusar tudo e apagar a estante do
-- amigo de quem nunca abriu Configurações.
drop policy if exists "amigos podem ver obras" on public.obras;

create policy "amigos podem ver obras" on public.obras for select
  using (
    exists (
      select 1 from public.amizades a
       where a.status = 'aceita'
         and ((a.de = (select auth.uid()) and a.para = obras.user_id)
           or (a.para = (select auth.uid()) and a.de = obras.user_id))
    )
    and coalesce(
      (select p.estante_visivel from public.perfis p where p.user_id = obras.user_id),
      'amigos'
    ) <> 'privado'
  );


-- ------------------------------------------------------------
-- 3) `privado` fecha para os colegas de grupo também
-- ------------------------------------------------------------
-- Sem isto, "Só eu" seria mentira para quem participa de um grupo — e
-- entrar num grupo é bem mais fácil que virar amigo de alguém.
drop policy if exists "colegas de grupo veem obras" on public.obras;

create policy "colegas de grupo veem obras" on public.obras for select
  using (
    exists (
      select 1 from public.grupo_membros a
        join public.grupo_membros b on a.grupo_id = b.grupo_id
       where a.user_id = (select auth.uid()) and b.user_id = obras.user_id
    )
    and coalesce(
      (select p.estante_visivel from public.perfis p where p.user_id = obras.user_id),
      'amigos'
    ) <> 'privado'
  );


-- ------------------------------------------------------------
-- 4) A REGRA, num lugar só
-- ------------------------------------------------------------
-- Quatro caminhos, e o espelho deles no navegador é `podeVerEstante`
-- em `lib/relacao.js`. Se os dois discordarem, este vence.
--
--   eu mesmo            sempre, em qualquer valor
--   estante publica     qualquer pessoa LOGADA
--   amizade aceita      se `estante_visivel` <> 'privado'
--   colega de grupo     idem
--
-- `auth.uid() is null` não passa em nenhum: visitante sem conta usa o
-- `?share=`, que é a outra porta.
--
-- ---------- por que uma função só, e não a condição repetida ----------
-- Três funções vão precisar desta resposta (a estante, a lista de
-- coleções do perfil e a coleção aberta). Uma regra de privacidade
-- copiada em três lugares é uma regra que vai divergir no dia em que
-- alguém corrigir dois deles — e o terceiro fica aberto sem ninguém
-- notar, porque nada quebra quando o erro é para MAIS.
--
-- `stable` e não `volatile`: o planejador chama uma vez por consulta em
-- vez de uma vez por linha.
create or replace function public.pode_ver_estante(dono uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null
     and (
       dono = auth.uid()
       or coalesce(
            (select p.estante_visivel from public.perfis p where p.user_id = dono),
            'amigos'
          ) = 'publico'
       or (
         coalesce(
           (select p.estante_visivel from public.perfis p where p.user_id = dono),
           'amigos'
         ) <> 'privado'
         and (
           exists (
             select 1 from public.amizades a
              where a.status = 'aceita'
                and ((a.de = auth.uid() and a.para = dono)
                  or (a.para = auth.uid() and a.de = dono))
           )
           or exists (
             select 1 from public.grupo_membros a
               join public.grupo_membros b on a.grupo_id = b.grupo_id
              where a.user_id = auth.uid() and b.user_id = dono
           )
         )
       )
     )
$$;


-- ------------------------------------------------------------
-- 5) A leitura de estante alheia, com lista branca de colunas
-- ------------------------------------------------------------
-- As MESMAS colunas do `COLUNAS_VISIVEIS` em `services/socialService.js`
-- mais `midia_id`. Não é coincidência e não deve virar: o que a
-- interface não mostra também não desce para o navegador. Fora da
-- lista, e é o ponto todo: `resenha`, `link`, `serie`, `notes` — este
-- último já mora em `obras_notas`, com RLS de dono.
--
-- ---------- por que security definer, se a RLS já responde ----------
-- Para o caso `publico`. A RLS de `obras` não conhece a coluna nova e
-- não vai conhecer: ensiná-la abriria a linha inteira, que é
-- exatamente o que os passos acima evitam. A função responde "estas
-- doze colunas destas obras" sem dar acesso à tabela.
drop function if exists public.estante_do_perfil(uuid);

create function public.estante_do_perfil(dono uuid)
returns table (
  id uuid, user_id uuid, name text, chapter numeric, last_chapter numeric,
  status text, tipo text, cover_url text, favorite boolean, rating numeric,
  tags text[], updated_at timestamptz, midia_id uuid
)
language sql stable security definer set search_path = ''
as $$
  select
    o.id, o.user_id, o.name, o.chapter, o.last_chapter,
    o.status, o.tipo, o.cover_url, o.favorite, o.rating,
    o.tags, o.updated_at, o.midia_id
  from public.obras o
 where o.user_id = dono
   and public.pode_ver_estante(dono)
 order by o.updated_at desc
$$;


-- ------------------------------------------------------------
-- 6) Quem pode chamar
-- ------------------------------------------------------------
-- Fechada para o `anon` pelo mesmo motivo da `notas_da_comunidade`: o
-- `revoke ... from public` NÃO tira o direito do `anon`, que o Supabase
-- concede diretamente ao papel. Foi um erro real deste repositório
-- (ver `fechar-anon.sql`); aqui já nasce certo.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('estante_do_perfil', 'pode_ver_estante')
  loop
    execute format('revoke execute on function %s from anon',   f.assinatura);
    execute format('revoke execute on function %s from public', f.assinatura);
    execute format('grant  execute on function %s to authenticated', f.assinatura);
    raise notice 'fechada para anon: %', f.assinatura;
  end loop;
end $$;


-- ------------------------------------------------------------
-- 7) Relatório
-- ------------------------------------------------------------
-- Não muda nada; só mostra. A linha da distribuição é a que importa
-- depois de rodar num banco com gente: todo mundo tem de estar em
-- `amigos`, porque nenhum `update` foi feito.
select item, situacao from (

  select 1 as n,
    'coluna perfis.estante_visivel existe' as item,
    case when exists (
      select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'perfis'
         and column_name = 'estante_visivel'
    ) then 'ok' else 'FALHOU' end as situacao

  union all select 2,
    'padrao da coluna e amigos',
    coalesce((
      select column_default from information_schema.columns
       where table_schema = 'public' and table_name = 'perfis'
         and column_name = 'estante_visivel'
    ), 'SEM PADRAO')

  union all select 3,
    'amigos podem ver obras respeita privado',
    case when exists (
      select 1 from pg_policies
       where schemaname = 'public' and tablename = 'obras'
         and policyname = 'amigos podem ver obras'
         and qual like '%estante_visivel%'
    ) then 'ok' else 'AINDA ABERTO' end

  union all select 4,
    'colegas de grupo veem obras respeita privado',
    case when exists (
      select 1 from pg_policies
       where schemaname = 'public' and tablename = 'obras'
         and policyname = 'colegas de grupo veem obras'
         and qual like '%estante_visivel%'
    ) then 'ok' else 'AINDA ABERTO' end

  union all select 5,
    'estante_do_perfil() nao devolve resenha nem link',
    case when exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'estante_do_perfil'
         and (pg_get_functiondef(p.oid) like '%resenha%'
           or pg_get_functiondef(p.oid) like '%o.link%')
    ) then 'VAZANDO' else 'ok' end

  union all select 6,
    'as duas funcoes fechadas para anon',
    case when exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public'
         and p.proname in ('estante_do_perfil', 'pode_ver_estante')
         and has_function_privilege('anon', p.oid, 'EXECUTE')
    ) then 'ABERTA PARA ANON' else 'ok' end

  union all select 7,
    'distribuicao (ninguem deve sair de amigos)',
    coalesce((
      select string_agg(estante_visivel || ': ' || n, ', ' order by estante_visivel)
        from (select estante_visivel, count(*) as n
                from public.perfis group by estante_visivel) d
    ), 'nenhum perfil')

) relatorio order by n;
