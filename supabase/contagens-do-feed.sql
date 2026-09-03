-- ============================================================
--  Contar curtida, comentário e repost no banco
--  Rode este SQL uma vez no editor SQL do Supabase.
--
--  ---------- o que o app fazia ----------
--  Três consultas por página do feed, cada uma baixando LINHA POR LINHA
--  para o navegador contar:
--
--    curtidasDaPagina        -> select atividade_id,user_id ... count no JS
--    comentariosContagemDaPagina -> select atividade_id ... count no JS
--    repostsDaPagina         -> select repost_de,user_id ... count no JS
--
--  Um post com 500 comentários baixa 500 linhas para produzir UM número.
--  O custo cresce com o quanto o post fez sucesso — ou seja, o feed fica
--  mais lento exatamente quando há mais o que ver.
--
--  Aqui é uma consulta só, devolvendo os três números por atividade e o
--  "eu já curti / eu já repostei" junto. Três idas viram uma.
--
--  ---------- sem `security definer`, de novo ----------
--  Roda como quem chama. As políticas "quem ve o post ve os
--  comentarios" e "quem ve o post ve quem curtiu" já decidem o que
--  aparece — repetir isso numa função definer seria mais um lugar para
--  errar, e o erro seria contar o que a pessoa não pode ver.
-- ============================================================

create index if not exists curtidas_atividade_ativ_idx
  on public.curtidas_atividade (atividade_id);

create index if not exists comentarios_ativ_idx
  on public.comentarios (atividade_id);

create index if not exists atividades_repost_de_idx
  on public.atividades (repost_de) where repost_de is not null;


create or replace function public.contagens_do_feed(p_ids uuid[])
returns table (
  atividade_id   uuid,
  curtidas       bigint,
  eu_curti       boolean,
  comentarios    bigint,
  reposts        bigint,
  eu_repostei    boolean
)
language sql
stable
set search_path = ''
as $$
  with eu as (select auth.uid() as id),
  ids as (select unnest(p_ids) as id)
  select
    i.id,
    (select count(*) from public.curtidas_atividade c
      where c.atividade_id = i.id)                                    as curtidas,
    exists (select 1 from public.curtidas_atividade c cross join eu
             where c.atividade_id = i.id and c.user_id = eu.id)       as eu_curti,
    (select count(*) from public.comentarios m
      where m.atividade_id = i.id)                                    as comentarios,
    (select count(*) from public.atividades a
      where a.repost_de = i.id and a.tipo = 'repostou')               as reposts,
    exists (select 1 from public.atividades a cross join eu
             where a.repost_de = i.id and a.tipo = 'repostou'
               and a.user_id = eu.id)                                 as eu_repostei
  from ids i
$$;

grant execute on function public.contagens_do_feed(uuid[]) to authenticated;


-- ============================================================
--  Conferência
-- ============================================================
select p.proname, p.prosecdef as security_definer
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname = 'contagens_do_feed';
