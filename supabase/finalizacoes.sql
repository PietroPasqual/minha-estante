-- ============================================================
--  Finalizações: quando você terminou cada leitura
--
--  PARA REVISAR E RODAR no editor SQL do painel.
--
--  ⚠️ Este NÃO bloqueia nada. Sem ele o app funciona igual — o que não
--  acontece é a DATA DO FIM ficar gravada. A obra ainda vai para
--  "Finalizado", o capítulo ainda trava, o botão Reler ainda funciona;
--  só o "terminei em 12/03" é que não aparece.
--
--  ---------- o buraco que este arquivo fecha ----------
--  Depois do releituras.sql, o app sabia dizer quando cada leitura
--  COMEÇOU e não sabia dizer quando nenhuma delas TERMINOU:
--
--    1ª leitura   começou em 10/01/2025   (created_at, ou o menor
--                                          instante conhecido da obra)
--    2ª leitura   começou em 02/11/2025   (releituras[0])
--    3ª leitura   começou em 06/08/2026   (releituras[1])
--
--  Faltava a outra ponta de cada linha. E ela não era derivável de nada
--  que já existisse:
--
--    `updated_at`  anda em TODA edição. Corrigir a capa de uma obra
--      terminada há um ano faria o app dizer que você acabou de
--      terminá-la. É a data do último toque, não do fim.
--
--    `leituras`    tem a última linha de capítulo, mas ela é o último
--      AVANÇO, não o fim: quem terminou pelo kanban (arrastando para
--      "Finalizado") ou pelo formulário nunca gerou linha nenhuma.
--
--  ---------- por que uma LISTA e não um `finalizada_em` ----------
--  Uma coluna `timestamptz` responderia "quando terminei", no singular.
--  Mas quem relê termina mais de uma vez, e o `releituras` ao lado já
--  guarda a série inteira de recomeços. Com um instante só, a 1ª e a 2ª
--  leituras ficariam sem fim assim que a 3ª terminasse — o diário teria
--  três começos e um fim, e o único jeito de "consertar" seria inventar.
--
--  Lista pareia com lista: `finalizacoes[i]` é o fim da leitura i+1.
--  Mesma forma, mesmo CHECK, mesmo teto do releituras.sql.
--
--  Formato (do mais antigo para o mais recente):
--      ["2025-10-30T18:02:00.000Z", "2026-08-06T02:15:00.000Z"]
--
--  ---------- o que NÃO tem aqui ----------
--  Não há preenchimento retroativo, de propósito. Para as obras que já
--  estão em "Finalizado" hoje o banco não sabe a data, e o candidato à
--  mão (`updated_at`) é justamente o que o bloco acima explica que
--  mente. Elas nascem com `[]` e a tela diz "sem data de término" —
--  que é a verdade. Datas de verdade começam a entrar na primeira obra
--  que você terminar depois de rodar isto.
--
--  Quem lê e escreve é app-react/src/lib/releitura.js, que tem teste em
--  cima de cada caso. O banco só guarda.
-- ============================================================


-- ------------------------------------------------------------
-- 1) A coluna
-- ------------------------------------------------------------
-- Lista vazia e não nula, pelo mesmo motivo do `releituras`: assim
-- nenhuma tela precisa perguntar antes se a coluna veio.
alter table public.obras
  add column if not exists finalizacoes jsonb not null default '[]'::jsonb;


-- ------------------------------------------------------------
-- 2) O mínimo que impede lixo estrutural
-- ------------------------------------------------------------
-- Quem escreve é o NAVEGADOR: conferir a forma, não confiar no
-- conteúdo. Um número ou um objeto no lugar da lista quebraria a
-- leitura de todas as telas que mostram o diário.
--
-- O teto de 100 é o mesmo do `releituras`, e pela mesma razão: cem
-- términos da mesma obra é clique preso, não uso.
alter table public.obras
  drop constraint if exists obras_finalizacoes_check;

alter table public.obras
  add constraint obras_finalizacoes_check
  check (
    jsonb_typeof(finalizacoes) = 'array'
    and jsonb_array_length(finalizacoes) <= 100
    -- toda entrada precisa ser TEXTO (a data em ISO). Sem isto, um
    -- número entraria e a tela mostraria "Invalid Date".
    and not jsonb_path_exists(finalizacoes, '$[*] ? (@.type() != "string")')
  );


-- Sem índice, como no `releituras` e no `volumes`: a coluna é lida
-- junto com a obra e nunca filtrada nem ordenada por ela. Índice em
-- jsonb custa escrita e aqui não pagaria nada.


-- ------------------------------------------------------------
-- 3) Relatório
-- ------------------------------------------------------------
select
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'obras'
      and column_name = 'finalizacoes')                            as coluna_existe,
  (select count(*) from pg_constraint
    where conname = 'obras_finalizacoes_check')                    as check_existe,
  (select count(*) from public.obras
    where status = 'finalizado')                                   as obras_finalizadas,
  -- deve começar em 0: nada é preenchido para trás, ver o cabeçalho
  (select count(*) from public.obras
    where jsonb_array_length(finalizacoes) > 0)                    as obras_com_data_de_fim;


-- Conferir depois de terminar uma obra no app:
--   select name, status, releituras, finalizacoes from obras
--    where jsonb_array_length(finalizacoes) > 0;
--
-- Para desfazer tudo (a coluna sai e o app volta ao que era):
--   alter table public.obras drop column if exists finalizacoes;
