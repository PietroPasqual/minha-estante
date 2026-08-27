-- ============================================================
--  Ligar a RLS em todas as tabelas de `public`
--  Rode este SQL uma vez no editor SQL do Supabase.
--
--  ---------- por que este arquivo existe ----------
--  Política sem RLS ligada não vale NADA. Ela fica lá, escrita, e o
--  Postgres simplesmente não a consulta: qualquer papel com permissão na
--  tabela lê e escreve tudo.
--
--  E o repositório não ligava. O `enable row level security` só aparece
--  dentro das migrações históricas — a de cada recurso, no dia em que
--  ele nasceu. O `esquema-atual.sql`, que é o retrato do banco e a base
--  de qualquer instalação nova, NÃO registra esse estado: ele traz
--  tabelas, constraints, índices e funções, e `relrowsecurity` não está
--  entre eles.
--
--  O efeito prático: um projeto montado a partir deste repositório subia
--  com as políticas todas escritas e a RLS DESLIGADA em quase toda
--  tabela — `obras`, `perfis`, `mensagens`, `amizades`. Qualquer pessoa
--  logada lia e escrevia a estante, o perfil e a conversa de qualquer
--  outra. Quem achou foi o teste de instalação limpa
--  (supabase/instalacao/), que montou o banco do zero e conferiu.
--
--  Em produção isto não muda nada: lá as migrações já ligaram. É um
--  `alter table` idempotente, e rodá-lo de novo não tem efeito.
--
--  ---------- por que em laço, e não uma lista ----------
--  Uma lista escrita à mão fica para trás na primeira tabela nova, e o
--  jeito de descobrir seria este mesmo problema acontecendo de novo.
-- ============================================================

do $$
declare
  t record;
begin
  for t in
    select c.relname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public'
       and c.relkind = 'r'
       and not c.relrowsecurity
     order by c.relname
  loop
    execute format('alter table public.%I enable row level security', t.relname);
    raise notice 'RLS ligada em public.%', t.relname;
  end loop;
end $$;


-- ============================================================
--  Conferência
--
--  Duas colunas importam:
--
--    `rls`       — tem de ser `t` em todas.
--    `politicas` — zero com a RLS ligada significa tabela que NINGUÉM
--                  lê: o Postgres nega tudo por padrão. Se aparecer
--                  zero em alguma linha, é sinal de que falta política,
--                  e não de que a RLS deveria ser desligada.
-- ============================================================
select
  c.relname                                as tabela,
  c.relrowsecurity                         as rls,
  count(p.policyname)                      as politicas
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
left join pg_policies p
  on p.schemaname = 'public' and p.tablename = c.relname
where n.nspname = 'public' and c.relkind = 'r'
group by c.relname, c.relrowsecurity
order by count(p.policyname), c.relname;
