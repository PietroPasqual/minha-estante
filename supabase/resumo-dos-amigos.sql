-- ============================================================
--  Contar no banco, e não no navegador
--  Rode este SQL uma vez no editor SQL do Supabase.
--
--  ---------- o que o app fazia ----------
--  `obrasDeVarios(ids)` baixava TODA obra de TODO amigo — sem limite,
--  sem agregação — para o navegador calcular duas coisas:
--
--    * o ranking (soma de capítulos, finalizadas, ativas na semana);
--    * a última obra que cada amigo mexeu, para a Trilha.
--
--  Com 30 amigos de 200 obras são 6.000 linhas por abertura da aba
--  Social, no celular, para produzir 30 números e 30 obras. O tráfego
--  cresce com o tamanho das estantes dos OUTROS, que ninguém controla.
--
--  ---------- por que NÃO é `security definer` ----------
--  Estas funções rodam como quem chama, de propósito. A política
--  "amigos podem ver obras" já decide o que cada pessoa enxerga, e uma
--  função definer teria de repetir essa regra aqui — mais um lugar para
--  errar, e o erro seria entregar estante de quem não é amigo.
--
--  Rodando como o chamador, a RLS filtra sozinha: o `ids` é só o
--  recorte, nunca a permissão. Passar o id de um estranho não devolve
--  nada, porque a política não deixa.
-- ============================================================

-- Sem ele, agregar por amigo vira varredura de `obras` inteira.
create index if not exists obras_user_updated_idx
  on public.obras (user_id, updated_at desc);


-- ============================================================
--  O resumo de cada pessoa — os números do ranking
--
--  `por_tipo` sai como jsonb porque a UNIDADE ("cap.", "ep.", "min")
--  é decisão de tela: o `lib/helpers.js` já tem a tabela que mapeia
--  tipo → unidade, e duplicá-la aqui faria as duas divergirem no dia em
--  que um tipo novo aparecesse.
-- ============================================================
create or replace function public.resumo_dos_amigos(p_ids uuid[])
returns table (
  user_id     uuid,
  obras       bigint,
  caps        numeric,
  finalizadas bigint,
  ativas      bigint,
  por_tipo    jsonb
)
language sql
stable
set search_path = ''
as $$
  with base as (
    -- Uma passada só na tabela. A RLS já filtrou o que se pode ver.
    select o.user_id, o.tipo, o.status, o.updated_at,
           coalesce(o.chapter, 0) as cap
      from public.obras o
     where o.user_id = any (p_ids)
  ),
  soma_por_tipo as (
    -- Dois níveis: primeiro (pessoa, tipo), depois um jsonb por pessoa.
    -- Só capítulo > 0, igual ao `somaPorUnidade` do cliente — um
    -- "0 cap." não informa nada, e a tela o esconde.
    select user_id, jsonb_object_agg(tipo, soma) as por_tipo
      from (
        select user_id, tipo, sum(cap) as soma
          from base
         where cap > 0
         group by user_id, tipo
      ) x
     group by user_id
  )
  select
    b.user_id,
    count(*)                                                          as obras,
    coalesce(sum(b.cap), 0)                                           as caps,
    count(*) filter (where b.status = 'finalizado')                   as finalizadas,
    -- "mexeu na última semana", o mesmo critério da tela
    count(*) filter (where b.updated_at >= now() - interval '7 days') as ativas,
    coalesce(s.por_tipo, '{}'::jsonb)                                 as por_tipo
  from base b
  left join soma_por_tipo s on s.user_id = b.user_id
  group by b.user_id, s.por_tipo
$$;

grant execute on function public.resumo_dos_amigos(uuid[]) to authenticated;


-- ============================================================
--  A última obra que cada pessoa mexeu — a Trilha
--
--  `distinct on` é o jeito do Postgres de dizer "uma linha por grupo, a
--  primeira desta ordem". Uma linha por amigo em vez da estante toda.
-- ============================================================
create or replace function public.ultima_obra_de_cada(p_ids uuid[])
returns table (
  user_id      uuid,
  id           uuid,
  name         text,
  chapter      numeric,
  last_chapter numeric,
  status       text,
  tipo         text,
  updated_at   timestamptz
)
language sql
stable
set search_path = ''
as $$
  select distinct on (o.user_id)
    o.user_id, o.id, o.name, o.chapter, o.last_chapter, o.status, o.tipo, o.updated_at
  from public.obras o
  where o.user_id = any (p_ids)
  order by o.user_id, o.updated_at desc
$$;

grant execute on function public.ultima_obra_de_cada(uuid[]) to authenticated;


-- ============================================================
--  Conferência
-- ============================================================
select p.proname,
       p.prosecdef as security_definer,
       pg_get_function_result(p.oid) is not null as devolve_tabela
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in ('resumo_dos_amigos', 'ultima_obra_de_cada')
 order by p.proname;
