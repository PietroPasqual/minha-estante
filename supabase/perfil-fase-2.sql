-- ============================================================
--  Fase 2 da personalização do perfil — as colunas e as travas
--
--  Só você roda, no editor SQL do painel. Uma colada só: este arquivo
--  NÃO apaga dado nenhum, ao contrário do `aparencia-perfil.sql`, que
--  precisava de duas por causa do passo que zerava título inválido.
--
--  Do terminal, se preferir:
--    psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/perfil-fase-2.sql
--
--  ---------- o que ele faz ----------
--  Acrescenta dez colunas a `perfis`, TODAS anuláveis, e nulo quer dizer
--  "como era antes". Quem abrir o site com o código de hoje não vê
--  diferença nenhuma: o app que usa estas colunas ainda não está no ar.
--
--  ---------- o que ele NÃO faz ----------
--  Não cria política de RLS nova em `perfis`. O update continua restrito
--  a `auth.uid() = user_id` pela política que já existe, e é ela que
--  impede a conta B de escrever no perfil de A. As travas daqui são
--  sobre o CONTEÚDO do que o dono grava no próprio perfil.
--
--  ---------- por que tanta trava no banco, e não só no JS ----------
--  Porque `perfis` é gravável pela API REST com a chave anon, que viaja
--  no bundle. Qualquer pessoa com a sessão dela monta um PATCH à mão. O
--  JavaScript decide o que é cômodo; o banco decide o que é possível.
--  Foi o mesmo raciocínio que pôs o CHECK no `titulo`.
--
--  ---------- roda duas vezes sem reclamar ----------
--  Todo `add column` é `if not exists`, todo `add constraint` vem depois
--  de um `drop constraint if exists`, e as funções são `create or
--  replace`. Rodar de novo é barulho, não estrago.
-- ============================================================


-- ------------------------------------------------------------
-- 0) Antes de mexer: o que já existe
-- ------------------------------------------------------------
-- O editor do painel mostra o resultado do ÚLTIMO comando e só dele
-- (descoberta paga pelo `previa-do-link.sql`). Então este select existe
-- para o caso de você rodar SÓ ele, colando até o fim desta seção: dá
-- para ver o antes sem executar nada. Rodando o arquivo inteiro, ele
-- some atrás do relatório da seção 10 — que mostra a mesma coisa, já
-- com as colunas criadas.
select
  count(*) filter (where column_name = 'banner_url')      as tem_banner,
  count(*) filter (where column_name = 'moldura')         as tem_moldura,
  count(*) filter (where column_name = 'insignias')       as tem_insignias,
  count(*) filter (where column_name = 'ordem_modulos')   as tem_ordem
from information_schema.columns
where table_schema = 'public' and table_name = 'perfis';


-- ------------------------------------------------------------
-- 1) As listas fechadas, como funções
-- ------------------------------------------------------------
-- Um CHECK não pode consultar outra tabela, e não deve conter uma lista
-- de 43 literais repetida em cada coluna que precise dela. Então cada
-- lista vira uma função `immutable`, e o CHECK chama a função.
--
-- `immutable` é obrigatório: o Postgres recusa CHECK com função volátil,
-- e recusa com razão — uma trava que muda de resposta não é trava.
--
-- ---------- o gêmeo em JavaScript ----------
-- Cada uma destas listas existe também no app, e os dois lados são
-- comparados por teste que LÊ ESTE ARQUIVO:
--
--   conquistas   app-react/src/lib/conquistas.js      (o campo `id`)
--   molduras     app-react/src/lib/molduras.js
--   modulos      app-react/src/features/perfil/modulos.js
--
-- O teste é `app-react/src/lib/listas-e-sql.test.js`. Divergir derruba o
-- build, que é o ponto: uma lista que existe em dois lugares e não é
-- conferida vira duas listas diferentes na primeira distração.


-- ---------- as 43 conquistas, por ID e não por nome ----------
-- O `perfis.titulo` continua guardando o NOME da conquista, e isso é
-- deliberado — ele está em produção, num CHECK, e é lido pelo `anon`
-- através da `aparencia_publica`. Migrá-lo exigiria mapear 43 nomes numa
-- tabela escrita à mão, e um mapeamento errado apaga o título de alguém
-- em silêncio.
--
-- As `insignias`, que nascem agora, usam ID. É o que uma renomeação não
-- quebra. O preço é o banco conhecer as duas listas por um tempo; está
-- registrado no item 29 do PENDENTE.md, com o caminho para unificar
-- depois — que fica FÁCIL justamente por os ids já existirem e estarem
-- testados.
create or replace function public.conquista_valida(id text)
returns boolean
language sql immutable parallel safe
set search_path = ''
as $$
  select id in (
    'primeira-pagina',
    'colecionador',
    'centenario',
    'devorador',
    'lendario',
    'fim-de-jornada',
    'maratonista',
    'coracao-dividido',
    'critico',
    'obra-prima',
    'velocista',
    'organizado',
    'biblioteca',
    'imortal',
    'ponto-final',
    'apaixonado',
    'escalada',
    'multimidia',
    'sem-preferencia',
    'cinefilo',
    'rato-de-biblioteca',
    'estante-ilustrada',
    'anotador',
    'arquivista',
    'meta-batida',
    'sociavel',
    'rede-formada',
    'boa-indicacao',
    'fila-cheia',
    'malabarista',
    'saga-sem-fim',
    'alem-do-horizonte',
    'segunda-temporada',
    'tudo-a-mao',
    'juri-exigente',
    'padrao-ouro',
    'taxonomista',
    'em-boa-companhia',
    'comunidade',
    'um-mes-de-estante',
    'um-ano-juntos',
    'precavido',
    'coruja'
  )
$$;

create or replace function public.moldura_valida(id text)
returns boolean
language sql immutable parallel safe
set search_path = ''
as $$
  select id in (
    'anel',
    'anel-duplo',
    'pontilhada',
    'tracejada',
    'serrilha',
    'brilho',
    'cantos',
    'chama',
    'orelhas',
    'sombra',
    'soneca',
    'arvore',
    'vampiro',
    'inverno'
  )
$$;

-- ---------- por que 'ocultos' está nesta lista ----------
-- Ele não é um bloco do perfil: é o MARCADOR que parte a
-- `ordem_modulos` em duas. O que vem antes dele aparece, nessa ordem; o
-- que vem depois a pessoa desligou.
--
-- A alternativa seria dizer "escondido é o que não está na lista", e ela
-- está errada pelo mesmo motivo explicado na seção 8: um módulo que
-- nasce depois de alguém salvar a ordem também não está na lista, e ele
-- tem de aparecer. Ausente é "sem opinião", não "não quero".
--
-- Custa um id a mais aqui e nada no resto: continua uma coluna, um CHECK
-- de repetição e um CHECK de id conhecido. O gêmeo em JavaScript é o
-- `OCULTOS` de app-react/src/features/perfil/modulos.js.
create or replace function public.modulo_valido(id text)
returns boolean
language sql immutable parallel safe
set search_path = ''
as $$
  select id in (
    'destaques',
    'streak',
    'titulo',
    'no-ar',
    'lendo-agora',
    'obra-da-vez',
    'stats-anime',
    'stats-manga',
    'diario',
    'favoritos',
    'amigos',
    'maratona',
    'lista-destaque',
    'depoimentos',
    'ocultos'
  )
$$;

-- ---------- o mesmo `array_sem_repetido`, agora para texto ----------
-- O de `uuid[]` nasceu no `aparencia-perfil.sql` e continua lá. Esta é a
-- irmã para `text[]`, e o comentário de lá vale inteiro aqui: um CHECK
-- NÃO pode conter subconsulta — o Postgres recusa com "cannot use
-- subquery in check constraint" —, e `cardinality(a) = count(distinct)`
-- precisa de uma. Dentro de uma função `immutable` ela é permitida.
create or replace function public.array_texto_sem_repetido(a text[])
returns boolean
language sql immutable parallel safe
set search_path = ''
as $$
  select a is null
      or cardinality(a) = (select count(distinct x) from pg_catalog.unnest(a) as x)
$$;

-- Todo elemento do array passa na função dada. Escrita uma vez porque
-- `insignias` e `ordem_modulos` fazem a mesma pergunta sobre listas
-- diferentes.
create or replace function public.array_texto_todos_validos(a text[], qual text)
returns boolean
language sql immutable parallel safe
set search_path = ''
as $$
  select a is null
      or not exists (
        select 1 from pg_catalog.unnest(a) as x
         where case qual
                 when 'conquista' then not public.conquista_valida(x)
                 when 'modulo'    then not public.modulo_valido(x)
                 else true
               end
      )
$$;

revoke execute on function public.conquista_valida(text)                    from public, anon;
revoke execute on function public.moldura_valida(text)                      from public, anon;
revoke execute on function public.modulo_valido(text)                       from public, anon;
revoke execute on function public.array_texto_sem_repetido(text[])          from public, anon;
revoke execute on function public.array_texto_todos_validos(text[], text)   from public, anon;
grant  execute on function public.conquista_valida(text)                    to authenticated;
grant  execute on function public.moldura_valida(text)                      to authenticated;
grant  execute on function public.modulo_valido(text)                       to authenticated;
grant  execute on function public.array_texto_sem_repetido(text[])          to authenticated;
grant  execute on function public.array_texto_todos_validos(text[], text)   to authenticated;


-- ------------------------------------------------------------
-- 2) O banner
-- ------------------------------------------------------------
-- ---------- por que a URL é travada ao bucket deste projeto ----------
-- Sem isso, `banner_url` é um campo de texto que QUALQUER pessoa com a
-- própria sessão aponta para qualquer endereço da internet — e esse
-- endereço passa a ser buscado pelo navegador de todo mundo que abre o
-- perfil. É rastreamento de IP de graça, e é o tipo de furo que só
-- aparece depois.
--
-- A trava é por prefixo, e o prefixo é o do Storage deste projeto. Se um
-- dia o domínio mudar (projeto novo, migração), este CHECK é o lugar que
-- avisa — em vez de o banner simplesmente parar de aparecer.
alter table public.perfis add column if not exists banner_url text;

alter table public.perfis drop constraint if exists perfis_banner_url_valida;
alter table public.perfis
  add constraint perfis_banner_url_valida
  check (
    banner_url is null
    or (
      length(banner_url) <= 500
      and banner_url ~ '^https://[a-z0-9-]+\.supabase\.co/storage/v1/object/public/banners/'
    )
  );


-- ------------------------------------------------------------
-- 3) A moldura do avatar
-- ------------------------------------------------------------
-- Só o id. Se ela está DISPONÍVEL para a pessoa é outra conversa, e é
-- decidida no app a cada desenho — o mesmo desenho do `tituloEmUso`:
-- o banco guarda a escolha, o direito de usá-la é recalculado.
--
-- E a razão de ser assim, e não uma trava: o requisito de algumas
-- molduras é a melhor sequência de leitura, que sai de `leituras` — uma
-- tabela que só o dono lê. Um CHECK que dependesse dela não poderia ser
-- `immutable`, e ainda mudaria de resposta com o tempo.
alter table public.perfis add column if not exists moldura text;

alter table public.perfis drop constraint if exists perfis_moldura_valida;
alter table public.perfis
  add constraint perfis_moldura_valida
  check (moldura is null or public.moldura_valida(moldura));


-- ---------- 3.1) a cor da moldura, quando ela não é a do perfil ----------
-- A `cor_destaque` pinta o app inteiro de quem visita: rail, cabeçalho,
-- barra de baixo, barras de progresso. A moldura é outra coisa — ela é
-- um enfeite em volta de UMA foto —, e o dono pediu para poder escolher
-- as duas separado.
--
-- Nula quer dizer "a mesma do perfil", que é como era antes desta
-- coluna. Ninguém é obrigado a escolher duas vezes.
--
-- A lista é a MESMA da `cor_destaque`, e por isso está escrita igual:
-- são as catorze cores medidas do `paletaPerfil.js`, todas com contraste
-- conferido nos dois temas. Um seletor livre aqui entregaria cinza
-- sobre cinza no primeiro dia.
alter table public.perfis add column if not exists moldura_cor text;

alter table public.perfis drop constraint if exists perfis_moldura_cor_valida;
alter table public.perfis
  add constraint perfis_moldura_cor_valida
  check (moldura_cor is null or moldura_cor in (
    'carmim', 'terracota', 'ambar', 'oliva', 'floresta', 'jade',
    'oceano', 'anil', 'violeta', 'ameixa', 'orquidea', 'vinho',
    'preto', 'branco'
  ));


-- ------------------------------------------------------------
-- 4) As insígnias
-- ------------------------------------------------------------
-- Até três, sem repetidas, cada uma o id de uma conquista que existe.
-- "Que existe", e não "que a pessoa ganhou", pelo mesmo motivo do
-- título: conferir o ganho exigiria reescrever em SQL as 43 regras de
-- `lib/conquistas.js` — sequência, hora da leitura, grupos, amigos,
-- metas —, uma segunda implementação das estatísticas que vai divergir
-- da primeira.
--
-- O risco que sobra é alguém se atribuir uma insígnia não ganha, sempre
-- dentro da lista fechada. O que NÃO dá é escrever texto livre e exibi-lo
-- na tela de quem nunca pediu para ver, que era o furo de verdade.
alter table public.perfis add column if not exists insignias text[];

alter table public.perfis drop constraint if exists perfis_insignias_ate_3;
alter table public.perfis drop constraint if exists perfis_insignias_sem_repetido;
alter table public.perfis drop constraint if exists perfis_insignias_validas;
alter table public.perfis
  add constraint perfis_insignias_ate_3
    check (insignias is null or cardinality(insignias) <= 3),
  add constraint perfis_insignias_sem_repetido
    check (public.array_texto_sem_repetido(insignias)),
  add constraint perfis_insignias_validas
    check (public.array_texto_todos_validos(insignias, 'conquista'));


-- ------------------------------------------------------------
-- 5) O status
-- ------------------------------------------------------------
-- ---------- "1 grafema" não existe no Postgres ----------
-- Ele não tem segmentação de grafema: `length('👨‍👩‍👧')` devolve 5, e
-- `length('🇧🇷')` devolve 2, porque os dois são vários code points
-- costurados por ZWJ ou por par de indicadores regionais. Um
-- `length(...) = 1` recusaria emoji legítimo.
--
-- Então a trava daqui é por BYTES e por classe: nada de letra, número
-- ou espaço — o que barra "texto disfarçado de emoji" sem precisar
-- entender emoji — e um teto de tamanho. A regra de "exatamente um
-- grafema" mora no app, com `Intl.Segmenter`, e a assimetria é
-- consciente: o banco barra o abuso, o app cuida do capricho.
--
-- ---------- o teto de 48 bytes foi MEDIDO, e a primeira tentativa
-- ---------- estava errada
-- Escrevi 16 por estimativa, e o Postgres descartável recusou 👨‍👩‍👧 —
-- um emoji legítimo. Os números reais, medidos com `octet_length`:
--
--     📖                 4 bytes    1 code point
--     👍🏾                 8           2
--     🇧🇷                 8           2
--     🏳️‍🌈                14           4
--     🧑🏽‍🚀                15           4
--     👨‍👩‍👧               18           5
--     👨‍👩‍👧‍👦              25           7
--     👩🏻‍❤️‍💋‍👨🏿             35          10
--
-- 48 passa folgado do pior caso comum (35) e continua sendo um campo
-- minúsculo. Não é "um grafema" — nada em SQL é —, é um limite que faz
-- o abuso caber numa linha de interface.
alter table public.perfis add column if not exists status_emoji text;
alter table public.perfis add column if not exists status_texto text;
alter table public.perfis add column if not exists status_expira_em timestamptz;

alter table public.perfis drop constraint if exists perfis_status_emoji_valido;
alter table public.perfis drop constraint if exists perfis_status_texto_valido;
alter table public.perfis drop constraint if exists perfis_status_tem_prazo;
alter table public.perfis drop constraint if exists perfis_status_prazo_curto;
alter table public.perfis
  add constraint perfis_status_emoji_valido
    check (
      status_emoji is null
      or (
        octet_length(status_emoji) between 1 and 48
        and status_emoji !~ '[[:alnum:][:space:]]'
      )
    ),
  -- Sem quebra de linha: o status é UMA linha ao lado do nome, e um
  -- `\n` no meio dele empurra o layout de toda tela que o mostrar.
  add constraint perfis_status_texto_valido
    check (
      status_texto is null
      or (length(status_texto) between 1 and 60 and status_texto !~ '[\n\r]')
    ),
  -- ---------- o CHECK de prazo obrigatório CAIU, e é decisão ----------
  -- Ele existia com este argumento: "status sem prazo seria status para
  -- sempre, e para sempre é justamente o que ele não é — a expiração é a
  -- razão de a coluna existir separada da bio".
  --
  -- O argumento continua verdadeiro no desenho e perdeu para o uso: o
  -- dono pediu "para sempre" na primeira vez que usou o recurso. Agora
  -- `status_expira_em` nulo quer dizer "não expira", e quem lê sabe
  -- disso nos dois lados — o `case` da `aparencia_publica` e o
  -- `statusEmUso` do app.
  --
  -- A linha do `drop constraint if exists` logo acima é o que TIRA a
  -- trava de quem já rodou a versão antiga deste arquivo.
  --
  -- Sete dias, contados na GRAVAÇÃO. Não é um CHECK sobre `now()` — isso
  -- tornaria a linha inválida com o passar do tempo, e um `update` em
  -- qualquer OUTRA coluna do perfil passaria a falhar por causa de um
  -- status vencido. O CHECK olha a distância, e quem já venceu
  -- simplesmente não é devolvido pela leitura (seção 8).
  add constraint perfis_status_prazo_curto
    check (
      status_expira_em is null
      or status_expira_em <= now() + interval '7 days'
    );


-- ------------------------------------------------------------
-- 6) As obras escolhidas: "Lendo agora" e "Obra da vez"
-- ------------------------------------------------------------
-- ---------- FK com `on delete set null`, e não gatilho ----------
-- O enunciado pedia um gatilho para "apagar a obra zera a coluna". Uma
-- chave estrangeira faz isso nativamente, e é melhor por dois motivos:
-- apagar obra é operação comum e às vezes em lote (importação, limpeza),
-- e um gatilho `after delete` custa por LINHA; e a FK ainda garante que
-- o uuid aponta para uma obra que existe, o que nenhum gatilho de
-- exclusão garantiria.
--
-- O que a FK NÃO garante é que a obra seja DO DONO do perfil — e sem
-- isso alguém poderia pôr no próprio perfil o uuid da obra de outra
-- pessoa. Disso cuida o gatilho da seção 7.1, que roda em `perfis`
-- (raro) e não em `obras` (constante).
--
-- Ele foi escrito na Etapa 6, e até lá esta frase prometia um gatilho
-- que não existia. Fica registrado porque é o tipo de furo que só
-- aparece quando alguém vai conferir: um comentário afirmando uma trava
-- é lido como a trava.
alter table public.perfis add column if not exists lendo_agora uuid;
alter table public.perfis add column if not exists obra_da_vez uuid;

alter table public.perfis drop constraint if exists perfis_lendo_agora_fkey;
alter table public.perfis drop constraint if exists perfis_obra_da_vez_fkey;
alter table public.perfis
  add constraint perfis_lendo_agora_fkey
    foreign key (lendo_agora) references public.obras(id) on delete set null,
  add constraint perfis_obra_da_vez_fkey
    foreign key (obra_da_vez) references public.obras(id) on delete set null;

-- Sem estes índices, o `on delete set null` faz varredura em `perfis` a
-- cada obra apagada. São duas colunas quase sempre nulas, então o índice
-- parcial é minúsculo.
create index if not exists perfis_lendo_agora_idx
  on public.perfis (lendo_agora) where lendo_agora is not null;
create index if not exists perfis_obra_da_vez_idx
  on public.perfis (obra_da_vez) where obra_da_vez is not null;


-- ------------------------------------------------------------
-- 7) A lista em destaque
-- ------------------------------------------------------------
-- ---------- a chave é o `share_id`, e não o par (dono, nome) ----------
-- A primária de `colecoes` é `(user_id, nome)` — o NOME faz parte da
-- chave. Guardá-lo aqui criaria uma referência que muda quando a lista
-- muda de nome. O `share_id` é `unique` e não muda nunca: `publicar`
-- usa `upsert` sem ele no payload justamente para o endereço antigo
-- continuar valendo.
--
-- ---------- o que acontece em cada caso, e é diferente ----------
--   renomear a pasta   a linha de `colecoes` NÃO acompanha; ela fica
--                      órfã (é o que o ListasOrfasCard limpa). O
--                      `share_id` sobrevive e o destaque continua
--                      apontando — para uma lista que ficou VAZIA,
--                      porque as obras entram por `o.serie = c.nome`
--   despublicar        a linha continua viva, `visibilidade` volta a
--                      'privada'. O destaque continua apontando, e é a
--                      LEITURA que precisa esconder
--   apagar a linha     `on delete set null` zera o destaque aqui
--
-- Por isso a trava de escrita não basta, e não se finge que basta: ela
-- garante "era sua e era pública QUANDO você escolheu". A conferência
-- de que ainda é pública mora na leitura, e o dono recebe um aviso em
-- vez de um sumiço silencioso.
alter table public.perfis add column if not exists lista_destaque uuid;

alter table public.perfis drop constraint if exists perfis_lista_destaque_fkey;
alter table public.perfis
  add constraint perfis_lista_destaque_fkey
    foreign key (lista_destaque) references public.colecoes(share_id) on delete set null;

create index if not exists perfis_lista_destaque_idx
  on public.perfis (lista_destaque) where lista_destaque is not null;


-- ---------- 7.1) e o gatilho que a seção 6 prometeu ----------
-- A seção 6 diz, sobre as duas obras escolhidas: "o que a FK NÃO garante
-- é que a obra seja DO DONO do perfil — disso cuida o gatilho da seção
-- 7". O gatilho não existia. Escrito agora, e com a lista em destaque
-- junto, porque a pergunta é a mesma nas três colunas: *isto é seu?*
--
-- ---------- por que um CHECK não serve ----------
-- CHECK não pode consultar outra tabela. A pergunta é sobre `obras` e
-- `colecoes`, então ou é FK (que só sabe se a linha EXISTE) ou é
-- gatilho. As duas coisas somadas é o que fecha: a FK garante que o uuid
-- aponta para algo, o gatilho garante que esse algo é seu.
--
-- ---------- `security definer`, e é deliberado ----------
-- Sem ele o gatilho enxerga `obras` pela RLS de quem escreve — e uma
-- obra de outra pessoa simplesmente não apareceria, o que por acaso dá a
-- resposta certa pelo motivo errado. No dia em que uma política mudasse,
-- a trava afrouxaria em silêncio. Definer + comparação explícita de
-- `user_id` diz o que se quer dizer.
--
-- ---------- o que ele NÃO trava ----------
-- Despublicar a lista DEPOIS de escolhê-la. Está escrito na seção 7: a
-- trava de escrita garante "era sua e era pública quando você escolheu",
-- e a conferência de que ainda é pública mora na leitura, porque só lá
-- dá para avisar o dono em vez de sumir em silêncio.
create or replace function public.perfis_escolhas_sao_suas()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Só pergunta ao banco quando a coluna MUDOU: `perfis` leva update a
  -- cada troca de avatar, de bio ou de aviso, e três consultas em cada
  -- uma seriam três consultas para nada.
  if new.lendo_agora is not null
     and (tg_op = 'INSERT' or new.lendo_agora is distinct from old.lendo_agora)
     and not exists (
       select 1 from public.obras o
        where o.id = new.lendo_agora and o.user_id = new.user_id
     ) then
    raise exception 'lendo_agora precisa ser uma obra sua'
      using errcode = 'check_violation';
  end if;

  if new.obra_da_vez is not null
     and (tg_op = 'INSERT' or new.obra_da_vez is distinct from old.obra_da_vez)
     and not exists (
       select 1 from public.obras o
        where o.id = new.obra_da_vez and o.user_id = new.user_id
     ) then
    raise exception 'obra_da_vez precisa ser uma obra sua'
      using errcode = 'check_violation';
  end if;

  if new.lista_destaque is not null
     and (tg_op = 'INSERT' or new.lista_destaque is distinct from old.lista_destaque)
     and not exists (
       select 1 from public.colecoes c
        where c.share_id = new.lista_destaque
          and c.user_id = new.user_id
          and c.visibilidade = 'link'
     ) then
    raise exception 'lista_destaque precisa ser uma lista sua e publicada por link'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

revoke execute on function public.perfis_escolhas_sao_suas() from public, anon;

drop trigger if exists perfis_escolhas_sao_suas on public.perfis;
create trigger perfis_escolhas_sao_suas
  before insert or update on public.perfis
  for each row execute function public.perfis_escolhas_sao_suas();


-- ------------------------------------------------------------
-- 8) A ordem dos módulos
-- ------------------------------------------------------------
-- Uma lista só, com os ids das duas famílias misturados. Quem separa é o
-- app, que sabe a que família cada id pertence — e é ele que impede
-- arrastar um módulo de identidade para dentro do acervo.
--
-- O banco confere o que é objetivo: nada repetido, e todo id conhecido.
--
-- ---------- o que fazer com id que FALTA na lista ----------
-- Nada, e é decisão: um módulo que nasce depois de alguém salvar a
-- ordem não aparece aqui, e o app o coloca no fim da família dele.
-- Exigir a lista completa faria a gravação de hoje quebrar no dia em
-- que um módulo novo entrasse — e quebraria para quem mais usou o
-- recurso.
--
-- ---------- e como se diz "escondido", então ----------
-- Com o id 'ocultos', que a seção 1 acrescentou à lista fechada e que
-- não é módulo nenhum: é a divisa. O que vem DEPOIS dele no array está
-- desligado.
--
--   {destaques,streak,ocultos,no-ar}
--    └── aparecem, nesta ordem ──┘  └ desligado ┘
--
-- O `array_texto_sem_repetido` continua valendo inteiro: a divisa é um
-- elemento como outro qualquer, então ela aparece no máximo uma vez.
alter table public.perfis add column if not exists ordem_modulos text[];

alter table public.perfis drop constraint if exists perfis_ordem_sem_repetido;
alter table public.perfis drop constraint if exists perfis_ordem_valida;
alter table public.perfis
  add constraint perfis_ordem_sem_repetido
    check (public.array_texto_sem_repetido(ordem_modulos)),
  add constraint perfis_ordem_valida
    check (public.array_texto_todos_validos(ordem_modulos, 'modulo'));


-- ------------------------------------------------------------
-- 9) O relatório
-- ------------------------------------------------------------
-- Último de propósito: o editor do painel mostra o resultado do último
-- comando e só dele, então é este que você vai ver depois do Run.
select
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'perfis'
      and column_name in ('banner_url','moldura','insignias','status_emoji',
                          'status_texto','status_expira_em','lendo_agora',
                          'obra_da_vez','lista_destaque','ordem_modulos'))
    || ' de 10'                                            as colunas_criadas,
  (select count(*) from pg_constraint
    where conrelid = 'public.perfis'::regclass
      and conname like 'perfis_%'
      and conname ~ 'banner|moldura|insignias|status|ordem')
    || ' travas'                                           as checks,
  (select count(*) from pg_constraint
    where conrelid = 'public.perfis'::regclass and contype = 'f'
      and conname in ('perfis_lendo_agora_fkey','perfis_obra_da_vez_fkey',
                      'perfis_lista_destaque_fkey'))
    || ' de 3'                                             as chaves_estrangeiras,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('conquista_valida','moldura_valida','modulo_valido',
                        'array_texto_sem_repetido','array_texto_todos_validos'))
    || ' de 5'                                             as funcoes,
  (select count(*) from pg_trigger
    where tgrelid = 'public.perfis'::regclass
      and tgname = 'perfis_escolhas_sao_suas')
    || ' de 1'                                             as gatilho,
  (select count(*) from public.perfis where moldura is not null)      as ja_tem_moldura,
  (select public.modulo_valido('ocultos'))                            as aceita_ocultos,
  (select public.moldura_valida('orelhas') and public.moldura_valida('sombra'))
                                                                      as molduras_novas,
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'perfis'
      and column_name = 'moldura_cor') = 1                            as tem_moldura_cor,
  (select not exists (select 1 from pg_constraint
    where conrelid = 'public.perfis'::regclass
      and conname = 'perfis_status_tem_prazo'))                       as status_pode_ser_eterno,
  (select count(*) from public.perfis where insignias is not null)    as ja_tem_insignia,
  (select count(*) from public.perfis where ordem_modulos is not null) as ja_ordenou;
