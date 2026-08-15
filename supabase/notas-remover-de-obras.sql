-- ============================================================
--  PARTE 2 de 2 — apaga a coluna `notes` da `obras`
--
--  RODE SÓ DEPOIS de:
--    1. ter rodado a parte 1 (`notas-em-tabela-propria.sql`) e visto
--       "✅ copiou tudo" no relatório dela;
--    2. o app novo estar PUBLICADO e funcionando.
--
--  É ela que fecha o furo: enquanto a coluna existir na `obras`, um
--  amigo que monte a requisição na mão continua lendo as anotações,
--  porque as políticas "amigos podem ver obras" e "colegas de grupo veem
--  obras" entregam a LINHA INTEIRA.
--
--  ---------- por que em dois arquivos, e não um ----------
--  Entre rodar isto e o app novo estar no ar existe uma janela. Se a
--  coluna sumisse antes do deploy, o app velho — que ainda escreve
--  `notes` no insert e no update — passaria a falhar em toda gravação de
--  obra, para todo mundo. A ordem é: parte 1, deploy, parte 2.
-- ============================================================


-- ------------------------------------------------------------
-- A trava, e o `drop`, no MESMO bloco
-- ------------------------------------------------------------
-- Isto não é estilo. No editor do painel cada comando é uma transação
-- própria: um `raise exception` num bloco NÃO impede o comando seguinte
-- de rodar. Já aconteceu neste projeto — a trava disparou, o erro
-- apareceu na tela, e o `drop` foi executado assim mesmo.
--
-- Com a conferência e o `drop` juntos, ou os dois acontecem ou nenhum.
do $$
begin
  if to_regclass('public.obras_notas') is null then
    raise exception 'A tabela obras_notas não existe. Rode a parte 1 (notas-em-tabela-propria.sql) primeiro.';
  end if;

  -- A coluna já pode ter sido apagada numa execução anterior: nesse caso
  -- não há o que conferir nem o que apagar, e o arquivo é inofensivo.
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'obras' and column_name = 'notes'
  ) then
    raise notice 'A coluna obras.notes já não existe — nada a fazer.';
    return;
  end if;

  -- Nenhuma anotação pode ficar para trás. Compara o que existe na
  -- origem com o que chegou ao destino, em vez de confiar que a parte 1
  -- rodou inteira.
  if exists (
    select 1
    from public.obras o
    left join public.obras_notas n on n.obra_id = o.id
    where o.notes is not null and btrim(o.notes) <> '' and n.obra_id is null
  ) then
    raise exception 'Há anotações na obras.notes que não estão na obras_notas. Rode a parte 1 de novo antes desta.';
  end if;

  execute 'alter table public.obras drop column notes';
end $$;


-- ------------------------------------------------------------
-- Relatório
-- ------------------------------------------------------------
select
  case when not exists (
         select 1 from information_schema.columns
         where table_schema = 'public' and table_name = 'obras' and column_name = 'notes'
       ) then '✅ a anotação não está mais na tabela que os amigos leem'
       else '❌ a coluna ainda existe — o furo continua aberto' end       as furo,
  (select count(*) from public.obras_notas)                               as notas_guardadas,
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'obras_notas')            as politicas_da_nova,
  -- Nenhuma delas pode mencionar amigo ou grupo: a tabela nova é só do
  -- dono, e é isso que faz o conserto valer para qualquer política que
  -- alguém crie na `obras` amanhã.
  case when exists (
         select 1 from pg_policies
         where schemaname = 'public' and tablename = 'obras_notas'
           and (qual ilike '%amizade%' or qual ilike '%grupo%')
       ) then '❌ há política de amigo/grupo na tabela nova'
       else '✅ só o dono alcança as anotações' end                        as quem_alcanca;
