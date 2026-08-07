-- ============================================================
--  Cache de busca compartilhado, em cima da `midias`
--
--  PARA REVISAR E RODAR no editor SQL do painel. Depende do midias.sql.
--
--  ---------- por que NÃO é uma tabela nova de cache ----------
--  A ideia original era uma `search_cache` com `payload jsonb`: o
--  navegador guarda ali a resposta crua da API e os outros leem. O
--  próprio midias.sql já tinha escrito por que isso não pode existir
--  deste jeito:
--
--    "Quem manda o título, a sinopse e os gêneros para cá é o NAVEGADOR.
--     Um cliente adulterado pode chamar esta função com um id externo
--     legítimo e o conteúdo que quiser. (…) E como a tabela é
--     compartilhada, isso é escrita de uma pessoa aparecendo na tela
--     das outras."
--
--  A resposta que aquele arquivo deu foi: escrita REVOGADA, uma porta
--  `security definer` só, e o id externo conferido. Um `payload` livre
--  reabriria exatamente o que ele fechou — e pior, porque JSON solto não
--  tem nem id para conferir.
--
--  Então o cache compartilhado é a `midias`, que já existe e já foi
--  criada com esta frase no cabeçalho: "toda busca repete uma requisição
--  que outra pessoa já fez ontem".
--
--  O que este arquivo acrescenta:
--    1. `total` e `pub` — sem eles a sugestão servida do cache viria sem
--       a contagem de capítulos, que é o motivo de escolher a sugestão.
--    2. `vezes_buscada` / `buscada_em` — o contador de busca popular.
--    3. `buscas` — termo procurado -> QUAIS linhas de `midias` responderam.
--       Guarda ids, nunca texto. É o que limita o estrago: o pior que um
--       cliente adulterado consegue é apontar um termo para obras
--       erradas do catálogo, e não injetar conteúdo nenhum.
--
--  ---------- e a expiração ----------
--  Vale na LEITURA: linha velha é ignorada e a busca acontece de novo.
--  Não há rotina apagando nada, e não é preguiça — apagar linha de uma
--  tabela compartilhada pelo cliente exigiria dar DELETE a todo mundo,
--  isto é, qualquer conta podendo limpar o cache de todas.
-- ============================================================


-- ------------------------------------------------------------
-- 1) O que faltava em `midias` para ela servir de cache de busca
-- ------------------------------------------------------------
-- O midias.sql deixou `total` e `pub` de fora com um motivo escrito:
-- "coluna que nasce sem ninguém escrevendo nela é o erro que este
-- repositório já cometeu uma vez — `pub_status` existiu por anos assim".
--
-- O motivo deixou de valer: agora HÁ quem escreva. `buscarSugestoes` já
-- traz o total e a situação na mesma resposta em que traz título e capa,
-- e é essa resposta que vira linha aqui.
alter table public.midias
  add column if not exists total integer,
  add column if not exists pub   text;

alter table public.midias drop constraint if exists midias_pub_check;
alter table public.midias
  add constraint midias_pub_check
  check (pub is null or pub in ('lancamento', 'finalizada', 'pausada'));

-- Teto igual ao de `obras.last_chapter`. Um total de bilhões não é obra,
-- é campo digitado errado — e aqui ele apareceria na tela de todo mundo.
alter table public.midias drop constraint if exists midias_total_check;
alter table public.midias
  add constraint midias_total_check
  check (total is null or (total >= 0 and total <= 99999));

-- ---------- o contador ----------
alter table public.midias
  add column if not exists vezes_buscada integer not null default 0,
  add column if not exists buscada_em    timestamptz;


-- ------------------------------------------------------------
-- 2) Atualizar o total: MAIOR GANHA
-- ------------------------------------------------------------
-- A `vincular_midia` usa "primeiro que escreve ganha" e está certa para
-- título, sinopse e gêneros: são fatos que não mudam, e a regra impede
-- que alguém sobrescreva o que já está lá.
--
-- Para o TOTAL essa regra estaria errada. O número CRESCE — capítulo novo
-- sai toda semana —, e congelá-lo no que a primeira pessoa viu deixaria
-- o catálogo eternamente atrasado.
--
-- E "último que escreve ganha" também não serve: uma fonte que responde
-- mal (o AniList devolvendo 0 para obra em lançamento) rebaixaria o
-- total de todo mundo. É o mesmo defeito que o app já tratou no cliente
-- — ver `aplicarConferida` em lib/novidades.js, e o teste chamado "NÃO
-- rebaixa um total maior do que o app já tem".
--
-- Então: maior ganha, e nulo nunca sobrescreve número.
--
-- `pub` é diferente e pode simplesmente ser atualizado: ele MUDA de
-- verdade (lançamento -> finalizada), não é monotônico, e errá-lo custa
-- um selo errado no card, não uma contagem errada.
create or replace function public.registrar_total(
  p_midia uuid,
  p_total integer default null,
  p_pub   text    default null
)
returns void
language sql
security definer
set search_path to 'public'
as $function$
  update public.midias
     set total = case
                   when p_total is null then total
                   when total is null then p_total
                   else greatest(total, p_total)
                 end,
         pub = coalesce(p_pub, pub),
         atualizado_em = now()
   where id = p_midia
     and (p_total is null or (p_total >= 0 and p_total <= 99999))
     and (p_pub is null or p_pub in ('lancamento', 'finalizada', 'pausada'));
$function$;

-- ---------- a tranca que quase faltou ----------
-- O `revoke ... from public` NÃO é redundante com o `grant` de baixo: o
-- PostgreSQL dá EXECUTE a PUBLIC em toda função nova, então sem ele o
-- `anon` — a chave publicável, quem nem tem login — poderia chamar isto.
-- Medido no PG16 local antes de existir esta linha: o anon gravou uma
-- linha na tabela compartilhada, e o `grant to authenticated` não
-- impediu nada porque PUBLIC já tinha o direito.
revoke execute on function public.registrar_total(uuid, integer, text) from public;
grant execute on function public.registrar_total(uuid, integer, text) to authenticated;


-- ------------------------------------------------------------
-- 3) O contador de busca
-- ------------------------------------------------------------
-- Função separada, e só ela: NÃO recebe conteúdo nenhum, só o id da
-- linha. Um cliente adulterado consegue inflar o contador de uma obra —
-- e é só isso que consegue, porque não há mais nada para passar.
--
-- O contador serve para saber o que vale manter quente. Não vira ranking
-- na tela: "as obras mais buscadas do app" é um dado que ninguém pediu
-- para ver e que revela o que as pessoas procuram.
create or replace function public.marcar_busca(p_midia uuid)
returns void
language sql
security definer
set search_path to 'public'
as $function$
  update public.midias
     set vezes_buscada = vezes_buscada + 1,
         buscada_em = now()
   where id = p_midia;
$function$;

revoke execute on function public.marcar_busca(uuid) from public;
grant execute on function public.marcar_busca(uuid) to authenticated;


-- ------------------------------------------------------------
-- 4) `buscas` — o termo e o que ele respondeu
-- ------------------------------------------------------------
-- ---------- guarda IDS, nunca texto ----------
-- É a diferença entre isto e a `search_cache` de `payload` livre. O que
-- entra aqui é uma lista de uuids que TÊM de existir em `midias` (a
-- função do bloco 5 confere), então o pior que um cliente adulterado
-- consegue é apontar "berserk" para obras erradas do catálogo. Não dá
-- para injetar título, sinopse, HTML nem link.
--
-- ---------- o termo é público, e isso é uma escolha ----------
-- Qualquer conta lê esta tabela, então a lista de termos procurados no
-- app fica visível para quem tem login. NÃO há `user_id` em lugar
-- nenhum, de propósito: sem ele, o que se sabe é "alguém procurou
-- berserk", nunca "o fulano procurou". Guardar quem procurou o quê seria
-- um histórico de busca por pessoa, que é exatamente o tipo de dado que
-- este app não coleta.
create table if not exists public.buscas (
  -- já normalizado pelo app (lib/buscaCache.js -> chaveDeBusca): sem
  -- acento, minúsculo, espaços colapsados. Normalizar aqui de novo
  -- daria uma segunda definição de "mesma busca", e as duas divergiriam.
  termo   text        not null,
  tipo    text        not null,
  midias  uuid[]      not null,
  vezes   integer     not null default 1,
  em      timestamptz not null default now()
);

alter table public.buscas drop constraint if exists buscas_pkey cascade;
alter table public.buscas add constraint buscas_pkey primary key (termo, tipo);

alter table public.buscas
  drop constraint if exists buscas_tipo_check,
  drop constraint if exists buscas_termo_check,
  drop constraint if exists buscas_midias_check;

alter table public.buscas
  add constraint buscas_tipo_check
    check (tipo in ('manga', 'serie', 'dorama', 'anime', 'filme', 'livro')),
  -- O mesmo mínimo do app (MINIMO = 3 em lib/buscaCache.js). O teto
  -- existe porque a tabela é compartilhada: termo de 2 MB é problema de
  -- todo mundo, como diz o midias.sql sobre o título.
  add constraint buscas_termo_check
    check (char_length(termo) between 3 and 200),
  -- Cinco é o que `buscarSugestoes` pede por padrão. Sem teto, uma
  -- chamada poderia guardar o catálogo inteiro numa linha só.
  add constraint buscas_midias_check
    check (array_length(midias, 1) between 1 and 20);


-- ------------------------------------------------------------
-- 5) RLS de `buscas`
-- ------------------------------------------------------------
alter table public.buscas enable row level security;

drop policy if exists "cache de busca: leitura para quem tem conta" on public.buscas;
create policy "cache de busca: leitura para quem tem conta"
  on public.buscas for select to authenticated using (true);

-- A mesma segunda tranca da `midias`, pelo mesmo motivo escrito lá: o
-- Supabase dá `grant all` em public por padrão, e hoje quem barra a
-- escrita é só a ausência de policy. Se alguém criar uma permissiva por
-- engano daqui a seis meses, este revoke continua de pé.
revoke insert, update, delete, truncate on public.buscas from anon, authenticated;


-- ------------------------------------------------------------
-- 6) A única porta de escrita
-- ------------------------------------------------------------
-- Confere que TODO id existe em `midias` antes de gravar. É esta linha
-- que transforma "guardo o que o cliente mandar" em "guardo uma
-- referência ao catálogo": não há como inventar um id, e não há campo
-- de texto para preencher.
--
-- `vezes` acumula em vez de ser sobrescrito — é o `search_count` que a
-- ideia original pedia, e é ele que diz o que vale manter quente.
create or replace function public.registrar_busca(
  p_termo  text,
  p_tipo   text,
  p_midias uuid[]
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  validos uuid[];
begin
  if p_termo is null or p_midias is null or array_length(p_midias, 1) is null then
    return;
  end if;

  -- Só os que existem, e na ORDEM em que vieram: a ordem é o resultado
  -- da busca (relevância), e reordenar aqui entregaria a lista certa na
  -- sequência errada.
  select array_agg(x.id order by x.pos)
    into validos
    from unnest(p_midias) with ordinality as x(id, pos)
   where exists (select 1 from public.midias m where m.id = x.id);

  if validos is null or array_length(validos, 1) is null then
    return;
  end if;

  insert into public.buscas (termo, tipo, midias)
  values (p_termo, p_tipo, validos)
  on conflict (termo, tipo) do update
    set midias = excluded.midias,
        vezes  = public.buscas.vezes + 1,
        em     = now();
end;
$function$;

revoke execute on function public.registrar_busca(text, text, uuid[]) from public;
grant execute on function public.registrar_busca(text, text, uuid[]) to authenticated;


-- ------------------------------------------------------------
-- 7) A leitura, com a validade aplicada AQUI
-- ------------------------------------------------------------
-- A expiração vale na leitura e não em rotina de limpeza: apagar linha
-- desta tabela pelo cliente exigiria dar DELETE a todo mundo — qualquer
-- conta podendo limpar o cache de todas. Linha velha simplesmente não é
-- devolvida, e a próxima gravação a substitui.
--
-- Sete dias: o catálogo muda devagar, e o total defasado é corrigido
-- pela conferida de novidades e pelo `registrar_total` acima.
create or replace function public.busca_em_cache(
  p_termo text,
  p_tipo  text,
  p_dias  integer default 7
)
returns table (
  id uuid, titulo text, titulo_alt text[], sinopse text, capa_url text,
  generos text[], ano integer, adulto boolean, ids_externos jsonb,
  total integer, pub text
)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select m.id, m.titulo, m.titulo_alt, m.sinopse, m.capa_url,
         m.generos, m.ano, m.adulto, m.ids_externos, m.total, m.pub
    from public.buscas b
    join unnest(b.midias) with ordinality as x(mid, pos) on true
    join public.midias m on m.id = x.mid
   where b.termo = p_termo
     and b.tipo = p_tipo
     and b.em > now() - make_interval(days => greatest(1, coalesce(p_dias, 7)))
   order by x.pos;
$function$;

revoke execute on function public.busca_em_cache(text, text, integer) from public;
grant execute on function public.busca_em_cache(text, text, integer) to authenticated;


-- ------------------------------------------------------------
-- 8) De quebra: a mesma tranca faltava na `vincular_midia`
-- ------------------------------------------------------------
-- ESTE BLOCO É INDEPENDENTE — dá para apagar sem afetar o cache.
--
-- Achei escrevendo o bloco 2. O midias.sql termina com um
-- `grant execute ... to authenticated` e nenhum revoke, e o PostgreSQL
-- já tinha dado EXECUTE a PUBLIC — então a `vincular_midia` está
-- chamável pelo `anon` desde o dia em que foi criada. Medido no PG16
-- local: o anon gravou numa tabela compartilhada por essa porta.
--
-- Na prática significa que qualquer pessoa com a anon key (que é
-- publicável por design, vai no JavaScript) pode criar linha no
-- catálogo sem ter conta. A regra "primeiro que escreve ganha" limita o
-- estrago a obra ainda não catalogada, mas não precisa nem disso: o
-- catálogo só é escrito por quem está salvando uma obra, e para salvar
-- é preciso ter conta.
-- Dentro de um DO porque a assinatura tem onze parâmetros e um
-- `revoke` numa função que não existe ABORTA o arquivo inteiro. Quem
-- rodar isto sem ter rodado o midias.sql merece o resto do arquivo
-- funcionando, não um erro na linha 330.
do $$
begin
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = 'vincular_midia'
  ) then
    execute 'revoke execute on function public.vincular_midia('
         || 'jsonb, text, text, text[], text, text, text[], integer, text, boolean, text'
         || ') from public';
  end if;
end $$;


-- ------------------------------------------------------------
-- 9) Relatório
-- ------------------------------------------------------------
select
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'midias'
      and column_name in ('total', 'pub', 'vezes_buscada', 'buscada_em')) as colunas_midias,
  (select count(*) from information_schema.tables
    where table_schema = 'public' and table_name = 'buscas')              as tabela_buscas,
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'buscas')                 as politicas_buscas,
  (select relrowsecurity from pg_class
    where oid = 'public.buscas'::regclass)                                as rls_ligada,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('registrar_total','marcar_busca','registrar_busca','busca_em_cache'))
                                                                          as funcoes,
  -- Zero é o esperado: a escrita direta continua revogada, e toda
  -- gravação passa pelas funções acima.
  (select count(*) from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'buscas'
      and grantee in ('anon', 'authenticated')
      and privilege_type in ('INSERT', 'UPDATE', 'DELETE'))               as escrita_solta,
  -- Contagem de vazamento: o `anon` NÃO pode executar nenhuma das
  -- quatro. Sem o `revoke from public`, o PostgreSQL dá esse direito
  -- sozinho — e foi assim que o anon gravou na tabela compartilhada num
  -- teste local antes daquela linha existir.
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('registrar_total','marcar_busca','registrar_busca','busca_em_cache')
      and has_function_privilege('anon', p.oid, 'EXECUTE'))               as anon_executa,
  -- idem para a porta do catálogo, consertada no bloco 8
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'vincular_midia'
      and has_function_privilege('anon', p.oid, 'EXECUTE'))               as anon_no_catalogo,
  -- nasce vazia: nada é preenchido para trás
  (select count(*) from public.buscas)                                    as termos_guardados,
  (select count(*) from public.midias where total is not null)            as midias_com_total;


-- Esperado: colunas_midias 4, tabela_buscas 1, politicas_buscas 1,
--           rls_ligada true, funcoes 4, escrita_solta 0,
--           anon_executa 0, anon_no_catalogo 0,
--           termos_guardados 0, midias_com_total 0.
--
-- `escrita_solta` e `anon_executa` são contagens de vazamento: as duas
-- têm de ser ZERO.
--
-- Para desfazer:
--   drop function if exists public.busca_em_cache(text, text, integer);
--   drop function if exists public.registrar_busca(text, text, uuid[]);
--   drop function if exists public.marcar_busca(uuid);
--   drop function if exists public.registrar_total(uuid, integer, text);
--   drop table if exists public.buscas;
--   alter table public.midias
--     drop column if exists total, drop column if exists pub,
--     drop column if exists vezes_buscada, drop column if exists buscada_em;
