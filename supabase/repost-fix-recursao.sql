-- ============================================================
--  Corrige "infinite recursion detected in policy for relation
--  atividades", causado pelo repost.sql
--
--  PARA REVISAR E RODAR no editor SQL do painel — URGENTE, quebra TODA
--  publicação no feed (não só repost): a política de INSERT em
--  `atividades` passou a consultar a PRÓPRIA `atividades` (pra checar
--  se o post original do repost existe), e o Postgres não permite isso
--  — avaliar a política de novo, dentro da política, é um ciclo.
--
--  O jeito padrão de quebrar esse ciclo é uma função SECURITY DEFINER:
--  ela roda com o dono da função (que é dono de `atividades`), então
--  por dentro dela a RLS não entra em ação, e o ciclo não se fecha.
--
--  A função NÃO pode só checar "o id existe" — isso já é o que a FK
--  garante sozinha, e devolveria a checagem de visibilidade pra trás.
--  Ela reimplementa as MESMAS três regras de "amigos veem a atividade"
--  e "seguidores veem a atividade" (atividades.sql, seguidores.sql) por
--  dentro, com JOIN explícito em vez de política — a duplicação aqui é
--  o preço de escapar da recursão, não uma escolha de design.
-- ============================================================

create or replace function public.atividade_visivel_para(atividade_id uuid, quem uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.atividades a
    where a.id = atividade_id
      and (
        a.user_id = quem
        or exists (
          select 1 from public.amizades am
          where am.status = 'aceita'
            and ((am.de = quem and am.para = a.user_id)
              or (am.para = quem and am.de = a.user_id)))
        or exists (
          select 1 from public.seguidores s
          join public.perfis p on p.user_id = s.seguido
          where s.seguido = a.user_id
            and s.seguidor = quem
            and p.visibilidade in ('amigos', 'publico'))
      )
  );
$$;

drop policy if exists "dono publica sua atividade" on public.atividades;
create policy "dono publica sua atividade" on public.atividades for insert
  with check (
    auth.uid() = user_id
    and (obra_id is null or exists (
      select 1 from public.obras o
      where o.id = atividades.obra_id and o.user_id = auth.uid()))
    and (repost_de is null or public.atividade_visivel_para(atividades.repost_de, auth.uid()))
  );


-- ------------------------------------------------------------
-- Relatório
-- ------------------------------------------------------------
select
  (select count(*) from pg_proc
    where proname = 'atividade_visivel_para')             as funcao_existe,
  pg_get_expr(polwithcheck, polrelid) as regra_de_insert
from pg_policy
where polrelid = 'public.atividades'::regclass
  and polname = 'dono publica sua atividade';

-- Esperado: funcao_existe 1, regra_de_insert mencionando
-- atividade_visivel_para (não mais um "select ... from atividades").
