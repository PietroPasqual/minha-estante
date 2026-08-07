-- ============================================================
--  Listas públicas: publicar UMA coleção, não a estante inteira
--
--  PARA REVISAR E RODAR no editor SQL do painel. Depende do
--  atividades.sql (o bloco 5 acrescenta coluna àquela tabela).
--
--  ---------- a coleção que já existe ----------
--  O app já agrupa obras por `obras.serie`: duas ou mais com o mesmo
--  texto viram uma pasta na estante (a regra está em lib/pastas.js).
--  Isto aqui NÃO cria outro jeito de agrupar — a pertinência continua
--  sendo o `serie`, e esta tabela não guarda membro nenhum.
--
--  O que ela guarda é o que não tinha onde morar: a visibilidade. Uma
--  coleção não é linha em lugar nenhum, é o resultado de um agrupamento,
--  então não havia onde escrever "esta está publicada". As alternativas
--  eram duas:
--
--    coluna em `obras`   N linhas guardando UMA configuração. Bastava um
--                        update pegar metade das obras para a coleção
--                        ficar meio publicada.
--
--    tabela `colecoes`   uma linha por (dono, nome). É esta.
--
--  ---------- a terceira porta, e por que ela é separada ----------
--  O app já tem duas maneiras de alguém ver obra que não é dele:
--
--    AMIZADE aceita    vê a estante inteira, pela política "amigos
--                      podem ver obras". Precisa de conta e de aceite.
--
--    ?share=<uuid>     `perfis.share_id` + `share_enabled`. A estante
--                      INTEIRA, para quem nem tem conta.
--
--  A lista pública é a terceira, e nasce com TOKEN PRÓPRIO — não o
--  `perfis.share_id`. Se reusasse aquele token, desligar a estante
--  pública desligaria as listas junto, e um único link vazado entregaria
--  as duas coisas. Portas diferentes, chaves diferentes.
--
--  ---------- o que NÃO está aqui ----------
--  Nenhuma política nova de select em `obras`. Uma política do tipo
--  "obra cuja `serie` está publicada" abriria essas linhas para toda
--  consulta autenticada, e a partir daí qualquer um monta a consulta que
--  quiser. Quem entrega a lista é uma função `security definer` com as
--  colunas escolhidas a dedo — o mesmo caminho da `estante_publica()`.
-- ============================================================


-- ------------------------------------------------------------
-- 1) A tabela
-- ------------------------------------------------------------
create table if not exists public.colecoes (
  user_id      uuid        not null default auth.uid(),
  -- O MESMO texto de `obras.serie`, sem trim e sem baixar caixa. A
  -- comparação com a obra é de igualdade exata porque o agrupamento da
  -- estante também é: "Berserk" e "berserk" são duas pastas lá, e se
  -- virassem uma linha só aqui, publicar uma publicaria a outra.
  nome         text        not null,
  visibilidade text        not null default 'privada',
  -- Token próprio, um por coleção. `gen_random_uuid()` é v4: 122 bits de
  -- aleatoriedade, que é o que impede alguém de procurar listas dos
  -- outros chutando endereço.
  share_id     uuid        not null default gen_random_uuid(),
  created_at   timestamptz not null default now()
);

-- A chave é o PAR (dono, nome), e não um id próprio, pelo mesmo motivo
-- de `seguidores`: duas linhas para a mesma coleção da mesma pessoa não
-- é um estado que exista. E é este par que permite a FK do bloco 5.
alter table public.colecoes drop constraint if exists colecoes_pkey cascade;
alter table public.colecoes
  add constraint colecoes_pkey primary key (user_id, nome);

alter table public.colecoes
  drop constraint if exists colecoes_user_id_fkey,
  drop constraint if exists colecoes_share_id_key,
  drop constraint if exists colecoes_nome_nao_vazio,
  drop constraint if exists colecoes_visibilidade_check;

alter table public.colecoes
  add constraint colecoes_user_id_fkey foreign key (user_id)
      references auth.users(id) on delete cascade,
  -- Único no banco inteiro: é por ele que a função acha a coleção, e um
  -- token repetido entre duas pessoas seria a falha mais grave possível
  -- aqui. O índice que a unicidade cria é também o da consulta.
  add constraint colecoes_share_id_key unique (share_id),
  -- `ObraForm` já grava `pasta.trim() || null`, então nome em branco não
  -- chega pelo app. A constraint é para o que não vier pelo app.
  add constraint colecoes_nome_nao_vazio check (btrim(nome) <> '');

-- ---------- dois estados, não os três de `perfis.visibilidade` ----------
--   privada  (padrão) só você. É o estado em que toda coleção nasce.
--   link     quem tiver o endereço vê, sem precisar de conta.
--
-- Não há "amigos": amigo aceito já vê a estante inteira pela política
-- que existe desde sempre, então publicar para amigos não publicaria
-- nada. E não há "publico" porque, em `perfis`, essa palavra quer dizer
-- "qualquer pessoa LOGADA" — alcance diferente com o mesmo rótulo é
-- como se erra numa tela de privacidade.
alter table public.colecoes
  add constraint colecoes_visibilidade_check
  check (visibilidade in ('privada', 'link'));


-- ------------------------------------------------------------
-- 2) RLS de `colecoes`
-- ------------------------------------------------------------
alter table public.colecoes enable row level security;

drop policy if exists "dono ve suas colecoes"     on public.colecoes;
drop policy if exists "dono cria colecao"         on public.colecoes;
drop policy if exists "dono altera sua colecao"   on public.colecoes;
drop policy if exists "dono apaga sua colecao"    on public.colecoes;

-- ⚠️ Só o DONO lê esta tabela — nem amigo, nem seguidor, nem quem tem o
-- link. E isso não é excesso: a linha contém o `share_id`. Uma política
-- "todo mundo vê coleção publicada" entregaria os tokens de todas as
-- listas publicadas do app para qualquer pessoa logada, o que é o mesmo
-- que não ter token. Quem tem o link entra pela função do bloco 4, que
-- roda como `security definer` e não passa por aqui.
create policy "dono ve suas colecoes" on public.colecoes for select
  using (auth.uid() = user_id);

create policy "dono cria colecao" on public.colecoes for insert
  with check (auth.uid() = user_id);

-- Existe UPDATE, ao contrário de `seguidores`: publicar e despublicar é
-- mudar `visibilidade` na linha que já existe. O `share_id` continua o
-- mesmo, de propósito — despublicar e publicar de novo devolve o link
-- antigo a funcionar, que é o que a pessoa espera de um interruptor.
-- Quem quiser matar o link velho apaga a linha (o token novo nasce no
-- insert seguinte).
create policy "dono altera sua colecao" on public.colecoes for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "dono apaga sua colecao" on public.colecoes for delete
  using (auth.uid() = user_id);


-- ------------------------------------------------------------
-- 3) Sem índice em `obras`
-- ------------------------------------------------------------
-- A função do bloco 4 junta `obras` por (user_id, serie), e não há
-- índice para isso. É deliberado: a estante de uma pessoa tem dezenas
-- de linhas, e nesse tamanho o Postgres varre a tabela mais rápido do
-- que consultaria um índice — que ainda custaria escrita em todo update
-- de obra, que é a operação mais frequente do app.
--
-- Quando uma estante passar de alguns milhares de obras, o índice é:
--   create index obras_user_serie_idx on public.obras (user_id, serie);


-- ------------------------------------------------------------
-- 4) A função que entrega a lista
-- ------------------------------------------------------------
-- ---------- por que função, e não política ----------
-- Mesma escolha da `estante_publica()`: quem vê a lista pode não ter
-- conta, e `anon` não tem `auth.uid()` para uma política comparar. A
-- função roda como o dono (`security definer`), acha a coleção pelo
-- token e devolve SÓ as colunas escritas abaixo.
--
-- ---------- o que ficou de fora, e por quê ----------
--   notes   anotação privada. É onde se escreve "parei porque enjoei" e
--           coisa bem mais pessoal. Foi tirada da `estante_publica()` em
--           correcoes-seguranca.sql, e não vai voltar por esta porta.
--
--   tags    a tela não desenha nenhuma. Tag é rótulo que a pessoa
--           escreveu para si mesma ("dropei", "presente do fulano"), e o
--           mesmo raciocínio do `notes` vale: o que a tela não mostra
--           não precisa sair do banco. Sai junto a `_arquivada`, que
--           anunciaria o que a linha de baixo já exclui.
--
--   link    idem — a tela não tem âncora para ele.
--
-- ---------- o que entrou e não está na estante_publica() ----------
--   tipo    a `estante_publica()` NÃO devolve esta coluna, e por isso a
--           estante pública mostra todo anime como mangá: `tipoDe()` cai
--           no padrão e escreve "CAP." embaixo de um episódio. O bloco 6
--           conserta lá; aqui já nasce certo.

drop function if exists public.colecao_publica(uuid);

create function public.colecao_publica(share uuid)
returns table (
  id uuid, name text, chapter numeric, status text,
  favorite boolean, rating numeric, cover_url text,
  last_chapter numeric, first_chapter numeric, tipo text,
  updated_at timestamptz, colecao text, dono text
)
language sql stable security definer set search_path to 'public'
as $function$
  select
    o.id, o.name, o.chapter, o.status, o.favorite,
    o.rating, o.cover_url, o.last_chapter, o.first_chapter,
    o.tipo, o.updated_at,
    c.nome as colecao,
    coalesce(u.raw_user_meta_data ->> 'display_name', 'Leitor') as dono
  from public.colecoes c
  join public.obras o
    on o.user_id = c.user_id and o.serie = c.nome
  join auth.users u on u.id = c.user_id
  where c.share_id = share
    and c.visibilidade = 'link'
    -- Arquivada não sai. A obra que a pessoa tirou da própria vista não
    -- pode aparecer no link que ela mandou para os outros.
    and not (o.tags @> array['_arquivada']::text[])
  -- A mesma ordem da pasta aberta na estante, para o link não mostrar
  -- uma sequência diferente da que o dono vê.
  order by o.name;
$function$;

-- ---------- a coleção que encolheu continua servindo ----------
-- Se sobrar UMA obra, a função devolve uma. O app não OFERECE publicar
-- coleção de menos de duas (lib/colecoes.js), mas matar um link que já
-- foi mandado para alguém, porque uma obra foi arquivada depois, seria
-- quebrar por conta própria o que a pessoa publicou de propósito.
--
-- Se a pasta for RENOMEADA, aí sim o link morre: nenhuma obra tem mais
-- aquele `serie`, o join não acha nada e a página diz "não encontrada".
-- Isso é falhar FECHADO, que é o único jeito aceitável de uma regra de
-- privacidade falhar — a coleção nova nasce privada, e não herda a
-- publicação da antiga.

-- Quem abre o link pode não ter conta: sem isto o `anon` perde o
-- direito de chamar a função e toda lista publicada quebra.
grant execute on function public.colecao_publica(uuid) to anon, authenticated;


-- ------------------------------------------------------------
-- 5) O evento `listou`
-- ------------------------------------------------------------
-- `atividades_tipo_check` já aceita `listou` desde o atividades.sql —
-- entrou lá para não pedir migração hoje. O que falta é o assunto: um
-- `listou` não é sobre uma obra, é sobre uma coleção, e `obra_id` não
-- serve.
--
-- ---------- por que uma COLUNA, e não `dados` ----------
-- O bloco 4 do atividades.sql proíbe copiar para `dados` aquilo que
-- outra tabela governa, e o argumento vale inteiro aqui: com o nome
-- dentro do JSON, despublicar a lista deixaria o nome vivo nos posts
-- antigos, fora do alcance da regra que deveria escondê-lo.
--
-- Coluna, então — e com chave estrangeira, que é o que dá a integridade
-- e o CASCADE de baixo.
--
-- ⚠️ O que NÃO dá para fazer, e é bom estar escrito: o feed não pode
-- juntar com `colecoes` para consultar a visibilidade. A RLS do bloco 2
-- é de DONO, e tem de ser, porque a linha carrega o `share_id` — para o
-- feed de um amigo, esta tabela simplesmente não existe.
--
-- Então despublicar APAGA os eventos `listou` daquela coleção, do lado
-- do app (services/colecaoService.js). É coerente com a casa:
-- `atividades` já não tem UPDATE de propósito, e o próprio arquivo diz
-- "quem se arrepende apaga". Despublicar é arrepender-se.
alter table public.atividades
  add column if not exists colecao text;

alter table public.atividades
  drop constraint if exists atividades_colecao_fkey,
  drop constraint if exists atividades_colecao_check;

-- ---------- CASCADE, e é o mesmo motivo do `obra_id` ----------
-- Apagar a coleção apaga os eventos sobre ela. O atividades.sql já
-- explica a ideia para as obras: um evento órfão vira "linha que anuncia
-- que existiu algo que a pessoa mandou apagar". Vale igual aqui.
--
-- A FK é composta, (user_id, colecao) contra a chave primária de
-- `colecoes`. Isso dá de graça a regra que, de outro jeito, viraria mais
-- uma cláusula na política de insert: não há como publicar um evento
-- sobre a coleção de outra pessoa, porque o `user_id` do evento é o
-- mesmo dos dois lados da chave.
--
-- Com o MATCH SIMPLE (o padrão), a chave composta NÃO é conferida quando
-- alguma coluna é nula — então os oito outros tipos de evento, que têm
-- `colecao` nulo, passam sem tocar em `colecoes`.
-- Sem `on update`: renomear a LINHA de `colecoes` que tem evento preso
-- passa a dar erro de chave estrangeira. É aceitável porque o app nunca
-- faz isso — publicar e despublicar mexem só em `visibilidade`, e
-- renomear a PASTA (que é editar `serie` nas obras) cria linha nova em
-- vez de mexer na antiga. Se um dia existir "renomear coleção" de
-- verdade, o certo é `on update cascade` aqui, não contornar no app.
alter table public.atividades
  add constraint atividades_colecao_fkey foreign key (user_id, colecao)
      references public.colecoes (user_id, nome) on delete cascade;

-- Os dois lados da bicondicional importam. `colecao` preenchido em
-- evento que não é `listou` seria um assunto que ninguém vai ler; e
-- `listou` sem coleção é uma linha de feed sem assunto nenhum — o feed
-- cairia no ramo padrão do `fraseDoFeed` e escreveria "mexeu em".
alter table public.atividades
  add constraint atividades_colecao_check
  check ((tipo = 'listou') = (colecao is not null));

-- ⚠️ Nenhuma política nova em `atividades`. A de insert já exige
-- `auth.uid() = user_id`, e a FK acima cuida do resto. As de select
-- (dono, amigos, seguidores) já cobrem a linha nova, porque quem pode
-- ver o evento não muda por ele ser sobre uma lista.


-- ------------------------------------------------------------
-- 6) De quebra: a estante pública mostrava todo anime como mangá
-- ------------------------------------------------------------
-- ESTE BLOCO É INDEPENDENTE do resto do arquivo — dá para apagar daqui
-- até o `grant` sem afetar as listas públicas.
--
-- `estante_publica()` devolve catorze colunas e `tipo` não é uma delas.
-- Como `tipoDe()` cai em mangá quando o campo falta (lib/helpers.js), a
-- estante aberta por link escreve "CAP." embaixo de um anime e conta
-- episódio junto com capítulo — exatamente o defeito que o
-- `somaPorUnidade` foi escrito para consertar, e que continua acontecendo
-- lá porque o dado nunca chega.
--
-- Esta versão é a mesma, com `tipo` no fim. `notes` continua fora.
--
-- Precisa de DROP: acrescentar coluna muda o tipo de retorno, e
-- "create or replace" recusa com "cannot change return type".
drop function if exists public.estante_publica(uuid);

create function public.estante_publica(share uuid)
returns table (
  id uuid, name text, link text, chapter numeric, status text,
  favorite boolean, rating numeric, cover_url text, tags text[],
  last_chapter numeric, first_chapter numeric, serie text,
  updated_at timestamptz, dono text, tipo text
)
language sql stable security definer set search_path to 'public'
as $function$
  select
    o.id, o.name, o.link, o.chapter, o.status, o.favorite,
    o.rating, o.cover_url, o.tags, o.last_chapter, o.first_chapter,
    o.serie, o.updated_at,
    coalesce(u.raw_user_meta_data ->> 'display_name', 'Leitor') as dono,
    o.tipo
  from public.perfis p
  join public.obras o on o.user_id = p.user_id
  join auth.users u on u.id = p.user_id
  where p.share_id = share and p.share_enabled = true
$function$;

grant execute on function public.estante_publica(uuid) to anon, authenticated;


-- ------------------------------------------------------------
-- 7) Relatório
-- ------------------------------------------------------------
select
  (select count(*) from information_schema.tables
    where table_schema = 'public' and table_name = 'colecoes')          as tabela_existe,
  (select count(*) from pg_constraint
    where conname in ('colecoes_pkey', 'colecoes_share_id_key',
                      'colecoes_visibilidade_check',
                      'colecoes_nome_nao_vazio',
                      'colecoes_user_id_fkey'))                         as constraints_colecoes,
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'colecoes')             as politicas_colecoes,
  (select relrowsecurity from pg_class
    where oid = 'public.colecoes'::regclass)                            as rls_ligada,
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'atividades'
      and column_name = 'colecao')                                      as coluna_colecao,
  (select count(*) from pg_constraint
    where conname in ('atividades_colecao_fkey',
                      'atividades_colecao_check'))                      as constraints_atividades,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'colecao_publica')       as funcao_existe,
  -- Confere as colunas que a função DEVOLVE, uma a uma, e não o texto do
  -- corpo dela. A primeira versão desta linha procurava "tags" no
  -- `pg_get_functiondef` inteiro e acusava um vazamento que não existia:
  -- `o.tags` aparece no filtro da arquivada, que é justamente o que
  -- protege. Procurar palavra em código é assim — acha o que não é.
  --
  -- Zero é o esperado: nenhuma das três colunas privadas sai daqui.
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    join lateral unnest(p.proargnames, p.proargmodes) as x(nome, modo) on true
    where n.nspname = 'public' and p.proname = 'colecao_publica'
      and x.modo = 't' and x.nome in ('notes', 'tags', 'link'))         as lista_com_dado_privado,
  -- A `estante_publica` devolve `tags` e `link` desde sempre (a tela
  -- delas é outra); o que ela não pode devolver é `notes`, tirado em
  -- correcoes-seguranca.sql.
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    join lateral unnest(p.proargnames, p.proargmodes) as x(nome, modo) on true
    where n.nspname = 'public' and p.proname = 'estante_publica'
      and x.modo = 't' and x.nome = 'notes')                            as estante_com_notes,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    join lateral unnest(p.proargnames, p.proargmodes) as x(nome, modo) on true
    where n.nspname = 'public' and p.proname = 'estante_publica'
      and x.modo = 't' and x.nome = 'tipo')                             as estante_com_tipo,
  -- começa em 0: nada é publicado para trás. Toda coleção que você já
  -- tem continua privada até você mandar publicar.
  (select count(*) from public.colecoes)                                as colecoes,
  (select count(*) from public.colecoes where visibilidade = 'link')    as publicadas;


-- Esperado: tabela_existe 1, constraints_colecoes 5, politicas_colecoes 4,
--           rls_ligada true, coluna_colecao 1, constraints_atividades 2,
--           funcao_existe 1, lista_com_dado_privado 0, estante_com_notes 0,
--           estante_com_tipo 1, colecoes 0, publicadas 0.
--
-- Repare que dois deles são esperados ZERO: são contagens de vazamento,
-- não de coisa feita.
--
-- Para desfazer tudo:
--   drop function if exists public.colecao_publica(uuid);
--   alter table public.atividades
--     drop constraint if exists atividades_colecao_fkey,
--     drop constraint if exists atividades_colecao_check;
--   alter table public.atividades drop column if exists colecao;
--   drop table if exists public.colecoes;
--   -- o bloco 6 se desfaz recriando a função sem `tipo`, como está em
--   -- supabase/correcoes-seguranca.sql
