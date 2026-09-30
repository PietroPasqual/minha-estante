-- ============================================================
--  Um status novo, `dropado`, e o recorte "Mangás/Manhwas" do ranking
--
--  PARA REVISAR E RODAR no editor SQL do painel.
--
--  ⚠️  ESTE RODA ANTES DO DEPLOY, não depois — e aqui o motivo é mais
--  forte que o do status-em-pausa.sql.
--
--  Lá, o pior caso era um erro na tela: a pessoa escolhia "Em pausa", o
--  PostgREST recusava e ela escolhia outro status. Aqui existe a FILA
--  OFFLINE (store/syncSlice.js + lib/fila.js): quem marcar "Dropado" sem
--  rede tem a gravação guardada no aparelho, e ela sobe quando a rede
--  volta. Com o CHECK antigo no banco, a subida é recusada com 23514, e
--  a fila classifica 23514 como erro PERMANENTE (`classeDoErro`): a
--  operação vai para a QUARENTENA na primeira recusa. Ela não é
--  descartada — mas também não é tentada de novo, nem depois que este
--  arquivo rodar, e nenhuma tela a mostra. A obra volta ao status antigo
--  no próximo carregamento, e a mudança fica presa no aparelho.
--
--  (O pedido dizia que a fila "ficaria tentando de novo, para sempre".
--  O código diz outra coisa, e o que ele diz é pior: não é barulho, é
--  silêncio. A conclusão é a mesma, com mais força.) Rodar isto antes é
--  o que fecha a janela.
--
--  O que este arquivo faz, em três partes:
--    1) alarga o CHECK de `obras.status` para aceitar 'dropado';
--    2) cria `ranking_mangas_dos_amigos`, que soma o recorte de mangás
--       do ranking no banco;
--    3) mostra o resultado (conferência).
--
--  Nenhuma linha existente é alterada. Pode rodar mais de uma vez.
--
--  ---------- `dropado` NÃO é a `_arquivada` ----------
--  O status-em-pausa.sql disse, em 2026, que "abandonada" não precisava
--  de status porque já existia a tag `_arquivada`. O dono pediu o
--  contrário: "Dropado" é "comecei e decidi parar", e a obra CONTINUA
--  na estante — nas abas, no card, na estante pública, nas
--  estatísticas. Arquivar tira da estante; dropar não. As duas convivem.
--
--  As obras que a importação já trouxe como `em_pausa` + `_arquivada`
--  (era o destino de DROPPED no lib/importar.js até esta mudança) NÃO
--  são migradas: no banco não há como distinguir "veio de um DROPPED"
--  de "pausei e arquivei eu mesmo". Ver o item 42 do PENDENTE.md.
-- ============================================================


-- ------------------------------------------------------------
-- 1) O CHECK
-- ------------------------------------------------------------
-- Em transação pelo mesmo motivo do status-em-pausa.sql: no editor do
-- painel cada comando vira uma transação sozinha, e um `drop` que dá
-- certo seguido de um `add` que falha deixaria a tabela SEM CHECK
-- NENHUM. Alargar não deveria falhar; a garantia custa duas linhas.
--
-- A ordem dos valores é a que o `esquema-atual.sql` escreve (o
-- gerador lê o `pg_get_constraintdef`, que devolve na ordem daqui), e
-- `dropado` entra no fim para a linha do retrato mudar só no que muda.
begin;

alter table public.obras drop constraint if exists obras_status_check;

alter table public.obras
  add constraint obras_status_check
  check (status in ('lendo', 'comecar', 'finalizado', 'em_pausa', 'dropado'));

commit;


-- ------------------------------------------------------------
-- 2) O recorte "Mangás/Manhwas" do ranking
-- ------------------------------------------------------------
-- A REGRA mora em `pontosDeManga`, no app-react/src/lib/ranking.js, e
-- esta função é o espelho dela. O ranking-mangas.test.js compara as
-- duas sobre as mesmas fixtures, e o provas.sql roda esta aqui num
-- banco de verdade com os mesmos números esperados. Mudou um lado,
-- mude o outro no mesmo commit.
--
-- O que conta:
--   * só `tipo = 'manga'` (Mangá/Manhwa é um tipo só no app);
--   * pontos só de `lendo`, `em_pausa` e `finalizado` — Fila não foi
--     começada, Dropado foi largado;
--   * nada arquivado (`_arquivada`), nos pontos e nas finalizadas;
--   * o `chapter` cru, sem descontar `first_chapter` — o critério do
--     `resumo_dos_amigos`. Obra em lançamento conta o capítulo
--     registrado, com ou sem `last_chapter`. Decimal soma como está;
--   * obra com pelo menos uma finalização vale
--     greatest(chapter, last_chapter): durante uma releitura o capítulo
--     volta ao começo, e sem isto reler faria perder posição. O
--     `greatest` ignora `last_chapter` nulo. Releitura nunca soma de
--     novo.
--
-- `finalizadas` é uma coluna à parte (mangás em Finalizado, fora os
-- arquivados), e nunca entra nos pontos.
--
-- ---------- quem aparece: pelo menos 2 mangás na estante ----------
-- Pedido do dono (27/09). O recorte compara quem LÊ mangá, e uma pessoa
-- com um mangá só não é isso — um único título de 800 capítulos a poria
-- no topo. O `having` conta todo mangá VISÍVEL para quem pergunta, em
-- qualquer status (Fila e Dropado inclusos: foram adicionados), fora o
-- arquivado. A coluna `mangas` devolve essa contagem para o app aplicar
-- a mesma régua à sua própria linha e ao cálculo local
-- (`entraNoRecorte` em lib/ranking.js; o mínimo mora em
-- `RECORTE_MANGAS.minimo`). Quem tem dois mangás e os dois na Fila
-- aparece com zero, que é a verdade.
--
-- ---------- o `drop` antes do `create` ----------
-- A coluna `mangas` mudou o formato de saída, e `create or replace` não
-- troca o tipo de retorno de uma função que já existe. Quem já rodou a
-- primeira versão deste arquivo teria um erro aqui; o `drop` resolve,
-- e os grants são refeitos logo abaixo. Nada depende desta função no
-- banco (só o app a chama), então derrubar não arrasta nada junto.
--
-- ---------- por que NÃO é `security definer` ----------
-- O mesmo motivo do resumo-dos-amigos.sql: rodando como quem chama, a
-- RLS de `obras` decide de quem se vê a estante — amizade, bloqueio
-- (bloqueio.sql) e `estante_visivel` (estante-visivel.sql). O `p_ids` é
-- só o recorte, nunca a permissão: o id de um estranho não devolve
-- nada, porque a política não deixa. Colega de grupo que não é amigo
-- fica de fora porque o app só manda ids de `amizades` aceitas.
--
-- `resumo_dos_amigos` não é tocada: o ranking Geral continua sendo ela.
drop function if exists public.ranking_mangas_dos_amigos(uuid[]);

create function public.ranking_mangas_dos_amigos(p_ids uuid[])
returns table (
  user_id     uuid,
  pontos      numeric,
  finalizadas bigint,
  mangas      bigint
)
language sql
stable
set search_path = ''
as $$
  select
    o.user_id,
    coalesce(
      sum(
        case
          -- CASE aninhado, e não `and`: o Postgres não promete a ordem de
          -- avaliação de um `and`, e `jsonb_array_length` estoura em
          -- valor que não é lista. O CHECK de `finalizacoes` já garante
          -- lista; isto é o cinto.
          when (case when jsonb_typeof(o.finalizacoes) = 'array'
                     then jsonb_array_length(o.finalizacoes)
                     else 0 end) > 0
            then greatest(coalesce(o.chapter, 0), o.last_chapter)
          else coalesce(o.chapter, 0)
        end
      ) filter (
        where o.status in ('lendo', 'em_pausa', 'finalizado')
          and not (coalesce(o.tags, '{}'::text[]) @> array['_arquivada'])
      ),
      0
    )                                                                   as pontos,
    count(*) filter (
      where o.status = 'finalizado'
        and not (coalesce(o.tags, '{}'::text[]) @> array['_arquivada'])
    )                                                                   as finalizadas,
    count(*) filter (
      where not (coalesce(o.tags, '{}'::text[]) @> array['_arquivada'])
    )                                                                   as mangas
  from public.obras o
  where o.user_id = any (p_ids)
    and o.tipo = 'manga'
  group by o.user_id
  having count(*) filter (
    where not (coalesce(o.tags, '{}'::text[]) @> array['_arquivada'])
  ) >= 2
$$;

-- O Postgres dá EXECUTE ao PUBLIC em toda função nova, e o Supabase dá
-- também ao `anon`. O visitante não tem o que fazer aqui (a RLS não lhe
-- entregaria nada), então nem chama — o mesmo tratamento que o
-- definer-privilegio-minimo.sql deu às três INVOKER do app logado. Esta
-- entra na lista delas lá também, para a matriz reaplicar se rodar de
-- novo.
revoke all on function public.ranking_mangas_dos_amigos(uuid[]) from public;
revoke all on function public.ranking_mangas_dos_amigos(uuid[]) from anon;
grant execute on function public.ranking_mangas_dos_amigos(uuid[]) to authenticated;


-- ------------------------------------------------------------
-- 3) Conferência
-- ------------------------------------------------------------
-- Um `select` só: o editor do painel mostra o resultado do último
-- comando, e isso já enganou uma leitura neste projeto.
--
-- O que se espera ver:
--   regra_no_banco  ... 'em_pausa'::text, 'dropado'::text ...
--   dropado         0 — ninguém foi movido;
--   funcao_criada   true
--   definer         false
--   search_path     search_path=""
--   anon_executa    false
--   logado_executa  true
select
  (select pg_get_constraintdef(oid)
     from pg_constraint
    where conrelid = 'public.obras'::regclass
      and conname = 'obras_status_check')                                 as regra_no_banco,
  (select count(*) from public.obras where status = 'lendo')              as lendo,
  (select count(*) from public.obras where status = 'comecar')            as na_fila,
  (select count(*) from public.obras where status = 'em_pausa')           as em_pausa,
  (select count(*) from public.obras where status = 'dropado')            as dropado,
  (select count(*) from public.obras where status = 'finalizado')         as finalizadas,
  (select count(*) from public.obras where tags @> array['_arquivada'])   as arquivadas,
  to_regprocedure('public.ranking_mangas_dos_amigos(uuid[])') is not null as funcao_criada,
  (select p.prosecdef from pg_proc p
    where p.oid = to_regprocedure('public.ranking_mangas_dos_amigos(uuid[])')) as definer,
  (select array_to_string(p.proconfig, ',') from pg_proc p
    where p.oid = to_regprocedure('public.ranking_mangas_dos_amigos(uuid[])')) as search_path,
  has_function_privilege('anon',
    'public.ranking_mangas_dos_amigos(uuid[])', 'EXECUTE')                as anon_executa,
  has_function_privilege('authenticated',
    'public.ranking_mangas_dos_amigos(uuid[])', 'EXECUTE')                as logado_executa;


-- ============================================================
--  Como desfazer, se um dia precisar
--
--  A função sai sozinha, sem afetar nada (o app volta ao cálculo
--  local quando ela não existe):
--
--    drop function if exists public.ranking_mangas_dos_amigos(uuid[]);
--
--  O CHECK NÃO volta só recolocando o antigo: se já houver obra
--  dropada, o banco recusa a regra mais estreita — e, fora de
--  transação, o `drop` já terá passado e a tabela fica SEM CHECK. O
--  mesmo aviso do status-em-pausa.sql. Mova as obras antes, tudo junto,
--  e escolha o destino de propósito (`em_pausa` é o que a importação
--  usava antes; o capítulo e as listas não são tocados):
--
--    begin;
--    update public.obras set status = 'em_pausa' where status = 'dropado';
--    alter table public.obras drop constraint if exists obras_status_check;
--    alter table public.obras add constraint obras_status_check
--      check (status in ('lendo', 'comecar', 'finalizado', 'em_pausa'));
--    commit;
--
--  E o backup: um arquivo exportado DEPOIS desta mudança, com obras
--  dropadas, não importa num banco que ainda tenha o CHECK antigo.
--  Backup antigo (quatro status) importa sem problema nos dois.
-- ============================================================
