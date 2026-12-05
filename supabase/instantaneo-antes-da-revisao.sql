-- ============================================================
--  Instantâneo de produção ANTES da revisão de segurança de 23/09/2026
--
--  Rode uma vez, antes da fase 1 do docs/seguranca/SECURITY-PRODUCTION-CHECKLIST.md.
--  Copia para `interno.instantaneo_antes_da_revisao`, DENTRO do banco,
--  o que as migrações vão mudar: a definição exata de cada função de
--  `public` com seus grants, as políticas de `public` e `storage`, os
--  grants de tabela e de coluna, os índices de `midias` e o schema das
--  extensões. É o "como era" para desfazer qualquer passo sem depender de
--  cópia manual — nenhum texto passa por fora do banco.
--
--  Não guarda dado de ninguém: só definições. Idempotente: numa segunda
--  execução, o instantâneo que já existe NÃO é sobrescrito (o "antes"
--  tem de continuar sendo o antes).
--
--  Para ler depois (exemplo, a função como era):
--    select definicao, acl from interno.instantaneo_antes_da_revisao
--     where tipo = 'funcao' and nome = 'estante_publica(uuid)';
-- ============================================================

create schema if not exists interno;
revoke all on schema interno from public;
revoke all on schema interno from anon, authenticated;

create table if not exists interno.instantaneo_antes_da_revisao (
  tipo      text        not null,
  nome      text        not null,
  definicao text,
  acl       text,
  em        timestamptz not null default now(),
  primary key (tipo, nome)
);
alter table interno.instantaneo_antes_da_revisao enable row level security;
revoke all on interno.instantaneo_antes_da_revisao from public, anon, authenticated;

insert into interno.instantaneo_antes_da_revisao (tipo, nome, definicao, acl)
select x.tipo, x.nome, x.definicao, x.acl
  from (
    -- funções (só as normais: agregado não tem pg_get_functiondef)
    select 'funcao' as tipo, p.oid::regprocedure::text as nome,
           pg_get_functiondef(p.oid) as definicao, p.proacl::text as acl
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind = 'f'
    union all
    -- políticas, com todos os campos (dá para recriar cada uma)
    select 'politica', pol.schemaname || '.' || pol.tablename || ' ' || pol.policyname,
           row_to_json(pol)::text, null
      from pg_policies pol
     where pol.schemaname in ('public', 'storage')
    union all
    -- grants de tabela
    select 'grant_tabela', c.oid::regclass::text, null, c.relacl::text
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p')
    union all
    -- grants por coluna (o catalogo-com-fronteira.sql passa a usá-los em midias)
    select 'grant_coluna', a.attrelid::regclass::text || '.' || a.attname, null, a.attacl::text
      from pg_attribute a join pg_class c on c.oid = a.attrelid
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and a.attnum > 0 and not a.attisdropped and a.attacl is not null
    union all
    -- índices de midias (o catalogo-com-fronteira.sql troca dois)
    select 'indice', i.indexname, i.indexdef, null
      from pg_indexes i
     where i.schemaname = 'public' and i.tablename = 'midias'
    union all
    select 'extensao', e.extname, n.nspname, null
      from pg_extension e join pg_namespace n on n.oid = e.extnamespace
  ) x
 where not exists (select 1 from interno.instantaneo_antes_da_revisao);

-- Esperado: linhas > 0, e `em` de quando rodou pela PRIMEIRA vez.
select tipo, count(*) as linhas, min(em) as em
  from interno.instantaneo_antes_da_revisao
 group by tipo order by tipo;
