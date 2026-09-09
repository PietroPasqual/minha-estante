-- ============================================================
--  Sugerir gente por gosto em comum
--
--  PARA REVISAR E RODAR no editor SQL do painel. Depende do
--  `midias.sql` (a coluna `obras.midia_id`), do `seguidores.sql`
--  (`perfis.visibilidade` e a tabela `seguidores`) e do
--  `estante-visivel.sql` (`perfis.estante_visivel`).
--
--  ---------- por que tem de ser no banco ----------
--  Hoje o único jeito de achar alguém no app é digitar o @nick de quem
--  você já conhece. Para sugerir gente é preciso comparar estantes — e
--  o cliente não consegue ler a estante de estranhos, nem deve. A conta
--  é feita aqui, na forma da `notas_da_comunidade`: uma função
--  `security definer` que responde um NÚMERO sobre um conjunto sem
--  deixar ler as linhas que o formam.
--
--  ---------- as regras moram DENTRO da função ----------
--  E isto é o ponto principal do arquivo. A chave anon está no bundle:
--  qualquer pessoa chama esta função direto, com os parâmetros que
--  quiser. Uma regra que ficasse no cliente não seria regra, seria
--  sugestão de regra.
--
--    quem pode ser sugerido   `visibilidade = 'publico'` E
--                             `estante_visivel = 'publico'`. As DUAS,
--                             porque a sugestão mostra a pessoa E o que
--                             ela lê. Abrir só o perfil não basta para
--                             entrar aqui.
--
--    piso de 3 obras          com UMA obra rara em comum, a "sugestão"
--                             identifica quem tem aquela obra — o mesmo
--                             risco que o piso do `notas_da_comunidade`
--                             existe para cobrir. Três não elimina o
--                             risco (três obras raras ainda apontam para
--                             pouca gente); reduz a um nível em que a
--                             pessoa já escolheu aparecer nas duas
--                             pontas.
--
--    quem NÃO entra           eu mesmo, quem já é meu amigo, quem tem
--                             convite parado comigo (nos dois sentidos)
--                             e quem eu já sigo. Sugerir quem já está na
--                             minha lista é ruído.
--
--    quem AINDA ENTRA, e      quem eu recusei. É limitação conhecida, e
--    não devia                não esquecimento: recusar um convite chama
--                             `removerAmizade`, que APAGA a linha em vez
--                             de guardar "recusado" — então não existe,
--                             no banco, registro nenhum da recusa para
--                             este `not exists` consultar.
--
--                             A primeira versão deste cabeçalho dizia
--                             que a função excluía quem eu recusei. Não
--                             excluía. Prometer no comentário o que o
--                             código não faz é como se erra numa regra
--                             de privacidade.
--
--                             Guardar a recusa é tabela nova, e é a
--                             MESMA peça do bloqueio (ver abaixo): as
--                             duas são "esta pessoa não deve mais
--                             aparecer para mim".
--
--  ---------- o buraco que este arquivo torna visível ----------
--  O app tem denúncia (`DenunciarModal`) e NÃO tem bloqueio. Sugerir
--  estranhos é exatamente o momento em que bloquear passa a fazer falta:
--  até aqui, para alguém aparecer na sua tela era preciso que você o
--  tivesse procurado pelo @nick.
--
--  Bloqueio não entra neste arquivo — é tabela, tela e regra própria.
--  Mas a lista de exclusões abaixo já está escrita como uma sequência de
--  `not exists`, e acrescentar um bloqueio é acrescentar um item a ela:
--  o dia em que a tabela existir, esta função muda em quatro linhas.
--  Está anotado no lugar exato.
--
--  ---------- como rodar ----------
--  Cole no SQL Editor do painel e execute. Pode rodar mais de uma vez.
-- ============================================================


-- ------------------------------------------------------------
-- 1) Os tetos, escritos como constantes do arquivo
-- ------------------------------------------------------------
-- Não são parâmetros: parâmetro é coisa que o cliente escolhe, e um
-- cliente escolhendo o teto de varredura é um cliente escolhendo quanto
-- do banco ele varre.
--
--   MINHA_ESTANTE  500 obras minhas, as mais recentes. É mais que a
--                  maior estante real do projeto (736 no total, e nem
--                  todas com `midia_id`), então na prática não corta
--                  ninguém hoje — existe para que uma conta com dez mil
--                  obras não vire uma consulta de dez mil obras.
--
--   CRUZAMENTO     20.000 pares (pessoa, obra) examinados. O
--                  `capacidade-medida.md` mostra o que acontece quando
--                  uma consulta lê centenas de milhares de linhas.
--
-- ---------- o que o corte do cruzamento pode distorcer ----------
-- Truncar antes de contar pode fazer alguém aparecer com 4 obras em
-- comum quando tem 7, ou sumir por cair abaixo do piso. Ou seja: o corte
-- só TIRA sugestão, nunca inventa uma. É o lado certo de errar — o
-- oposto (mostrar gente que não tem nada a ver) seria o defeito
-- visível.


-- ------------------------------------------------------------
-- 2) A função
-- ------------------------------------------------------------
drop function if exists public.sugestoes_de_perfil(int);

create function public.sugestoes_de_perfil(limite int default 10)
returns table (
  user_id uuid,
  display_name text,
  avatar_url text,
  em_comum int,
  exemplos text[]
)
language sql
stable
security definer
set search_path = ''
as $$
  with eu as (
    select auth.uid() as id
  ),

  -- ---------- a minha estante, catalogada ----------
  -- Só o que tem `midia_id`: obra sem vínculo é um texto solto, e
  -- comparar textos soltos é o que o catálogo existe para não fazer.
  -- Enquanto o `catalogo-retroativo.sql` não for rodado, isto devolve
  -- pouca coisa e a função devolve nada — vazio, e não errado.
  minhas as (
    select o.midia_id
      from public.obras o, eu
     where o.user_id = eu.id
       and o.midia_id is not null
     group by o.midia_id
     order by max(o.updated_at) desc
     limit 500
  ),

  -- ---------- quem pode ser sugerido ----------
  -- As duas visibilidades em `publico`, e as três exclusões. Repare que
  -- o `not exists` de `amizades` NÃO filtra por status: convite parado
  -- conta tanto quanto amizade aceita, nos dois sentidos.
  --
  -- ⚠️ O BLOQUEIO ENTRA AQUI, e agora ele existe: o `bloqueio.sql`
  -- reescreve esta função acrescentando uma linha nesta lista,
  --
  --     and not public.ha_bloqueio(eu.id, p.user_id)
  --
  -- e nada mais deste arquivo muda. A marca fica porque a ORDEM
  -- importa: o `bloqueio.sql` roda depois deste (ver instalacao/
  -- ordem.txt), então quem editar a função aqui sobrescreve a costura
  -- do bloqueio sem que nada quebre. Se você mexeu abaixo, rode o
  -- `bloqueio.sql` de novo — e o `provar-bloqueio.sql` para conferir.
  --
  -- A MESMA tabela resolve o convite recusado, que ainda não deixa
  -- rastro nenhum (ver o cabeçalho): recusar passaria a gravar um
  -- "dispensado por mim", e este mesmo `not exists` já o cobriria.
  elegiveis as (
    select p.user_id, p.display_name, p.avatar_url
      from public.perfis p, eu
     where eu.id is not null
       and p.user_id <> eu.id
       and p.visibilidade = 'publico'
       and p.estante_visivel = 'publico'
       and not exists (
         select 1 from public.amizades a
          where (a.de = eu.id and a.para = p.user_id)
             or (a.para = eu.id and a.de = p.user_id)
       )
       and not exists (
         select 1 from public.seguidores s
          where s.seguidor = eu.id and s.seguido = p.user_id
       )
  ),

  -- ---------- o cruzamento, com teto ----------
  cruzamento as (
    select e.user_id, o.midia_id
      from elegiveis e
      join public.obras o
        on o.user_id = e.user_id
       and o.midia_id is not null
      join minhas m on m.midia_id = o.midia_id
     limit 20000
  ),

  contagem as (
    select c.user_id,
           count(distinct c.midia_id)::int as em_comum,
           array_agg(distinct c.midia_id)  as ids
      from cruzamento c
     group by c.user_id
    having count(distinct c.midia_id) >= 3
  )

  select
    ct.user_id,
    e.display_name,
    e.avatar_url,
    ct.em_comum,
    -- ---------- os exemplos vêm do CATÁLOGO ----------
    -- `midias.titulo`, e nunca `obras.name`. A linha da estante da
    -- pessoa é dela: pode ter o título que ela digitou, com o apelido
    -- que ela deu. O catálogo é compartilhado e não conta nada sobre
    -- ninguém.
    --
    -- Três, e ordenados pelo título para a lista não mudar de ordem
    -- entre duas aberturas da mesma tela.
    (
      select array_agg(t.titulo order by t.titulo)
        from (
          select m.titulo
            from public.midias m
           where m.id = any (ct.ids)
           order by m.titulo
           limit 3
        ) t
    ) as exemplos
  from contagem ct
  join elegiveis e on e.user_id = ct.user_id
  order by ct.em_comum desc, e.display_name
  -- O teto de saída é do ARQUIVO, não do cliente: `limite` só consegue
  -- pedir MENOS que dez. Sem o `least`, uma chamada direta com
  -- `limite => 100000` viraria uma listagem de gente.
  limit least(greatest(coalesce(limite, 10), 1), 10)
$$;


-- ------------------------------------------------------------
-- 3) O índice que este cruzamento pede
-- ------------------------------------------------------------
-- O `obras_midia_id_idx` (midias.sql) já cobre "quem tem esta mídia?".
-- O que falta é o outro lado: "as mídias DESTA pessoa", que é como o
-- `cruzamento` entra em `obras`. Sem ele, cada candidato custa uma
-- varredura da tabela inteira.
--
-- Parcial pela mesma razão do outro: obra sem `midia_id` não participa
-- de comparação nenhuma, e hoje ela é a maioria das linhas.
create index if not exists obras_user_midia_idx
  on public.obras (user_id, midia_id)
  where midia_id is not null;


-- ------------------------------------------------------------
-- 4) Quem pode chamar
-- ------------------------------------------------------------
-- Fechada para o `anon`, e não é formalidade: sem `auth.uid()` a função
-- devolve vazio (o `eu.id is not null` em `elegiveis`), mas deixá-la
-- chamável seria publicar, para quem não tem conta, que ela existe e o
-- que ela responde.
--
-- `revoke ... from public` NÃO fecha o `anon` — o Supabase concede
-- EXECUTE diretamente ao papel. Foi um erro real deste repositório, e
-- está medido no `fechar-anon.sql`.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = 'sugestoes_de_perfil'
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

  select 1 as n, 'a funcao existe' as item,
    case when exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'sugestoes_de_perfil'
    ) then 'ok' else 'FALHOU' end as situacao

  union all select 2, 'fechada para anon',
    case when exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'sugestoes_de_perfil'
         and has_function_privilege('anon', p.oid, 'EXECUTE')
    ) then 'ABERTA PARA ANON' else 'ok' end

  union all select 3, 'o piso de 3 esta na funcao',
    case when exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'sugestoes_de_perfil'
         and pg_get_functiondef(p.oid) like '%>= 3%'
    ) then 'ok' else 'SEM PISO' end

  union all select 4, 'o indice do cruzamento',
    case when exists (
      select 1 from pg_indexes
       where schemaname = 'public' and indexname = 'obras_user_midia_idx'
    ) then 'ok' else 'FALHOU' end

  -- Os dois números que dizem se a função tem o que responder HOJE. Com
  -- o catálogo vazio, "obras ligadas" perto de zero explica sozinho por
  -- que a tela não mostra nada — e o remédio é o
  -- `catalogo-retroativo.sql`, não mexer nesta função.
  union all select 5, 'obras ligadas ao catalogo',
    (select count(*)::text from public.obras where midia_id is not null)

  union all select 6, 'perfis elegiveis (publico + estante publica)',
    (select count(*)::text from public.perfis
      where visibilidade = 'publico' and estante_visivel = 'publico')

) relatorio order by n;
