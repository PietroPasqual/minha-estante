-- ============================================================
--  Índice reverso global de episódios (`midias_episodios`)
--
--  PARA REVISAR E RODAR no editor SQL do painel. Não depende de nenhum
--  outro arquivo. Pode rodar mais de uma vez: tudo é "if not exists",
--  "or replace" ou "drop antes de criar".
--
--  ---------- por que ele existe ----------
--  A Netflix publica `T2:E4 - A Queda` sem o nome da série; o
--  Crunchyroll, só `A Queda`. O TMDB não tem `/search/episode`: a
--  `/search/tv` procura NOME DE SÉRIE, nunca título de episódio. Então
--  o app só sabia achar a série quando ela já estava na estante de quem
--  assistia — e uma série fora da estante nunca virava o pop-up "quer
--  adicionar?".
--
--  Esta tabela é o `/search/episode` que o TMDB não tem: cada temporada
--  que a `buscar-tmdb` baixa para QUALQUER conta vira linhas aqui, com o
--  título normalizado em pt-BR e en-US. A próxima pessoa que assistir
--  aquele episódio é achada pelo título, em milissegundos.
--
--  ---------- quem escreve, e por que só ele ----------
--  Tabela COMPARTILHADA: o que uma conta grava aparece para todas. Por
--  isso a escrita é só da `buscar-tmdb` (e da `semear-episodios`, que
--  enche o índice antes de alguém pedir), com a `service_role`, e só com
--  o que o TMDB respondeu — o nome da série inclusive, que a função
--  busca no TMDB e NUNCA aceita do app. `anon` e `authenticated` não
--  têm INSERT, UPDATE nem DELETE (mesma regra da `midias` no
--  catalogo-verificado.sql): um cliente adulterado não consegue fazer o
--  episódio de uma série apontar para outra na tela de todo mundo.
--
--  Leitura: só conta logada, e só pela RPC `buscar_episodio_reverso`
--  ou por SELECT direto — os dois respeitam a RLS abaixo.
-- ============================================================


-- ------------------------------------------------------------
-- 1) A tabela
-- ------------------------------------------------------------
create table if not exists public.midias_episodios (
  tmdb_id       text        not null check (tmdb_id ~ '^[0-9]{1,10}$'),
  temporada     integer     not null check (temporada >= 1),
  episodio      integer     not null check (episodio >= 1),
  serie_nome_pt text        not null check (length(serie_nome_pt) between 1 and 300),
  serie_nome_en text                 check (serie_nome_en is null or length(serie_nome_en) <= 300),
  serie_tipo    text        not null default 'serie'
                check (serie_tipo in ('serie', 'anime', 'dorama')),
  nome_pt       text        not null check (length(nome_pt) between 1 and 300),
  nome_pt_norm  text        not null check (length(nome_pt_norm) <= 300),
  nome_en       text                 check (nome_en is null or length(nome_en) <= 300),
  nome_en_norm  text                 check (nome_en_norm is null or length(nome_en_norm) <= 300),
  duracao_min   integer     check (duracao_min is null or duracao_min > 0),
  atualizado_em timestamptz not null default now(),
  primary key (tmdb_id, temporada, episodio)
);

comment on table public.midias_episodios is
  'Índice reverso de episódios do TMDB (título -> série). Só a buscar-tmdb (service_role) escreve.';


-- ------------------------------------------------------------
-- 2) Índices da busca reversa
-- ------------------------------------------------------------
-- Netflix: temporada + episódio + título.
create index if not exists idx_midias_ep_te_pt
  on public.midias_episodios (temporada, episodio, nome_pt_norm);
create index if not exists idx_midias_ep_te_en
  on public.midias_episodios (temporada, episodio, nome_en_norm)
  where nome_en_norm is not null;

-- Crunchyroll / sem T:E: só o título.
create index if not exists idx_midias_ep_pt
  on public.midias_episodios (nome_pt_norm);
create index if not exists idx_midias_ep_en
  on public.midias_episodios (nome_en_norm)
  where nome_en_norm is not null;


-- ------------------------------------------------------------
-- 3) RLS e permissões: leitura para conta logada, escrita para ninguém
-- ------------------------------------------------------------
alter table public.midias_episodios enable row level security;

revoke all on public.midias_episodios from public, anon, authenticated;
grant select on public.midias_episodios to authenticated;

drop policy if exists "midias_episodios_select_auth" on public.midias_episodios;
create policy "midias_episodios_select_auth"
  on public.midias_episodios
  for select
  to authenticated
  using (true);

-- Sem política de INSERT/UPDATE/DELETE de propósito: com a RLS ligada,
-- isso é "ninguém", e a `service_role` (que ignora RLS) é a única porta.


-- ------------------------------------------------------------
-- 4) A consulta da busca reversa
-- ------------------------------------------------------------
-- `security invoker`: roda com os direitos de quem chama, então a RLS e
-- o GRANT acima continuam valendo — a função não abre nada que o SELECT
-- direto não abriria. Ela existe para a `buscar-tmdb` não ter de montar
-- um `or=(...)` do PostgREST com texto vindo do celular.
--
-- O título chega JÁ normalizado (mesma regra do app: sem acento,
-- minúsculo, só a-z0-9 e espaço), e é conferido de novo aqui.
--
-- Sem temporada/episódio (Crunchyroll), a duração filtra com folga de
-- 4 min, e linha sem duração conhecida passa — quem decide é o app.
create or replace function public.buscar_episodio_reverso(
  p_titulo_norm text,
  p_temporada   integer default null,
  p_episodio    integer default null,
  p_duracao_min integer default null
)
returns table (
  tmdb_id       text,
  serie_nome_pt text,
  serie_nome_en text,
  serie_tipo    text,
  temporada     integer,
  episodio      integer,
  nome_pt       text,
  nome_en       text,
  duracao_min   integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select e.tmdb_id, e.serie_nome_pt, e.serie_nome_en, e.serie_tipo,
         e.temporada, e.episodio, e.nome_pt, e.nome_en, e.duracao_min
  from public.midias_episodios e
  where length(p_titulo_norm) between 2 and 300
    -- `{2,300}` não serve: o regex do Postgres para em 255 repetições.
    and p_titulo_norm ~ '^[a-z0-9 ]+$'
    and (e.nome_pt_norm = p_titulo_norm or e.nome_en_norm = p_titulo_norm)
    and (p_temporada is null or e.temporada = p_temporada)
    and (p_episodio  is null or e.episodio  = p_episodio)
    and (
      p_duracao_min is null
      or (p_temporada is not null and p_episodio is not null)
      or e.duracao_min is null
      or abs(e.duracao_min - p_duracao_min) <= 4
    )
  order by e.atualizado_em desc
  limit 10
$$;

revoke all on function public.buscar_episodio_reverso(text, integer, integer, integer)
  from public, anon;
grant execute on function public.buscar_episodio_reverso(text, integer, integer, integer)
  to authenticated;


-- ------------------------------------------------------------
-- 5) Conferência
-- ------------------------------------------------------------
-- Deve mostrar: rls = true, e nenhum privilégio de escrita para anon ou
-- authenticated.
select
  c.relrowsecurity as rls,
  (select string_agg(distinct privilege_type || ' ' || grantee, ', ')
     from information_schema.role_table_grants g
    where g.table_schema = 'public'
      and g.table_name = 'midias_episodios'
      and g.grantee in ('anon', 'authenticated')) as privilegios_de_clientes
from pg_class c
where c.oid = 'public.midias_episodios'::regclass;
