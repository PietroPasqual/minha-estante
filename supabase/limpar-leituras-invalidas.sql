-- ============================================================
--  Tirar as leituras e o capítulo que ficaram fora dos limites
--
--  ---------- LEIA ANTES DE RODAR ----------
--  Este arquivo APAGA linhas. É o único do repositório que faz isso, e
--  ele não roda sozinho: as partes 3 e 4 estão comentadas de propósito.
--
--  Rode a parte 1 (backup) e a parte 2 (conferência), OLHE o resultado,
--  e só então descomente o resto.
--
--  ---------- o que ele tira, e por quê ----------
--  O `integridade.sql` passou a recusar `leituras.delta` fora de
--  (0, 999999] e `obras.chapter` fora de [0, 999999]. Ele entrou como
--  NOT VALID, então as linhas ANTIGAS ficaram — e elas sujam número que
--  aparece na tela:
--
--    * delta NEGATIVO: a sequência 🔥 o ignora (`diasComLeitura` filtra
--      `delta > 0`), mas o gráfico semanal SOMA os deltas da semana e
--      depois faz `Math.max(0, …)`. Um `-1231231231` na mesma semana de
--      leituras reais ZERA a semana inteira: some atividade que existiu.
--
--    * delta ABSURDO (centenas de milhões): conta como dia lido, infla a
--      sequência, e achata todo o resto do gráfico a zero visual.
--
--    * `chapter` negativo: aparece na estante como está.
--
--  ---------- por que apagar, e não corrigir ----------
--  Não há valor certo para recuperar. `delta` é "quantos capítulos foram
--  lidos AGORA", e um `-1231231231` não é um número errado de algo que
--  aconteceu: é um registro de leitura que nunca houve. Corrigir para 1
--  inventaria um dia de leitura.
--
--  A linha vai para uma tabela de lado antes de sair, e a parte 5
--  desfaz. Nada é perdido sem volta.
-- ============================================================


-- ============================================================
--  PARTE 1 — o backup  (não apaga nada)
-- ============================================================
create table if not exists public.leituras_invalidas_backup as
  select *, now() as guardado_em
    from public.leituras
   where delta <= 0 or delta > 999999;

create table if not exists public.obras_capitulo_invalido_backup as
  select id, user_id, name, chapter, now() as guardado_em
    from public.obras
   where chapter is not null and (chapter < 0 or chapter > 999999);


-- ============================================================
--  PARTE 2 — conferência  (não apaga nada)
--
--  `guardadas` tem de bater com `ainda_na_tabela`. Se não bater, PARE:
--  o backup não pegou tudo, e apagar agora perderia linha.
-- ============================================================
select 'leituras' as o_que,
       (select count(*) from public.leituras_invalidas_backup)                 as guardadas,
       (select count(*) from public.leituras
         where delta <= 0 or delta > 999999)                                   as ainda_na_tabela
union all
select 'obras',
       (select count(*) from public.obras_capitulo_invalido_backup),
       (select count(*) from public.obras
         where chapter is not null and (chapter < 0 or chapter > 999999));


-- ============================================================
--  PARTE 3 — apagar as leituras   [DESCOMENTE PARA RODAR]
--
--  Só o que está no backup, e por id: um `where delta <= 0` solto
--  apagaria também o que entrasse entre a parte 1 e agora.
-- ============================================================
-- delete from public.leituras
--  where id in (select id from public.leituras_invalidas_backup);


-- ============================================================
--  PARTE 4 — o capítulo negativo   [DESCOMENTE PARA RODAR]
--
--  Aqui é CORRIGIR, e não apagar. A obra pode ser real, com o capítulo
--  estragado por uma gravação ruim — e apagá-la levaria junto anotação,
--  leituras e atividades pelo cascade. Zero é o valor de "ainda não
--  comecei", que é o padrão da coluna.
--
--  Se a obra for lixo de teste (o nome costuma dizer), apague-a pela
--  própria tela do app, que é onde a exclusão tem confirmação.
-- ============================================================
-- update public.obras set chapter = 0
--  where id in (select id from public.obras_capitulo_invalido_backup);


-- ============================================================
--  PARTE 5 — desfazer   [só se precisar]
--
--  Devolve as leituras. Roda depois de `alter table public.leituras
--  drop constraint leituras_delta_check`, senão a própria regra recusa
--  a volta — e é justamente por isso que ela existe.
-- ============================================================
-- alter table public.leituras drop constraint if exists leituras_delta_check;
-- insert into public.leituras (id, user_id, obra_id, delta, created_at)
--   select id, user_id, obra_id, delta, created_at
--     from public.leituras_invalidas_backup
--    where id not in (select id from public.leituras);
