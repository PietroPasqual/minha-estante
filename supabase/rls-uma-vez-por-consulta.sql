-- ============================================================
--  As políticas de RLS chamavam `auth.uid()` UMA VEZ POR LINHA
--
--  Sem parênteses de subconsulta, o Postgres põe a função dentro do
--  `Filter` e a executa para cada linha varrida. Com `(select
--  auth.uid())`, ela vira um `InitPlan`: avaliada uma vez por consulta.
--
--  O valor é o mesmo — `auth.uid()` é `stable` e sem argumentos. O que
--  muda é quantas vezes ela roda.
--
--  Medido num Postgres 16 local, com uma `auth.uid()` que imita o custo
--  da real (leitura de setting + retorno):
--
--                      hoje        com (select …)
--    20.000 linhas    34,6 ms          1,4 ms      24,6x
--       736 linhas     3,3 ms          0,2 ms      16,5x
--
--  736 é a maior estante real do projeto hoje. O ganho absoluto é
--  pequeno nesta escala — 3 ms — e é assim que ele deve ser lido: não é
--  incêndio. Mas não é UMA consulta, são TODAS, e a correção é a mesma
--  em todas.
--
--  Apontado pelo advisor de desempenho do próprio Supabase
--  (0003_auth_rls_initplan): 65 avisos, 21 tabelas.
--
--  ---------- por que ler o catálogo, e não listar à mão ----------
--  São 66 políticas. Transcrever cada uma daria um arquivo que envelhece
--  no dia em que alguém criar a 67a — e ela nasceria com o defeito, sem
--  ninguém notar. Ler o catálogo é o mesmo desenho do `fechar-anon.sql`.
--
--  ---------- a armadilha da segunda execução ----------
--  Depois do `alter policy`, o Postgres reescreve o texto como
--  `( SELECT auth.uid() AS uid)` — com SELECT MAIÚSCULO. Um `replace`
--  ingênuo rodaria de novo e produziria
--  `( SELECT (select auth.uid()) AS uid)`, aninhando a cada execução. E
--  um filtro `not like '%select auth.uid()%'` não pegaria isso, porque
--  `LIKE` é sensível a maiúscula.
--
--  Por isso o passo 1 NORMALIZA de volta para `auth.uid()` antes de
--  reescrever. Rodar dez vezes dá o mesmo resultado que rodar uma.
-- ============================================================

do $$
declare
  p            record;
  base_qual    text;
  base_check   text;
  nova_qual    text;
  nova_check   text;
  partes       text := '';
  mexidas      int  := 0;
begin
  for p in
    select tablename, policyname, qual, with_check
      from pg_policies
     where schemaname = 'public'
       and (qual like '%auth.uid()%' or with_check like '%auth.uid()%')
     order by tablename, policyname
  loop
    -- 1. normaliza: desfaz um `(select auth.uid())` que já exista
    base_qual  := regexp_replace(coalesce(p.qual, ''),       '\( SELECT auth\.uid\(\) AS uid\)', 'auth.uid()', 'g');
    base_check := regexp_replace(coalesce(p.with_check, ''), '\( SELECT auth\.uid\(\) AS uid\)', 'auth.uid()', 'g');

    -- 2. reescreve
    nova_qual  := replace(base_qual,  'auth.uid()', '(select auth.uid())');
    nova_check := replace(base_check, 'auth.uid()', '(select auth.uid())');

    -- 3. só mexe no que ainda não está certo.
    --
    --    Comparar `nova_qual` com `p.qual` NÃO serve: o texto novo sai
    --    daqui em minúscula e o guardado volta do deparse com `SELECT`
    --    maiúsculo, então a comparação acusaria diferença sempre — e o
    --    arquivo reescreveria as 66 a cada execução, dizendo no log que
    --    fez trabalho que não precisava fazer.
    --
    --    O teste certo é: tirando as ocorrências que JÁ estão na forma de
    --    subconsulta, sobrou algum `auth.uid()` solto? Se não sobrou, a
    --    política está pronta.
    if (p.qual is not null
        and regexp_replace(p.qual, '\( SELECT auth\.uid\(\) AS uid\)', '', 'g') ~ 'auth\.uid\(\)')
       or (p.with_check is not null
        and regexp_replace(p.with_check, '\( SELECT auth\.uid\(\) AS uid\)', '', 'g') ~ 'auth\.uid\(\)') then
      partes := '';
      if p.qual is not null then
        partes := partes || ' using (' || nova_qual || ')';
      end if;
      if p.with_check is not null then
        partes := partes || ' with check (' || nova_check || ')';
      end if;
      execute format('alter policy %I on public.%I%s', p.policyname, p.tablename, partes);
      mexidas := mexidas + 1;
    end if;
  end loop;

  raise notice 'rls: % politicas reescritas', mexidas;
end $$;

notify pgrst, 'reload schema';

-- ---------- conferência ----------
-- `por_linha` tem de ser ZERO. A comparação é insensível a maiúscula
-- justamente por causa do `SELECT` que o deparse produz.
select count(*) filter (
         where (qual       ~ 'auth\.uid\(\)' and qual       !~* 'select\s+auth\.uid\(\)')
            or (with_check ~ 'auth\.uid\(\)' and with_check !~* 'select\s+auth\.uid\(\)')
       ) as por_linha,
       count(*) filter (
         where qual ~* 'select\s+auth\.uid\(\)' or with_check ~* 'select\s+auth\.uid\(\)'
       ) as uma_vez_por_consulta
  from pg_policies
 where schemaname = 'public';
