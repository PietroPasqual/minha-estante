-- ============================================================
--  As mais populares de sempre — a irmã sem janela do "Em alta"
--
--  PARA REVISAR E RODAR no editor SQL do painel. Depende do
--  `midias.sql` (a coluna `obras.midia_id`) e roda ao lado do
--  `em-alta.sql`, sem depender dele.
--
--  ---------- o nome não é "mais vistas" ----------
--  Foi assim que o recurso foi pedido, e é a mesma correção que o
--  `em-alta.sql` já teve de fazer com "mais lidas": ESTE APP NÃO TEM
--  VISUALIZAÇÃO. Não existe evento de "abriu a obra", não existe
--  contador de exibição, e inventar um seria inventar o dado.
--
--  O que existe é quantas PESSOAS DISTINTAS têm a obra na estante. É
--  isso que a função conta, e é isso que a tela escreve embaixo de cada
--  capa ("34 pessoas têm"). O título tem de descrever o número que está
--  debaixo dele — a regra é a mesma que fez o "Em alta esta semana" não
--  se chamar "mais lidos".
--
--  ---------- e não é `midias.vezes_buscada` ----------
--  Essa coluna existe e seria o candidato óbvio para "mais vista": ela
--  conta quantas vezes a mídia apareceu numa busca (`marcar_busca`).
--  Não serve, por dois motivos:
--
--    1. conta EVENTOS, não gente. Uma pessoa procurando a mesma obra
--       cinquenta vezes soma cinquenta, e a lista viraria o retrato de
--       quem mais digita.
--    2. não tem piso possível. Um número que não é sobre um conjunto de
--       pessoas não pode ter mínimo de pessoas — e aí a lista deixaria
--       de ter a proteção que todo agregado sobre gente tem neste
--       repositório.
--
--  ---------- a diferença para o `em_alta`, e por que NÃO há tabela ----
--  O `em-alta.sql` precisou de tabela e de `pg_cron` porque varre sete
--  dias de `atividades` — um log que cresce com o TEMPO, para sempre,
--  mesmo com o mesmo punhado de usuários.
--
--  Esta função varre `obras`, que cresce com o que as pessoas GUARDAM:
--  cada conta contribui com um número limitado de linhas, e apagar uma
--  obra tira a linha. É outro tipo de crescimento, e por isso a conta
--  pode ser feita na hora.
--
--  Medido num Postgres 16 local, com o `obras_midia_id_idx` no lugar:
--
--      linhas em obras     tempo
--             833          0,7 ms      (o volume real de hoje)
--           6.664          4,3 ms
--          53.312         81,9 ms
--
--  Repare que a curva é PIOR que linear — o `count(distinct)` e a
--  ordenação dominam. 82 ms a sessenta vezes o tamanho de hoje é barato
--  para uma tela que carrega uma vez, mas a projeção não é gentil:
--  passando de ~100 mil linhas em `obras`, isto precisa do mesmo
--  tratamento que o `em_alta` recebeu (tabela pronta + recálculo
--  agendado). Está medido aqui para que a decisão, quando chegar, seja
--  sobre um número e não sobre um palpite.
--
--  ---------- adulto não entra em lista que ninguém pediu ----------
--  `midias.adulto` existe porque o `vincular_midia` guarda o `p_adulto`
--  que o catálogo devolveu, então o acervo TEM obra marcada — e três
--  pessoas com a mesma obra adulta bastariam para a capa dela aparecer
--  na tela de todo mundo que abre a aba.
--
--  A regra já estava escrita do outro lado: o `buscarSugestoes`
--  (app-react/src/services/capitulosService.js) filtra `adulto !== true`
--  depois da busca, e o comentário dele separa DESCOBRIR de ACOMPANHAR
--  — quem já tem a obra na estante vê tudo dela; quem não pediu nada não
--  recebe. Esta função é descoberta pura: ninguém digitou o nome.
--
--  `is not true` e não `= false`: a coluna hoje é `not null default
--  false`, mas a comparação nula-segura é a mesma que o cliente faz
--  (`s.adulto !== true`), e continua certa se um dia a coluna aceitar
--  nulo.
--
--  ---------- como rodar ----------
--  Cole no SQL Editor do painel e execute. Pode rodar mais de uma vez.
-- ============================================================


-- ------------------------------------------------------------
-- 1) A função
-- ------------------------------------------------------------
-- ---------- o piso de 3 mora aqui, como em todos os outros ----------
-- Mesma razão do `notas_da_comunidade`, do `sugestoes_de_perfil` e do
-- `em_alta`: a chave anon está no bundle, então qualquer pessoa chama
-- esta função direto. Um piso no cliente não seria piso.
--
-- E aqui ele protege algo concreto: sem o mínimo, uma obra que UMA
-- pessoa tem apareceria na lista, e a lista passaria a dizer "existe
-- alguém neste app com esta obra". Num acervo pequeno isso aponta para
-- uma pessoa só.
--
-- ---------- arquivada não conta ----------
-- O número diz "está na estante de N pessoas", e arquivar é justamente
-- tirar da estante. Mesma regra da `colecao_publica` e da
-- `listas_do_perfil`.
--
-- ---------- o teto é do arquivo, não do cliente ----------
-- Sem o `least`, uma chamada direta com `limite => 100000` viraria uma
-- listagem do catálogo inteiro ordenada por popularidade — que é
-- exatamente o tipo de varredura que o teto existe para impedir.
drop function if exists public.populares_de_sempre(int);

create function public.populares_de_sempre(limite int default 20)
returns table (
  midia_id  uuid,
  titulo    text,
  capa_url  text,
  tipo      text,
  n_pessoas int
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    o.midia_id,
    m.titulo,
    m.capa_url,
    m.tipo,
    count(distinct o.user_id)::int as n_pessoas
  from public.obras o
  join public.midias m on m.id = o.midia_id
 where auth.uid() is not null
   and o.midia_id is not null
   and not (o.tags @> array['_arquivada']::text[])
   -- Ver o cabeçalho: descoberta não convidada não mostra adulto.
   and m.adulto is not true
 group by o.midia_id, m.titulo, m.capa_url, m.tipo
having count(distinct o.user_id) >= 3
 -- `midia_id` como segundo critério: sem ele, obras empatadas trocam de
 -- lugar entre duas aberturas da tela, e uma lista que embaralha sozinha
 -- parece defeito.
 order by count(distinct o.user_id) desc, o.midia_id
 limit least(greatest(coalesce(limite, 20), 1), 20)
$$;


-- ------------------------------------------------------------
-- 2) Quem pode chamar
-- ------------------------------------------------------------
-- Fechada para o `anon` pelo mesmo motivo das outras: é um número sobre
-- o que os usuários do app leem. Não é dado público, e link público de
-- estante não precisa dele.
--
-- `revoke ... from public` NÃO fecha o `anon` — o Supabase concede
-- EXECUTE diretamente ao papel. Foi um erro real deste repositório
-- (ver `fechar-anon.sql`); aqui já nasce certo.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = 'populares_de_sempre'
  loop
    execute format('revoke execute on function %s from anon',   f.assinatura);
    execute format('revoke execute on function %s from public', f.assinatura);
    execute format('grant  execute on function %s to authenticated', f.assinatura);
    raise notice 'fechada para anon: %', f.assinatura;
  end loop;
end $$;


-- ------------------------------------------------------------
-- 3) Relatório
-- ------------------------------------------------------------
select item, situacao from (

  select 1 as n, 'a funcao existe' as item,
    case when exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'populares_de_sempre'
    ) then 'ok' else 'FALHOU' end as situacao

  union all select 2, 'fechada para anon',
    case when exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'populares_de_sempre'
         and has_function_privilege('anon', p.oid, 'EXECUTE')
    ) then 'ABERTA PARA ANON' else 'ok' end

  union all select 3, 'o piso de 3 esta na funcao',
    case when exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'populares_de_sempre'
         and pg_get_functiondef(p.oid) like '%>= 3%'
    ) then 'ok' else 'SEM PISO' end

  union all select 4, 'nao devolve QUEM tem a obra',
    case when exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'populares_de_sempre'
         and pg_get_functiondef(p.oid) like '%o.user_id,%'
    ) then 'VAZANDO' else 'ok' end

  union all select 5, 'adulto fica de fora',
    case when exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'populares_de_sempre'
         and pg_get_functiondef(p.oid) like '%adulto is not true%'
    ) then 'ok' else 'SEM FILTRO DE ADULTO' end

  -- Sem isto a lista sai vazia, e não é defeito dela: é o catálogo.
  union all select 6, 'obras ligadas ao catalogo',
    (select count(*)::text from public.obras where midia_id is not null)

  -- As MESMAS condições da função, adulto inclusive: um número de
  -- relatório que conta o que a tela não mostra é um número que mente.
  union all select 7, 'quantas passariam do piso de 3 hoje',
    (select count(*)::text from (
       select o.midia_id from public.obras o
        join public.midias m on m.id = o.midia_id
        where o.midia_id is not null
          and not (o.tags @> array['_arquivada']::text[])
          and m.adulto is not true
        group by o.midia_id having count(distinct o.user_id) >= 3
     ) d)

  -- A linha a acompanhar: passando de ~100 mil, esta função precisa
  -- virar tabela com recálculo agendado, como o `em_alta`.
  union all select 8, 'linhas em obras (o custo cresce com esta)',
    (select count(*)::text from public.obras)

) relatorio order by n;
