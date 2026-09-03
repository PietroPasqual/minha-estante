-- ============================================================
--  As listas aparecem no perfil de quem as publicou
--
--  PARA REVISAR E RODAR no editor SQL do painel. Depende do
--  `listas-publicas.sql` (que criou `colecoes`) e do
--  `estante-visivel.sql` (que criou `pode_ver_estante`).
--
--  ---------- este arquivo contraria uma decisão registrada ----------
--  O `listas-publicas.sql` escreveu, e com razão para o que existia
--  então: "dois estados, não os três de `perfis.visibilidade`". O
--  argumento tinha duas pernas, e é preciso responder às duas antes de
--  acrescentar a terceira, senão isto aqui é só esquecimento.
--
--    "não há amigos porque amigo já vê a estante inteira"
--        continua verdade, e por isso NÃO entra um estado `amigos`. O
--        que entra é outra coisa: uma lista no perfil não é um alcance
--        novo, é um LUGAR novo. Ter acesso à estante nunca foi o mesmo
--        que saber que a pessoa organizou 40 obras numa lista chamada
--        "para reler quando estiver mal" — a estante mostra as obras,
--        não o recorte. É o recorte que este arquivo publica.
--
--    "não há publico porque a palavra já quer dizer outra coisa"
--        esta é a perna forte, e é por isso que o estado NÃO se chama
--        `publica`. Em `perfis`, `publico` quer dizer "qualquer pessoa
--        logada"; aqui o alcance não é fixo — é o que
--        `perfis.estante_visivel` disser, porque uma lista é um recorte
--        da estante e não pode ser mais aberta que ela. Um rótulo de
--        alcance seria mentira metade do tempo.
--
--        Então o estado se chama `perfil`, que é o que ele faz: a lista
--        APARECE NO PERFIL. Quem vê o perfil e a estante já está
--        decidido em outro lugar, e continua lá.
--
--  ---------- os três estados são exclusivos ----------
--  Uma coluna, um valor. Publicar no perfil DESLIGA o link, e vice-versa
--  — e isso é limitação de verdade, não descuido: são portas com
--  alcances diferentes (`?lista=` serve quem não tem conta; o perfil
--  serve quem tem), e deixar as duas abertas ao mesmo tempo pediria uma
--  segunda coluna e uma segunda pergunta na tela. O `share_id` continua
--  na linha e não é regenerado, então voltar para `link` devolve o
--  endereço antigo a funcionar, como já acontecia.
--
--  ---------- a RLS de `colecoes` NÃO muda, e é o ponto ----------
--  Ela é de dono, e tem de continuar sendo: a linha carrega o
--  `share_id`. Uma política "todo mundo vê coleção publicada"
--  entregaria os tokens de todas as listas do app para qualquer pessoa
--  logada, o que é o mesmo que não ter token.
--
--  Por isso as duas funções abaixo. Elas rodam como `security definer`,
--  autorizam pela `pode_ver_estante`, e NENHUMA das duas devolve
--  `share_id` — nem por engano, porque nem a coluna é lida.
--
--  ---------- como rodar ----------
--  Cole no SQL Editor do painel e execute. Pode rodar mais de uma vez.
--  No fim sai um relatório, inclusive com a distribuição dos estados.
-- ============================================================


-- ------------------------------------------------------------
-- 1) O terceiro estado
-- ------------------------------------------------------------
--   privada  (padrão) só você. É o estado em que toda coleção nasce.
--   link     quem tiver o endereço vê, sem precisar de conta.
--   perfil   aparece no seu perfil, para quem já pode ver sua estante.
--
-- Nenhum `update`: coleção que já existe fica onde está. O padrão da
-- coluna continua `privada`.
alter table public.colecoes drop constraint if exists colecoes_visibilidade_check;
alter table public.colecoes
  add constraint colecoes_visibilidade_check
  check (visibilidade in ('privada', 'link', 'perfil'));


-- ------------------------------------------------------------
-- 2) As listas que aparecem num perfil
-- ------------------------------------------------------------
-- Devolve nome, quantas obras e até quatro capas. NÃO devolve
-- `share_id`, e nem lê a coluna: o jeito de nunca vazar um token é não
-- ter o token em mãos.
--
-- ---------- por que a contagem vem daqui e não do cliente ----------
-- Contar no cliente exigiria mandar as obras de todas as listas para
-- desenhar um número em cada cartão. A conta é do banco, e o que desce
-- são quatro endereços de capa por lista.
--
-- ---------- arquivada não conta ----------
-- Mesma regra da `colecao_publica`: a obra que a pessoa tirou da
-- própria vista não entra no que ela publicou. Sem isto o cartão diria
-- "12 obras" e a lista aberta mostraria 9.
--
-- ---------- lista que encolheu ----------
-- A `colecao_publica` deixa sobreviver a lista de uma obra só, porque
-- matar um link já mandado seria quebrar por conta própria o que a
-- pessoa publicou. Aqui não há link mandado para ninguém: a lista
-- aparece (ou não) no perfil, agora. Então vale o mesmo limiar da
-- estante — duas obras formam pasta (lib/pastas.js), uma não —, e o
-- `having` evita anunciar no perfil um recorte que a estante do dono
-- nem desenha como pasta.
drop function if exists public.listas_do_perfil(uuid);

create function public.listas_do_perfil(dono uuid)
returns table (nome text, itens int, capas text[])
language sql stable security definer set search_path = ''
as $$
  select
    c.nome,
    count(*)::int as itens,
    (array_agg(o.cover_url order by o.name)
       filter (where o.cover_url is not null))[1:4] as capas
  from public.colecoes c
  join public.obras o
    on o.user_id = c.user_id and o.serie = c.nome
 where c.user_id = dono
   and c.visibilidade = 'perfil'
   and not (o.tags @> array['_arquivada']::text[])
   and public.pode_ver_estante(dono)
 group by c.nome
having count(*) >= 2
 order by c.nome
$$;


-- ------------------------------------------------------------
-- 3) Uma dessas listas, aberta
-- ------------------------------------------------------------
-- As mesmas colunas da `colecao_publica`, menos `dono` — quem abre uma
-- lista pelo perfil já sabe de quem é o perfil. Fora, pelos mesmos
-- motivos escritos lá: `notes`, `tags`, `link` e agora `resenha`.
--
-- Endereçada por (dono, nome) e não por token: o token é do link, e
-- esta porta não é o link. Quem chama já teve de passar pela
-- `listas_do_perfil` para saber que a lista existe.
drop function if exists public.lista_do_perfil(uuid, text);

create function public.lista_do_perfil(dono uuid, lista text)
returns table (
  id uuid, name text, chapter numeric, status text,
  favorite boolean, rating numeric, cover_url text,
  last_chapter numeric, first_chapter numeric, tipo text,
  updated_at timestamptz, colecao text
)
language sql stable security definer set search_path = ''
as $$
  select
    o.id, o.name, o.chapter, o.status, o.favorite,
    o.rating, o.cover_url, o.last_chapter, o.first_chapter,
    o.tipo, o.updated_at, c.nome as colecao
  from public.colecoes c
  join public.obras o
    on o.user_id = c.user_id and o.serie = c.nome
 where c.user_id = dono
   and c.nome = lista
   and c.visibilidade = 'perfil'
   and not (o.tags @> array['_arquivada']::text[])
   and public.pode_ver_estante(dono)
 -- A mesma ordem da pasta aberta na estante e da `colecao_publica`,
 -- para as três telas não mostrarem sequências diferentes.
 order by o.name
$$;


-- ------------------------------------------------------------
-- 4) Quem pode chamar
-- ------------------------------------------------------------
-- Fechadas para o `anon`, ao contrário da `colecao_publica`. A
-- diferença é a porta: aquela existe para quem NÃO tem conta e traz o
-- token na mão; estas duas respondem sobre uma pessoa a partir do id
-- dela, e sem login não há `auth.uid()` para a `pode_ver_estante`
-- comparar — ela já recusaria, mas deixar a função chamável seria
-- oferecer ao `anon` uma sonda de "este id existe?".
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('listas_do_perfil', 'lista_do_perfil')
  loop
    execute format('revoke execute on function %s from anon',   f.assinatura);
    execute format('revoke execute on function %s from public', f.assinatura);
    execute format('grant  execute on function %s to authenticated', f.assinatura);
    raise notice 'fechada para anon: %', f.assinatura;
  end loop;
end $$;


-- ------------------------------------------------------------
-- 5) Relatório
-- ------------------------------------------------------------
select item, situacao from (

  select 1 as n,
    'colecoes aceita o estado perfil' as item,
    case when exists (
      select 1 from pg_constraint
       where conname = 'colecoes_visibilidade_check'
         and pg_get_constraintdef(oid) like '%perfil%'
    ) then 'ok' else 'FALHOU' end as situacao

  union all select 2,
    'a RLS de colecoes continua de dono',
    case when exists (
      select 1 from pg_policies
       where schemaname = 'public' and tablename = 'colecoes' and cmd = 'SELECT'
         and qual not like '%user_id%'
    ) then 'ABERTA — o share_id vaza' else 'ok' end

  union all select 3,
    'nenhuma das funcoes novas le share_id',
    case when exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public'
         and p.proname in ('listas_do_perfil', 'lista_do_perfil')
         and pg_get_functiondef(p.oid) like '%share_id%'
    ) then 'VAZANDO' else 'ok' end

  union all select 4,
    'as duas autorizam pela pode_ver_estante',
    (select count(*)::text || ' de 2' from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and p.proname in ('listas_do_perfil', 'lista_do_perfil')
        and pg_get_functiondef(p.oid) like '%pode_ver_estante%')

  union all select 5,
    'as duas fechadas para anon',
    case when exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public'
         and p.proname in ('listas_do_perfil', 'lista_do_perfil')
         and has_function_privilege('anon', p.oid, 'EXECUTE')
    ) then 'ABERTA PARA ANON' else 'ok' end

  union all select 6,
    'distribuicao (ninguem deve ter saido de onde estava)',
    coalesce((
      select string_agg(visibilidade || ': ' || n, ', ' order by visibilidade)
        from (select visibilidade, count(*) as n
                from public.colecoes group by visibilidade) d
    ), 'nenhuma colecao')

) relatorio order by n;
