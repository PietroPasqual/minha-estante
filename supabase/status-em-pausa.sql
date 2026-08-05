-- ============================================================
--  Um status novo: em_pausa
--
--  PARA REVISAR E RODAR no editor SQL do painel.
--
--  ⚠️  ESTE RODA ANTES DO DEPLOY, não depois.
--
--  Os arquivos anteriores (midias.sql, erros.sql) foram feitos para o
--  app funcionar igual antes e depois. Este NÃO dá: se a tela oferecer
--  "Em pausa" enquanto o banco só aceita três status, escolher essa
--  opção volta erro do PostgREST. A obra não se perde — a pessoa
--  escolhe outro status e salva —, mas é feio e sem explicação na tela.
--
--  Rodar isto antes é o que evita a janela.
--
--  ---------- por que "em_pausa" e não "pausada" ----------
--  `obras.pub_status` JÁ USA 'pausada', com outro significado: a OBRA
--  está em hiato no mundo (o autor parou de publicar). O status novo
--  fala de VOCÊ: você parou de ler, e pretende voltar.
--
--  Se os dois se chamassem 'pausada', a mesma tabela teria duas colunas
--  com o mesmo valor querendo dizer coisas diferentes — e alguém, em
--  algum lugar, leria a errada. É o tipo de confusão barata de evitar
--  agora e cara de desfazer depois.
--
--  ---------- e "abandonada"? ----------
--  Já existe, e não é status: `lib/arquivo.js` implementa a tag
--  reservada `_arquivada`, e o hook `useObrasAtivas` tira essas obras
--  da estante, do kanban, da roleta, das estatísticas, do Wrapped e da
--  trilha. Desistir e pausar são coisas diferentes, e só uma faltava.
-- ============================================================


-- ------------------------------------------------------------
-- 1) O CHECK
-- ------------------------------------------------------------
-- Nenhuma linha existente é alterada: todas já estão em um dos três
-- valores antigos, que continuam válidos. O que muda é só o que passa
-- a ser ACEITO daqui em diante.
--
-- Em transação de propósito. No editor do painel cada comando vira uma
-- transação sozinha, então um `drop` que dá certo seguido de um `add`
-- que falha deixaria a tabela SEM CHECK NENHUM — aceitando qualquer
-- texto em `status`, em silêncio. Alargar não deveria falhar, mas
-- "não deveria" não é garantia, e a garantia aqui custa duas linhas.
begin;

alter table public.obras drop constraint if exists obras_status_check;

alter table public.obras
  add constraint obras_status_check
  check (status in ('lendo', 'comecar', 'finalizado', 'em_pausa'));

commit;


-- ------------------------------------------------------------
-- 2) Relatório
-- ------------------------------------------------------------
-- Mostra o CHECK que ficou valendo e como suas obras estão divididas
-- hoje. `em_pausa` aparece com 0 — é o esperado: ninguém foi movido.
select
  (select pg_get_constraintdef(oid)
     from pg_constraint
    where conrelid = 'public.obras'::regclass
      and conname = 'obras_status_check')                                as regra_no_banco,
  (select count(*) from public.obras where status = 'lendo')             as lendo,
  (select count(*) from public.obras where status = 'comecar')           as na_fila,
  (select count(*) from public.obras where status = 'finalizado')        as finalizadas,
  (select count(*) from public.obras where status = 'em_pausa')          as em_pausa,
  (select count(*) from public.obras where tags @> array['_arquivada'])  as arquivadas;


-- ============================================================
--  Como desfazer, se um dia precisar
--
--  O caminho de volta NÃO é só recolocar o CHECK antigo: se já houver
--  obra em pausa, o banco recusa a constraint mais estreita — e, fora
--  de transação, o `drop` já terá passado. A tabela fica SEM CHECK.
--  (Testado: é exatamente o que acontece.)
--
--  Primeiro mova as obras, depois aperte a regra, tudo junto:
--
--    begin;
--    update public.obras set status = 'lendo' where status = 'em_pausa';
--    alter table public.obras drop constraint if exists obras_status_check;
--    alter table public.obras add constraint obras_status_check
--      check (status in ('lendo', 'comecar', 'finalizado'));
--    commit;
--
--  E o mesmo vale para o backup: um arquivo exportado DEPOIS desta
--  mudança, com obras em pausa, não importa num banco que ainda tenha
--  o CHECK antigo. Backup antigo (só três status) importa sem problema
--  nos dois.
-- ============================================================
