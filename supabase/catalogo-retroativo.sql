-- ============================================================
--  Ligar ao catálogo as obras que já existem
--
--  PARA REVISAR E RODAR no editor SQL do painel. Depende do
--  `midias.sql` (a tabela e a coluna `obras.midia_id`) e do
--  `midias-tmdb.sql` (as chaves `tmdb` e `imdb`).
--
--  ---------- por que este arquivo existe ----------
--  `obras.midia_id` é o que diz que "Berserk" na minha estante e na sua
--  são a MESMA obra. Sem ele, cada linha é um texto solto, e toda
--  pergunta sobre gente ("o que temos em comum?", "o que está em alta?")
--  sai vazia — não errada: vazia.
--
--  A coluna nasceu nula em todas as linhas que já existiam, e só passa a
--  valer quando a obra nasce de uma sugestão (ou, desde o
--  `ObraForm.jsx`, quando alguém vincula uma obra antiga à mão). Este
--  arquivo faz de uma vez o que ninguém vai fazer obra por obra.
--
--  ---------- uma correção de premissa ----------
--  O plano dizia "tenta casar por `ids_externos` primeiro". `obras` NÃO
--  TEM `ids_externos` — quem tem é `midias`. O que existe do lado da
--  estante é `obras.link`, que é um campo de texto livre ("Link do
--  site") onde a pessoa guarda ONDE ela lê. Ele não é preenchido pela
--  sugestão e não é um id.
--
--  Ainda assim é o único lugar da estante que pode carregar um id
--  verificável, quando o que está lá por acaso é o endereço do
--  MangaDex, do AniList, do MyAnimeList ou do MangaUpdates. Então o
--  passo 1 tenta por aí, exatamente com a regra do `idDeLink` em
--  `lib/catalogo.js`; o passo 2, por título.
--
--  ---------- a regra que manda ----------
--  SÓ LIGA O QUE CASAR SEM DÚVIDA. Empate não liga, parcial não liga,
--  aproximado não liga. Uma obra que fica nula continua funcionando
--  exatamente como hoje — isso não é opcional, é o que o cabeçalho do
--  `midias.sql` promete e o que garante que ninguém perca nada.
--
--  Ligar errado é pior que não ligar: uma obra apontando para a mídia
--  errada entra na média da comunidade da obra errada, aparece no "em
--  comum" errado, e ninguém tem como notar — o número simplesmente fica
--  um pouco torto para todo mundo.
--
--  ---------- o que este arquivo NÃO faz ----------
--  Criar linha em `midias`. O catálogo é compartilhado por todas as
--  contas, e enchê-lo de duplicata mal escrita a partir de título
--  digitado à mão é pior que deixá-lo vazio. A `vincular_midia()` já
--  recusa isso por design ("sem id externo, não dá para catalogar"), e
--  este arquivo não abre exceção.
--
--  ---------- como rodar ----------
--  Cole no SQL Editor do painel e execute. É idempotente: só mexe em
--  linha com `midia_id` nulo, então rodar de novo depois de o catálogo
--  crescer liga o que passou a ter par, e nada mais. No fim sai um
--  relatório com quantas ficaram ligadas, por tipo, e por qual passo.
-- ============================================================


-- ------------------------------------------------------------
-- 1) Normalizar título, com a MESMA regra do navegador
-- ------------------------------------------------------------
-- O espelho de `normalizar()` em `lib/helpers.js`, que é a régua que a
-- trilha e o ranking já usam para adivinhar equivalência por nome. Se
-- as duas divergirem, a estante e este arquivo passam a discordar sobre
-- o que é a mesma obra — e o sintoma seria um "em comum" que a trilha
-- vê e o catálogo não.
--
--   minúscula → sem acento → só [a-z0-9 ] → espaços colapsados → trim
--
-- ---------- a lista de letras não é decorativa ----------
-- O `normalize("NFD")` do navegador tira o acento de QUALQUER letra
-- combinante; o `translate` aqui precisa listar as letras uma por uma.
-- Toda letra que faltar cai no `[^a-z0-9 ]` e vira ESPAÇO, o que não é
-- inofensivo: "Ō-oku" viraria "oku" de um lado e "o oku" do outro, e as
-- duas réguas passariam a discordar sobre o que é a mesma obra.
--
-- Foi exatamente o que aconteceu na primeira versão deste arquivo, e o
-- `catalogo-retroativo.test.js` pegou: a lista tinha só o latim-1
-- (português, espanhol, francês) e faltavam os MACRONS — que num
-- catálogo de mangá e anime não são caso exótico, são romaji
-- ("Ōoku", "Jūni Taisen", "Chihayafuru").
--
-- ---------- e a lista tem um limite exato ----------
-- Só entra aqui a letra que o NFD DECOMPÕE, isto é, a que é "letra base
-- + acento" por dentro. `æ`, `ø`, `œ`, `ß`, `ð`, `þ`, `đ` e `ł` NÃO
-- decompõem: para o navegador elas caem no `[^a-z0-9 ]` e viram espaço.
-- Traduzi-las para `a`, `o`, `s`… deixaria a régua SQL mais PERMISSIVA
-- que a do navegador, que é o lado errado de errar — e o teste
-- reclamaria do mesmo jeito, só com o sinal trocado.
--
-- A régua para acrescentar, então: se aparece em título de obra E o NFD
-- a decompõe, entra na lista. O teste é quem cobra.
--
-- `immutable` porque o resultado só depende da entrada: é o que permite
-- ao planejador usá-la dentro de um join sem recalcular à toa.
create or replace function public.normalizar_titulo(t text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(
    regexp_replace(
      regexp_replace(
        translate(
          lower(coalesce(t, '')),
          -- latim-1: português, espanhol, francês, alemão
          'áàâãäåéèêëíìîïóòôõöúùûüçñýÿ' ||
          -- macrons e breves do romaji
          'āēīōūăĕĭŏŭ' ||
          -- carons e o resto do latim estendido que decompõe
          'šžșțřůė',
          'aaaaaaeeeeiiiiooooouuuucnyy' ||
          'aeiouaeiou' ||
          'szstrue'
        ),
        '[^a-z0-9 ]', ' ', 'g'
      ),
      '\s+', ' ', 'g'
    )
  )
$$;


-- ------------------------------------------------------------
-- 2) De onde saem os candidatos, e o que conta como "sem dúvida"
-- ------------------------------------------------------------
-- Uma tabela temporária, montada e derrubada pelo próprio script: nada
-- daqui sobrevive à sessão, e um retroativo que deixa entulho no banco é
-- um retroativo que alguém vai rodar duas vezes com medo.
--
-- Sem `on commit drop` de propósito. No editor do painel o script
-- inteiro é uma transação e ela sumiria no fim; no `psql`, onde cada
-- comando fecha a sua própria transação, ela sumiria antes do passo 4 e
-- o `update` não acharia nada. O `drop` explícito funciona nos dois.
drop table if exists zz_ligacoes;

create temporary table zz_ligacoes as

with

-- ---------- o id que dá para tirar do `obras.link` ----------
-- A mesma leitura do `idDeLink`: o que vale é o último pedaço do
-- caminho, ou o `id=` da query. As quatro fontes são as que a
-- `vincular_midia` conhece; `tmdb` e `imdb` entraram depois
-- (midias-tmdb.sql) e também são endereçáveis por URL.
--
-- `substring` com expressão regular e não `split_part`: o que interessa
-- é o formato do id (uuid, número), e exigir o formato é o que impede
-- um endereço de capítulo ou de página de leitura de virar id de obra.
do_link as (
  select
    o.id as obra_id,
    o.tipo as obra_tipo,
    case
      when o.link ~* 'mangadex\.org/title/'
        then substring(o.link from 'mangadex\.org/title/([0-9a-fA-F-]{36})')
    end as mangadex,
    case
      when o.link ~* 'anilist\.co/(manga|anime)/'
        then substring(o.link from 'anilist\.co/(?:manga|anime)/([0-9]+)')
    end as anilist,
    case
      when o.link ~* 'myanimelist\.net/(manga|anime)/'
        then substring(o.link from 'myanimelist\.net/(?:manga|anime)/([0-9]+)')
    end as mal,
    case
      when o.link ~* 'themoviedb\.org/(movie|tv)/'
        then substring(o.link from 'themoviedb\.org/(?:movie|tv)/([0-9]+)')
    end as tmdb,
    case
      when o.link ~* 'imdb\.com/title/'
        then substring(o.link from 'imdb\.com/title/(tt[0-9]+)')
    end as imdb
  from public.obras o
  where o.midia_id is null
    and o.link is not null
),

-- Cada obra vira no máximo UMA linha aqui: se o link tem id de duas
-- fontes (não acontece, mas o banco não sabe disso), as duas viram
-- candidatas e o `count(*) = 1` lá embaixo desiste.
--
-- ---------- o TIPO tem de bater aqui também ----------
-- Esta condição faltava, e a falta era um defeito de verdade: o id
-- numérico do MyAnimeList e o do TMDB são ESCOPADOS PELA ESPÉCIE.
-- `myanimelist.net/manga/1` e `myanimelist.net/anime/1` são obras
-- diferentes com o mesmo número, e o mesmo vale para
-- `themoviedb.org/movie/1` e `/tv/1`. A expressão regular acima extrai
-- só o número e joga a espécie fora, entao sem esta linha uma obra
-- podia ser ligada, em definitivo, à mídia errada.
--
-- A comparação e com `o.tipo`, o mesmo par do `por_titulo` logo abaixo,
-- e pelo mesmo motivo escrito la: "Berserk" mangá e "Berserk" anime são
-- linhas diferentes do catálogo, com progresso, capa e nota da
-- comunidade diferentes.
--
-- O `mangadex` e o `imdb` não precisariam (o primeiro usa uuid, o
-- segundo um `tt` único entre filme e série), mas a condição vale para
-- todos: uma regra de vínculo com exceção por fonte é uma regra que a
-- próxima fonte vai esquecer.
por_id as (
  select l.obra_id, m.id as midia_id
    from do_link l
    join public.midias m on (
      m.tipo = l.obra_tipo
      and (
           (l.mangadex is not null and m.ids_externos ->> 'mangadex' = l.mangadex)
        or (l.anilist  is not null and m.ids_externos ->> 'anilist'  = l.anilist)
        or (l.mal      is not null and m.ids_externos ->> 'mal'      = l.mal)
        or (l.tmdb     is not null and m.ids_externos ->> 'tmdb'     = l.tmdb)
        or (l.imdb     is not null and m.ids_externos ->> 'imdb'     = l.imdb)
      )
    )
),

-- ---------- os títulos do catálogo, principal e alternativos ----------
-- `titulo_alt` guarda romaji, nativo e sinônimos. Ignorá-lo faria "Kimetsu
-- no Yaiba" e "Demon Slayer" nunca se encontrarem — que é exatamente o
-- caso em que ligar por título vale a pena.
titulos as (
  select m.id as midia_id, m.tipo, public.normalizar_titulo(m.titulo) as chave
    from public.midias m
   where public.normalizar_titulo(m.titulo) <> ''
  union
  select m.id, m.tipo, public.normalizar_titulo(a)
    from public.midias m, unnest(m.titulo_alt) as a
   where public.normalizar_titulo(a) <> ''
),

-- ---------- o passo 2, e as duas exigências dele ----------
--   1. o TIPO tem de bater. "Berserk" existe como mangá e como anime, e
--      são linhas diferentes do catálogo; ligar sem olhar o tipo
--      apontaria metade das estantes para a linha errada.
--
--   2. o título tem de ter algum corpo — mas MENOS do que a primeira
--      régua deste arquivo exigia, e vale dizer por quê. O limiar
--      começou em oito caracteres, com o argumento de que "título curto
--      colide com coisa que não tem nada a ver". O argumento está
--      errado, e o teste mostrou: com oito, "Berserk" (sete) ficava de
--      fora — um casamento óbvio, exato, e com uma linha só no catálogo.
--
--      A comparação aqui é de IGUALDADE do título normalizado, não de
--      semelhança. Quem protege contra a colisão é o `count distinct`
--      lá embaixo, e ele protege bem: dois "Blue Lock" no catálogo já
--      fazem a obra ficar nula. O que o comprimento protege é outra
--      coisa, bem mais estreita — título que a normalização ESVAZIA
--      até virar quase nada ("A+", "★", "Re:") e passa a bater com
--      qualquer outro que tenha sido esvaziado igual. Para isso,
--      quatro bastam.
por_titulo as (
  select o.id as obra_id, t.midia_id
    from public.obras o
    join titulos t
      on t.chave = public.normalizar_titulo(o.name)
     and t.tipo = o.tipo
   where o.midia_id is null
     and length(public.normalizar_titulo(o.name)) >= 4
),

-- Junta os dois passos, marcando de onde veio. O `union all` de
-- propósito: uma obra que casa pelos DOIS caminhos com mídias
-- diferentes é uma dúvida, e o `count(*)` abaixo tem de enxergá-la.
candidatas as (
  select obra_id, midia_id, 'link' as passo from por_id
  union all
  select obra_id, midia_id, 'titulo' from por_titulo
)

-- ---------- "sem dúvida" quer dizer UMA mídia distinta ----------
-- Não "uma linha": duas linhas apontando para a MESMA mídia (o link e o
-- título concordando) são uma resposta só, e ligar está certo. Duas
-- mídias distintas é empate, e empate fica nulo.
select
  obra_id,
  -- `min(uuid)` não existe no Postgres, e como o `having` abaixo já
  -- garante que só há UMA mídia distinta, qualquer elemento serve.
  (array_agg(distinct midia_id))[1]              as midia_id,
  case when bool_or(passo = 'link') then 'link' else 'titulo' end as passo
from candidatas
group by obra_id
having count(distinct midia_id) = 1;


-- ------------------------------------------------------------
-- 3) O relatório ANTES
-- ------------------------------------------------------------
-- Sai na tela ANTES do update, e as duas últimas linhas são o que vale
-- olhar: se "vai ligar por titulo" vier alta demais para o tamanho do
-- catálogo, é sinal de que a régua está frouxa.
--
-- Para ENSAIAR sem gravar, comente o passo 4 inteiro — é um `update` só,
-- e os passos 5 e 6 continuam mostrando o estado atual. Vale a pena na
-- primeira vez: ligar errado é pior que não ligar, e não há como
-- desfazer olhando a linha depois (ela fica igual a uma que alguém
-- vinculou à mão).
select 'ANTES' as quando, item, valor from (
  select 1 as n, 'obras sem midia_id' as item,
         (select count(*)::text from public.obras where midia_id is null) as valor
  union all select 2, 'linhas no catalogo',
         (select count(*)::text from public.midias)
  union all select 3, 'vai ligar por link',
         (select count(*)::text from zz_ligacoes where passo = 'link')
  union all select 4, 'vai ligar por titulo',
         (select count(*)::text from zz_ligacoes where passo = 'titulo')
) r order by n;


-- ------------------------------------------------------------
-- 4) A ligação
-- ------------------------------------------------------------
-- `midia_id is null` de novo na condição, e não só na origem: entre a
-- montagem da tabela temporária e este update pode ter passado um
-- `vincular_midia` de alguém usando o app. Quem escolheu à mão ganha de
-- quem adivinhou.
update public.obras o
   set midia_id = z.midia_id
  from zz_ligacoes z
 where o.id = z.obra_id
   and o.midia_id is null;


-- ------------------------------------------------------------
-- 5) O relatório DEPOIS
-- ------------------------------------------------------------
-- Por tipo, que é o recorte que interessa: um catálogo cheio de mangá e
-- vazio de dorama liga bem os mangás e nada mais, e a tabela abaixo
-- mostra isso de uma vez em vez de esconder num total.
select
  o.tipo,
  count(*)                                            as obras,
  count(o.midia_id)                                   as ligadas,
  count(*) - count(o.midia_id)                        as sem_par,
  round(100.0 * count(o.midia_id) / nullif(count(*), 0), 1) as pct_ligadas
from public.obras o
group by o.tipo
union all
select
  'TOTAL',
  count(*), count(o.midia_id), count(*) - count(o.midia_id),
  round(100.0 * count(o.midia_id) / nullif(count(*), 0), 1)
from public.obras o
order by 1;


-- ------------------------------------------------------------
-- 6) O que ficou de fora, para saber o que buscar depois
-- ------------------------------------------------------------
-- As vinte obras sem par mais repetidas entre as contas. É a lista de
-- compras do catálogo: cada linha daqui é uma obra que várias pessoas
-- têm e que ninguém conseguiria comparar. Não muda nada; só mostra.
select
  public.normalizar_titulo(o.name) as titulo_normalizado,
  o.tipo,
  count(distinct o.user_id)        as pessoas
from public.obras o
where o.midia_id is null
  and public.normalizar_titulo(o.name) <> ''
group by 1, 2
order by pessoas desc, 1
limit 20;


-- ------------------------------------------------------------
-- 7) Limpeza
-- ------------------------------------------------------------
-- A temporária já sumiria ao fim da sessão; derrubar aqui é o que
-- permite rodar o arquivo duas vezes seguidas na MESMA sessão do editor
-- sem o `create` reclamar que ela existe.
drop table if exists zz_ligacoes;
