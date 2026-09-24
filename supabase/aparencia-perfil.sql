-- ============================================================
--  A aparência da estante, escolhida por quem é dono dela
--
--  PARA REVISAR E RODAR no editor SQL do painel. Depende do
--  `titulo-perfil.sql` (que criou `perfis.titulo`) e do
--  `share-em-tabela-propria.sql` (que levou o token para `perfis_share`).
--
--  ---------- o que muda de ideia aqui ----------
--  Até hoje o perfil era igual para todo mundo, e o título escolhido em
--  Perfil › Título só aparecia para o próprio dono, no cabeçalho. A
--  partir daqui a pessoa escolhe UMA cor de destaque e ATÉ QUATRO obras
--  em vitrine, e essa escolha é o que qualquer visitante vê na estante e
--  no perfil dela — amigo, seguidor, quem chegou pela busca ou pelo
--  link público. O app de quem visita não muda: a escolha vale dentro
--  do perfil de quem a fez, e em lugar nenhum além dele.
--
--  ---------- e por que o título vem junto, se ele já existia ----------
--  Porque ele deixa de ser privado NESTA mesma entrega, e isso muda o
--  que o banco precisa garantir. Ver a seção 1.
--
--  ---------- como rodar, e por que em DUAS coladas ----------
--  O editor do painel mostra o resultado do ÚLTIMO comando, e só dele —
--  está escrito no `previa-do-link.sql`, que pagou para descobrir. Colar
--  este arquivo inteiro de uma vez faria o `select` da seção 1.1, que
--  existe para você ver o que vai ser apagado, sumir atrás do relatório
--  da seção 6. O aviso viria depois do estrago.
--
--  Então:
--
--    1ª colada — só a SEÇÃO 1.1, que é o bloco entre as duas linhas
--                `=== CORTE ===` logo abaixo dela. Ela só LÊ, e o
--                resultado diz quantos perfis vão perder o título.
--                Se o número surpreender, pare aqui.
--
--    2ª colada — o arquivo inteiro (a 1.1 de novo não faz mal: ela lê).
--
--  Quem colar tudo de uma vez mesmo assim não fica sem a informação: a
--  1.2 avisa por `raise notice` quantas linhas zerou, e a notice aparece
--  no painel do lado do resultado. Ela só chega DEPOIS, e é por isso que
--  a primeira colada existe.
--
--  Pode rodar mais de uma vez: é idempotente.
-- ============================================================


-- ------------------------------------------------------------
-- 1) O título passa a ser público, e por isso precisa de trava
-- ------------------------------------------------------------
--  ---------- o que estava de pé, e por que bastava ----------
--  `perfis.titulo` guarda o NOME da conquista, e o banco só conferia o
--  tamanho (40 caracteres, no `titulo-perfil.sql`). Quem valida a lista
--  é o `lib/titulos.js`, no navegador do dono. Enquanto o selo só
--  aparecia para quem o escolheu, um texto inventado só enganava a
--  própria pessoa.
--
--  ---------- por que deixou de bastar ----------
--  A chave anon está no bundle, e `perfis` aceita update de quem tem a
--  sessão. Com o título aparecendo em cada card do feed de OUTRAS
--  pessoas, qualquer um poderia gravar o que quisesse pela API e exibir
--  isso na tela de quem nunca pediu para ver. Validação no cliente não
--  é validação: é conveniência.
--
--  ---------- o que este CHECK NÃO garante ----------
--  Que a pessoa DESBLOQUEOU a conquista. Conferir isso no banco exigiria
--  recalcular em SQL as 43 regras de `lib/conquistas.js` — sequência,
--  hora da leitura, grupos, amigos, metas — ou seja, uma segunda
--  implementação das estatísticas, que vai divergir da primeira no dia
--  em que alguém mexer numa das duas. Fica para depois, e o risco está
--  nomeado: dá para se atribuir um título que não se ganhou. O que NÃO
--  dá mais é escrever texto livre no nome de quem quer que seja — que
--  era o furo de verdade.
--
--  O dono continua sendo cobrado no lugar certo: o `tituloEmUso`
--  recalcula as conquistas a cada desenho e cai no padrão quando o
--  título não vale mais.

-- ---------- 1.1 conte ANTES de gravar ----------
-- Este `select` não muda nada. Ele existe para você ver quantas linhas
-- a limpeza da 1.2 vai zerar, e quais — no estilo do passo 1 do
-- `finalizadas-no-fim.sql`. Se o número surpreender, pare aqui.
--
-- ============================ CORTE ============================
-- É ESTE o bloco da primeira colada (ver "como rodar", no cabeçalho).
select
  count(*)                                             as perfis_com_titulo_invalido,
  coalesce(string_agg(distinct titulo, ' | '), '—')    as titulos_que_serao_apagados
from public.perfis
where titulo is not null
  and titulo not in (
    'Primeira página',
    'Colecionador',
    'Centenário',
    'Devorador',
    'Lendário',
    'Fim de jornada',
    'Maratonista',
    'Coração dividido',
    'Crítico',
    'Obra-prima',
    'Velocista',
    'Organizado',
    'Biblioteca',
    'Imortal',
    'Ponto final',
    'Apaixonado',
    'Escalada',
    'Multimídia',
    'Sem preferência',
    'Cinéfilo',
    'Rato de biblioteca',
    'Estante ilustrada',
    'Anotador',
    'Arquivista',
    'Meta batida',
    'Sociável',
    'Rede formada',
    'Boa indicação',
    'Fila cheia',
    'Malabarista',
    'Saga sem fim',
    'Além do horizonte',
    'Segunda temporada',
    'Tudo à mão',
    'Júri exigente',
    'Padrão ouro',
    'Taxonomista',
    'Em boa companhia',
    'Comunidade',
    'Um mês de estante',
    'Um ano juntos',
    'Precavido',
    'Coruja'
  );
-- ========================== FIM DO CORTE ==========================

-- ---------- 1.2 os títulos antigos fora da lista viram nulo ----------
-- Nulo é o padrão ("Leitor"), então ninguém fica sem selo: fica com o
-- de sempre. Sem esta limpeza o `add constraint` da 1.3 falharia na
-- primeira linha fora da lista, e o arquivo inteiro pararia no meio.
-- ---------- e por que um `do`, para um `update` de uma linha ----------
-- Pelo `raise notice`. Um `update` solto devolve "UPDATE 3" no lugar
-- onde o painel mostra só o ÚLTIMO comando — ou seja, em lugar nenhum,
-- para quem colou o arquivo inteiro. A notice sobrevive a isso: ela sai
-- no log do painel, ao lado do resultado, e diz o que foi apagado mesmo
-- quando o `select` da 1.1 ficou escondido atrás do relatório da 6.
do $$
declare apagados integer;
begin
update public.perfis
   set titulo = null
 where titulo is not null
   and titulo not in (
    'Primeira página',
    'Colecionador',
    'Centenário',
    'Devorador',
    'Lendário',
    'Fim de jornada',
    'Maratonista',
    'Coração dividido',
    'Crítico',
    'Obra-prima',
    'Velocista',
    'Organizado',
    'Biblioteca',
    'Imortal',
    'Ponto final',
    'Apaixonado',
    'Escalada',
    'Multimídia',
    'Sem preferência',
    'Cinéfilo',
    'Rato de biblioteca',
    'Estante ilustrada',
    'Anotador',
    'Arquivista',
    'Meta batida',
    'Sociável',
    'Rede formada',
    'Boa indicação',
    'Fila cheia',
    'Malabarista',
    'Saga sem fim',
    'Além do horizonte',
    'Segunda temporada',
    'Tudo à mão',
    'Júri exigente',
    'Padrão ouro',
    'Taxonomista',
    'Em boa companhia',
    'Comunidade',
    'Um mês de estante',
    'Um ano juntos',
    'Precavido',
    'Coruja'
   );
  get diagnostics apagados = row_count;
  if apagados > 0 then
    raise notice 'titulo: % perfil(is) tinham um titulo fora da lista de conquistas e voltaram ao padrao Leitor', apagados;
  else
    raise notice 'titulo: nenhum perfil tinha titulo fora da lista — nada foi apagado';
  end if;
end $$;

-- ---------- 1.3 a trava ----------
-- A lista é a MESMA de `CONQUISTAS`, em `app-react/src/lib/conquistas.js`,
-- e não deve divergir dela: o `paleta-e-sql.test.js` lê este arquivo e
-- compara as duas. Renomear uma conquista sem mexer aqui quebra o teste,
-- e não a produção.
--
-- O limite de tamanho do `titulo-perfil.sql` continua de pé e não é
-- tocado: ele é redundante agora, mas remover constraint que já protege
-- é trabalho com risco e sem ganho.
alter table public.perfis
  drop constraint if exists perfis_titulo_valido;

alter table public.perfis
  add constraint perfis_titulo_valido
  check (titulo is null or titulo in (
    'Primeira página',
    'Colecionador',
    'Centenário',
    'Devorador',
    'Lendário',
    'Fim de jornada',
    'Maratonista',
    'Coração dividido',
    'Crítico',
    'Obra-prima',
    'Velocista',
    'Organizado',
    'Biblioteca',
    'Imortal',
    'Ponto final',
    'Apaixonado',
    'Escalada',
    'Multimídia',
    'Sem preferência',
    'Cinéfilo',
    'Rato de biblioteca',
    'Estante ilustrada',
    'Anotador',
    'Arquivista',
    'Meta batida',
    'Sociável',
    'Rede formada',
    'Boa indicação',
    'Fila cheia',
    'Malabarista',
    'Saga sem fim',
    'Além do horizonte',
    'Segunda temporada',
    'Tudo à mão',
    'Júri exigente',
    'Padrão ouro',
    'Taxonomista',
    'Em boa companhia',
    'Comunidade',
    'Um mês de estante',
    'Um ano juntos',
    'Precavido',
    'Coruja'
  ));


-- ------------------------------------------------------------
-- 2) A cor de destaque
-- ------------------------------------------------------------
-- ---------- o que vai para cá é o ID, nunca o hex ----------
-- `ameixa`, e não `#991AA2`. Assim ajustar um tom (ou trocar a paleta
-- inteira) é editar `app-react/src/lib/paletaPerfil.js`, e não migrar a
-- linha de todo mundo. E o CHECK consegue ser uma lista fechada, o que
-- com hex seria impossível — texto livre de cor é como se grava cinza
-- sobre cinza, ou como se descobre que `--destaque` aceita
-- `url(...)`.
--
-- Nulo é o padrão e quer dizer "como é hoje": o app usa o vermelho de
-- sempre.
--
-- Cada cor tem duas variações, clara e escura, e as duas moram no
-- `paletaPerfil.js`. O banco não sabe disso nem precisa: o dono escolhe
-- QUAL cor, e o tema de quem está olhando decide QUAL VARIAÇÃO aparece.
alter table public.perfis
  add column if not exists cor_destaque text;

alter table public.perfis
  drop constraint if exists perfis_cor_destaque_valida;

alter table public.perfis
  add constraint perfis_cor_destaque_valida
  check (cor_destaque is null or cor_destaque in (
    'carmim', 'terracota', 'ambar', 'oliva', 'floresta', 'jade',
    'oceano', 'anil', 'violeta', 'ameixa', 'orquidea', 'vinho',
    'preto', 'branco'
  ));


-- ------------------------------------------------------------
-- 3) As obras em destaque
-- ------------------------------------------------------------
-- Até quatro obras favoritas, na ordem que a pessoa escolheu, em capas
-- grandes logo abaixo do nome — a ideia dos quatro favoritos do
-- Letterboxd.
--
-- ---------- por que um array, e não uma tabela ----------
-- A ORDEM é metade do recurso, e num array ela é o próprio dado. Numa
-- tabela seria uma coluna `posicao` mais uma chave única, uma RLS
-- própria e uma consulta a mais em CADA uma das três telas que mostram
-- perfil (a do amigo, a da estante e a do link) — para ler no máximo
-- quatro uuid que já poderiam ter vindo junto da linha do perfil.
--
-- ---------- e a integridade, quando a obra é apagada? ----------
-- Não há chave estrangeira, e é decisão. O id pendurado JÁ é tratado
-- como "não mostrar": cada tela resolve estes uuid contra a lista de
-- obras que ela baixou, e o que não está na lista simplesmente não
-- aparece — os outros mantêm a ordem. É o mesmo caminho da obra
-- desfavoritada, da arquivada e da que o visitante não pode ver, e é o
-- comportamento que a tela quer nos quatro casos.
--
-- Uma FK com `on delete set null` zeraria a vitrine inteira quando UMA
-- obra fosse apagada, que é pior; e `on delete cascade` não existe para
-- elemento de array.
--
-- Vale dizer o que o array NÃO garante: que os uuid são obras DESTA
-- pessoa. Alguém escrevendo direto na API pode pôr o id da obra de
-- outro — e não ganha nada com isso, porque a tela resolve o id contra
-- a estante do dono e o id de fora não resolve. Fica registrado.
alter table public.perfis
  add column if not exists destaques uuid[];

alter table public.perfis
  drop constraint if exists perfis_destaques_limite;

-- Quatro é o limite do desenho: quatro capas cabem numa linha de 360px
-- sem rolagem horizontal. É por isso que o número mora aqui também, e
-- não só no JavaScript — a coluna é gravável pela API.
alter table public.perfis
  add constraint perfis_destaques_limite
  check (destaques is null or cardinality(destaques) <= 4);

alter table public.perfis
  drop constraint if exists perfis_destaques_sem_repetido;

-- ---------- a mesma obra duas vezes é sempre engano ----------
-- E custa caro: ela gastaria dois dos quatro lugares da vitrine.
--
-- ---------- por que uma função, para uma conta de uma linha ----------
-- A forma óbvia é `cardinality(destaques) = (select count(distinct x)
-- from unnest(destaques) x)`, e o Postgres a recusa: "cannot use
-- subquery in check constraint". A regra vale para a expressão do
-- CHECK, não para o corpo de uma função que ele chama — então a
-- subconsulta desce um nível e a constraint fica legível.
--
-- `immutable` não é enfeite: sem isso o CHECK nem é aceito. E ela não
-- lê tabela nenhuma, só o array que recebe — por isso o `search_path`
-- vazio com o `unnest` qualificado não custa nada e fecha a porta que
-- toda função deste repositório fecha.
create or replace function public.array_sem_repetido(a uuid[])
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select a is null
      or cardinality(a) = (select count(distinct x) from pg_catalog.unnest(a) as x)
$$;

-- ---------- e aqui o `revoke` é o contrário do de sempre ----------
-- Nos outros arquivos ele tira o `anon` de funções que LEEM dado. Esta
-- não lê nada, e quem a executa é quem grava a linha: tirar o EXECUTE
-- do `authenticated` faria todo update de perfil falhar. Então o
-- `anon` sai (ele não escreve em `perfis`) e o `authenticated` fica.
revoke execute on function public.array_sem_repetido(uuid[]) from public, anon;
grant  execute on function public.array_sem_repetido(uuid[]) to authenticated;

alter table public.perfis
  add constraint perfis_destaques_sem_repetido
  check (public.array_sem_repetido(destaques));


-- ------------------------------------------------------------
-- 4) E as políticas?
-- ------------------------------------------------------------
-- Nenhuma mudança necessária, e vale explicar por quê nos dois sentidos.
--
-- ESCREVER: `perfis` tem update restrito a `auth.uid() = user_id`, e
-- coluna nova entra sob a mesma política. Ninguém edita a cor nem a
-- vitrine de outra pessoa.
--
-- LER: as três políticas de select que alcançam terceiros
-- ("perfil publico e publico", "seguidores veem o perfil",
-- "envolvidos em amizade veem nome" — ver `bloqueio.sql`) já decidem
-- QUEM enxerga a linha, e as três passam pelo `ha_bloqueio`. As colunas
-- novas entram sob elas sem exceção: quem não pode ver o perfil não
-- recebe a aparência dele, e quem bloqueou também não. A personalização
-- não move a fronteira de quem vê — ela só muda o que aparece para quem
-- já podia ver.
--
-- Confira você mesmo, se quiser:
--   select policyname, cmd, qual
--     from pg_policies
--    where schemaname = 'public' and tablename = 'perfis';


-- ------------------------------------------------------------
-- 5) A aparência pelo link público
-- ------------------------------------------------------------
-- ---------- por que uma função nova, e não mexer na estante_publica ----------
-- A `estante_publica` devolve UMA LINHA POR OBRA. Pendurar quatro
-- campos de perfil nela repetiria os quatro em cada uma das centenas de
-- linhas, e ainda obrigaria a recriar uma função que já está em
-- produção. Esta devolve uma linha só, no molde do `resumo_publico`
-- (`previa-do-link.sql`), que nasceu pela mesma razão.
--
-- ---------- o que ela devolve, e o que ela NÃO devolve ----------
-- O título, o id da cor e os uuid dos destaques. Nada mais — nem nome
-- de obra, nem capa, nem contagem. As capas da vitrine saem dos uuid
-- resolvidos contra a lista que a `estante_publica` já entregou à mesma
-- tela: o id é MENOS dado que a URL da capa, e não mais.
--
-- `security definer` porque quem abre o link não tem sessão — mesmo
-- motivo da `estante_publica`. E `set search_path` porque sem ele uma
-- tabela plantada num schema à frente do `public` mudaria o que a
-- função lê, com os poderes do dono dela.
create or replace function public.aparencia_publica(share uuid)
returns table (titulo text, cor_destaque text, destaques uuid[])
language sql
stable
security definer
set search_path to 'public'
as $function$
  select p.titulo, p.cor_destaque, p.destaques
  from public.perfis_share s
  join public.perfis p on p.user_id = s.user_id
  where s.share_id = share
    -- A MESMA condição da `estante_publica` e da `resumo_publico`:
    -- desligar o compartilhamento desliga isto junto.
    and s.share_enabled = true
$function$;

-- Quem abre o link não tem conta.
grant execute on function public.aparencia_publica(uuid) to anon, authenticated;


-- ------------------------------------------------------------
-- 6) Relatório
-- ------------------------------------------------------------
-- Um `select` só: o editor do painel mostra o resultado do último
-- comando, e isso já enganou uma leitura neste projeto.
select
  case when exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'perfis'
                       and column_name = 'cor_destaque')
       then '✅ cor_destaque' else '❌ falta cor_destaque' end            as coluna_cor,
  case when exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'perfis'
                       and column_name = 'destaques')
       then '✅ destaques' else '❌ falta destaques' end                  as coluna_destaques,
  case when exists (select 1 from pg_constraint
                     where conname = 'perfis_titulo_valido')
       then '✅ título preso à lista de conquistas'
       else '❌ título ainda aceita texto livre' end                      as trava_do_titulo,
  case when has_function_privilege('anon', 'public.aparencia_publica(uuid)', 'execute')
       then '✅ o link público alcança a aparência'
       else '❌ anon sem permissão — o link fica sem cor' end             as funcao_do_link,
  (select count(*) from public.perfis where cor_destaque is not null)     as ja_escolheram_cor,
  (select count(*) from public.perfis where destaques is not null
                                        and cardinality(destaques) > 0)   as ja_montaram_vitrine;
