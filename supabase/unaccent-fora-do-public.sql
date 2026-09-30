-- ============================================================
--  A extensão `unaccent` sai do schema `public` — se, e só se, nada
--  depender dela ali
--
--  PARA REVISAR E RODAR no editor SQL do painel. Idempotente: numa
--  segunda vez a extensão já não está em `public` e nada acontece.
--
--  ---------- o aviso ----------
--  O Security Advisor aponta "Extension in Public" para a `unaccent`.
--  Não é furo de dado: as quatro funções dela são normalização de texto,
--  não leem tabela nem escrevem. O incômodo é outro — funções de
--  extensão em `public` são chamáveis pela API e aparecem no meio das
--  funções do app (o `fechar-anon.sql` tem uma seção só para explicar
--  por que não consegue fechá-las).
--
--  ---------- por que NÃO se move às cegas ----------
--  `alter extension ... set schema` muda o nome qualificado de todas as
--  funções dela. Qualquer coisa que as chame como `public.unaccent(...)`
--  — ou sem schema, contando com o `search_path` — quebra. E o
--  `pg_depend` NÃO enxerga chamadas dentro do corpo de função
--  (`$$ ... $$` é texto até rodar), então conferir só o catálogo de
--  dependências daria um falso "pode mover".
--
--  Conferido no repositório inteiro: nenhuma função, índice, view ou
--  código do app chama `unaccent` (o app normaliza texto no JavaScript,
--  `helpers.normalizar`). Este arquivo confere de novo NO BANCO, por
--  três caminhos, e só move se os três derem zero:
--    1. objetos que dependem da extensão pelo `pg_depend` (índice,
--       view, coluna gerada, dicionário de busca de texto);
--    2. funções fora da extensão cujo CORPO menciona `unaccent`;
--    3. views cujo texto menciona `unaccent`.
--  Achou alguma coisa: não move, avisa o quê, e isso vira migração
--  própria, com o chamador atualizado junto.
-- ============================================================

do $$
declare
  v_ext        oid;
  v_schema     text;
  v_dependem   text;
  v_corpos     text;
  v_views      text;
begin
  select e.oid, n.nspname into v_ext, v_schema
    from pg_extension e join pg_namespace n on n.oid = e.extnamespace
   where e.extname = 'unaccent';

  if v_ext is null then
    raise notice 'unaccent: extensão não instalada neste banco — nada a fazer';
    return;
  end if;
  if v_schema <> 'public' then
    raise notice 'unaccent: já está em "%" — nada a fazer', v_schema;
    return;
  end if;

  -- 1) dependência registrada: objetos de FORA da extensão que dependem
  --    de algum objeto DELA
  select string_agg(distinct pg_describe_object(d.classid, d.objid, d.objsubid), '; ')
    into v_dependem
    from pg_depend membro
    join pg_depend d
      on d.refclassid = membro.classid and d.refobjid = membro.objid
   where membro.refclassid = 'pg_extension'::regclass
     and membro.refobjid = v_ext
     and membro.deptype = 'e'
     and d.deptype in ('n', 'a')
     and not exists (
       select 1 from pg_depend x
        where x.classid = d.classid and x.objid = d.objid
          and x.refclassid = 'pg_extension'::regclass and x.deptype = 'e'
     );

  -- 2) corpo de função que fala em unaccent (e não é da extensão)
  select string_agg(p.oid::regprocedure::text, '; ')
    into v_corpos
    from pg_proc p
   where p.prosrc ilike '%unaccent%'
     and not exists (
       select 1 from pg_depend x
        where x.classid = 'pg_proc'::regclass and x.objid = p.oid and x.deptype = 'e'
     );

  -- 3) view cujo texto fala em unaccent
  select string_agg(c.oid::regclass::text, '; ')
    into v_views
    from pg_class c
   where c.relkind in ('v', 'm')
     and pg_get_viewdef(c.oid) ilike '%unaccent%';

  if v_dependem is not null or v_corpos is not null or v_views is not null then
    raise warning 'unaccent: NÃO movida. Dependem dela — pg_depend: [%]; funções: [%]; views: [%]',
      coalesce(v_dependem, '-'), coalesce(v_corpos, '-'), coalesce(v_views, '-');
    return;
  end if;

  create schema if not exists extensions;
  begin
    alter extension unaccent set schema extensions;
    raise notice 'unaccent: movida de public para extensions';
  exception when insufficient_privilege then
    -- No Supabase a extensão pode pertencer a outro papel. Aí quem move
    -- é o painel (Database → Extensions → unaccent → schema).
    raise warning 'unaccent: sem permissão para mover (dona: outro papel). Mova pelo painel: Database -> Extensions';
  end;
end $$;

select e.extname, n.nspname as schema_atual
  from pg_extension e join pg_namespace n on n.oid = e.extnamespace
 where e.extname = 'unaccent';

-- Esperado: schema_atual = extensions (ou nenhuma linha, se a extensão
-- não está instalada).
--
-- ---------- para desfazer ----------
--   alter extension unaccent set schema public;
