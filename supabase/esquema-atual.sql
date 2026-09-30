-- ============================================================
--  RETRATO das tabelas e funções em produção — 2026-08-20
--
--  GERADO por supabase/gerar-esquema-atual.sql, lendo o catálogo do
--  Postgres. Não edite à mão: rode o gerador de novo.
--
--  Para um dump do próprio Postgres, sem intermediário:
--      npx supabase db dump -f supabase/esquema.sql --schema public
-- ============================================================


-- ============================================================
--  Tabelas
-- ============================================================

create table if not exists public.amizades (
  id         uuid                     not null default gen_random_uuid(),
  de         uuid                     not null,
  para       uuid                     not null,
  status     text                     not null default 'pendente'::text,
  created_at timestamp with time zone not null default now()
);

create table if not exists public.atividades (
  id         uuid                     not null default gen_random_uuid(),
  user_id    uuid                     not null default auth.uid(),
  tipo       text                     not null,
  obra_id    uuid                    ,
  midia_id   uuid                    ,
  dados      jsonb                    not null default '{}'::jsonb,
  created_at timestamp with time zone not null default now(),
  colecao    text                    ,
  repost_de  uuid                    
);

create table if not exists public.buscas (
  termo  text                     not null,
  tipo   text                     not null,
  midias uuid[]                   not null,
  vezes  integer                  not null default 1,
  em     timestamp with time zone not null default now()
);

create table if not exists public.colecoes (
  user_id      uuid                     not null default auth.uid(),
  nome         text                     not null,
  visibilidade text                     not null default 'privada'::text,
  share_id     uuid                     not null default gen_random_uuid(),
  created_at   timestamp with time zone not null default now()
);

create table if not exists public.comentarios (
  id           uuid                     not null default gen_random_uuid(),
  atividade_id uuid                     not null,
  user_id      uuid                     not null default auth.uid(),
  texto        text                    ,
  imagem_url   text                    ,
  created_at   timestamp with time zone not null default now()
);

create table if not exists public.curtidas (
  obra_id    uuid                     not null,
  user_id    uuid                     not null default auth.uid(),
  created_at timestamp with time zone not null default now()
);

create table if not exists public.curtidas_atividade (
  atividade_id uuid                     not null,
  user_id      uuid                     not null default auth.uid(),
  created_at   timestamp with time zone not null default now()
);

create table if not exists public.erros (
  id         uuid                     not null default gen_random_uuid(),
  mensagem   text                     not null,
  pilha      text                    ,
  url        text                    ,
  agente     text                    ,
  contexto   text                    ,
  created_at timestamp with time zone not null default now()
);

create table if not exists public.grupo_membros (
  grupo_id  uuid                     not null,
  user_id   uuid                     not null,
  papel     text                     not null default 'membro'::text,
  entrou_em timestamp with time zone not null default now()
);

create table if not exists public.grupo_mensagens (
  id         uuid                     not null default gen_random_uuid(),
  grupo_id   uuid                     not null,
  de         uuid                     not null default auth.uid(),
  texto      text                     not null,
  created_at timestamp with time zone not null default now()
);

create table if not exists public.grupos (
  id         uuid                     not null default gen_random_uuid(),
  nome       text                     not null,
  dono       uuid                     not null default auth.uid(),
  emoji      text                     default '📚'::text,
  created_at timestamp with time zone not null default now()
);

create table if not exists public.leituras (
  id         uuid                     not null default gen_random_uuid(),
  user_id    uuid                     not null default auth.uid(),
  obra_id    uuid                    ,
  delta      numeric                  not null,
  created_at timestamp with time zone not null default now()
);

create table if not exists public.mensagens (
  id         uuid                     not null default gen_random_uuid(),
  de         uuid                     not null default auth.uid(),
  para       uuid                     not null,
  texto      text                     not null,
  created_at timestamp with time zone not null default now()
);

create table if not exists public.metas (
  user_id    uuid                     not null default auth.uid(),
  alvo       integer                  not null default 30,
  semana     date                     not null,
  lidos      integer                  not null default 0,
  updated_at timestamp with time zone not null default now()
);

create table if not exists public.midias (
  id                   uuid                     not null default gen_random_uuid(),
  tipo                 text                     not null default 'manga'::text,
  titulo               text                     not null,
  titulo_alt           text[]                   not null default '{}'::text[],
  sinopse              text                    ,
  capa_url             text                    ,
  generos              text[]                   not null default '{}'::text[],
  ano                  integer                 ,
  temporada_lancamento text                    ,
  adulto               boolean                  not null default false,
  ids_externos         jsonb                    not null default '{}'::jsonb,
  fonte                text                    ,
  atualizado_em        timestamp with time zone not null default now(),
  criado_em            timestamp with time zone not null default now(),
  total                integer                 ,
  pub                  text                    ,
  vezes_buscada        integer                  not null default 0,
  buscada_em           timestamp with time zone
);

create table if not exists public.obras (
  id               uuid                     not null default gen_random_uuid(),
  user_id          uuid                     not null default auth.uid(),
  name             text                     not null,
  link             text                    ,
  chapter          numeric                  default 0,
  status           text                     not null default 'lendo'::text,
  favorite         boolean                  not null default false,
  created_at       timestamp with time zone not null default now(),
  updated_at       timestamp with time zone not null default now(),
  rating           numeric                 ,
  cover_url        text                    ,
  tags             text[]                   not null default '{}'::text[],
  last_chapter     numeric                 ,
  first_chapter    numeric                 ,
  serie            text                    ,
  compartilhada_de uuid                    ,
  pub_status       text                     not null default 'lancamento'::text,
  tipo             text                     not null default 'manga'::text,
  temporada        integer                 ,
  volumes          jsonb                   ,
  midia_id         uuid                    ,
  releituras       jsonb                    not null default '[]'::jsonb,
  finalizacoes     jsonb                    not null default '[]'::jsonb,
  resenha          text                    ,
  resenha_spoiler  boolean                  not null default false
);

create table if not exists public.obras_notas (
  obra_id    uuid                     not null,
  user_id    uuid                     not null default auth.uid(),
  texto      text                    ,
  updated_at timestamp with time zone not null default now()
);

create table if not exists public.perfis (
  user_id      uuid   not null default auth.uid(),
  display_name text  ,
  username     text  ,
  avatar_url   text  ,
  bio          text  ,
  feed_tipos   text[] not null default ARRAY['iniciou'::text, 'finalizou'::text],
  visibilidade text   not null default 'publico'::text,
  titulo       text  
);

create table if not exists public.perfis_share (
  user_id       uuid    not null default auth.uid(),
  share_id      uuid    not null default gen_random_uuid(),
  share_enabled boolean not null default false
);

create table if not exists public.push_inscricoes (
  id         uuid                     not null default gen_random_uuid(),
  user_id    uuid                     not null,
  endpoint   text                     not null,
  p256dh     text                     not null,
  auth       text                     not null,
  created_at timestamp with time zone not null default now()
);

create table if not exists public.seguidores (
  seguidor   uuid                     not null default auth.uid(),
  seguido    uuid                     not null,
  created_at timestamp with time zone not null default now()
);

create table if not exists public.visitas (
  dono  uuid   not null,
  total bigint not null default 0
);


-- ============================================================
--  Chaves, constraints e índices
--  Na ordem em que podem ser aplicados: primárias e únicas, os
--  índices, e só então as estrangeiras e os checks.
-- ============================================================

alter table public.amizades
  add constraint amizades_de_para_key UNIQUE (de, para);
alter table public.amizades
  add constraint amizades_pkey PRIMARY KEY (id);
alter table public.atividades
  add constraint atividades_pkey PRIMARY KEY (id);
alter table public.buscas
  add constraint buscas_pkey PRIMARY KEY (termo, tipo);
alter table public.colecoes
  add constraint colecoes_pkey PRIMARY KEY (user_id, nome);
alter table public.colecoes
  add constraint colecoes_share_id_key UNIQUE (share_id);
alter table public.comentarios
  add constraint comentarios_pkey PRIMARY KEY (id);
alter table public.curtidas
  add constraint curtidas_pkey PRIMARY KEY (obra_id, user_id);
alter table public.curtidas_atividade
  add constraint curtidas_atividade_pkey PRIMARY KEY (atividade_id, user_id);
alter table public.erros
  add constraint erros_pkey PRIMARY KEY (id);
alter table public.grupo_membros
  add constraint grupo_membros_pkey PRIMARY KEY (grupo_id, user_id);
alter table public.grupo_mensagens
  add constraint grupo_mensagens_pkey PRIMARY KEY (id);
alter table public.grupos
  add constraint grupos_pkey PRIMARY KEY (id);
alter table public.leituras
  add constraint leituras_pkey PRIMARY KEY (id);
alter table public.mensagens
  add constraint mensagens_pkey PRIMARY KEY (id);
alter table public.metas
  add constraint metas_pkey PRIMARY KEY (user_id);
alter table public.midias
  add constraint midias_pkey PRIMARY KEY (id);
alter table public.obras
  add constraint obras_pkey PRIMARY KEY (id);
alter table public.obras_notas
  add constraint obras_notas_pkey PRIMARY KEY (obra_id);
alter table public.perfis
  add constraint perfis_pkey PRIMARY KEY (user_id);
alter table public.perfis_share
  add constraint perfis_share_pkey PRIMARY KEY (user_id);
alter table public.perfis_share
  add constraint perfis_share_share_id_key UNIQUE (share_id);
alter table public.push_inscricoes
  add constraint push_inscricoes_endpoint_key UNIQUE (endpoint);
alter table public.push_inscricoes
  add constraint push_inscricoes_pkey PRIMARY KEY (id);
alter table public.seguidores
  add constraint seguidores_pkey PRIMARY KEY (seguidor, seguido);
alter table public.visitas
  add constraint visitas_pkey PRIMARY KEY (dono);

CREATE UNIQUE INDEX amizades_par_unico ON public.amizades USING btree (LEAST(de, para), GREATEST(de, para));
CREATE INDEX amizades_para_idx ON public.amizades USING btree (para);
CREATE INDEX atividades_feed_idx ON public.atividades USING btree (user_id, created_at DESC, id DESC);
CREATE INDEX atividades_repost_de_idx ON public.atividades USING btree (repost_de) WHERE (repost_de IS NOT NULL);
CREATE UNIQUE INDEX atividades_repost_unico ON public.atividades USING btree (user_id, repost_de) WHERE ((tipo = 'repostou'::text) AND (repost_de IS NOT NULL));
CREATE INDEX comentarios_atividade_idx ON public.comentarios USING btree (atividade_id, created_at);
CREATE INDEX curtidas_atividade_user_idx ON public.curtidas_atividade USING btree (user_id);
CREATE INDEX erros_data_idx ON public.erros USING btree (created_at DESC);
CREATE INDEX grupo_membros_user_idx ON public.grupo_membros USING btree (user_id);
CREATE INDEX grupo_mensagens_grupo_idx ON public.grupo_mensagens USING btree (grupo_id, created_at);
CREATE INDEX leituras_obra_idx ON public.leituras USING btree (obra_id);
CREATE INDEX leituras_user_data_idx ON public.leituras USING btree (user_id, created_at DESC);
CREATE INDEX mensagens_de_idx ON public.mensagens USING btree (de, created_at);
CREATE INDEX mensagens_para_idx ON public.mensagens USING btree (para, created_at);
CREATE UNIQUE INDEX midias_anilist_unico ON public.midias USING btree (((ids_externos ->> 'anilist'::text))) WHERE (ids_externos ? 'anilist'::text);
CREATE INDEX midias_generos_gin ON public.midias USING gin (generos);
CREATE INDEX midias_ids_gin ON public.midias USING gin (ids_externos);
CREATE UNIQUE INDEX midias_imdb_unico ON public.midias USING btree (((ids_externos ->> 'imdb'::text))) WHERE (ids_externos ? 'imdb'::text);
CREATE UNIQUE INDEX midias_mal_unico ON public.midias USING btree (((ids_externos ->> 'mal'::text))) WHERE (ids_externos ? 'mal'::text);
CREATE UNIQUE INDEX midias_mangadex_unico ON public.midias USING btree (((ids_externos ->> 'mangadex'::text))) WHERE (ids_externos ? 'mangadex'::text);
CREATE UNIQUE INDEX midias_mangaupdates_unico ON public.midias USING btree (((ids_externos ->> 'mangaupdates'::text))) WHERE (ids_externos ? 'mangaupdates'::text);
CREATE INDEX midias_titulo_alt_gin ON public.midias USING gin (titulo_alt);
CREATE UNIQUE INDEX midias_tmdb_unico ON public.midias USING btree (((ids_externos ->> 'tmdb'::text))) WHERE (ids_externos ? 'tmdb'::text);
CREATE INDEX obras_midia_id_idx ON public.obras USING btree (midia_id) WHERE (midia_id IS NOT NULL);
CREATE INDEX obras_user_id_idx ON public.obras USING btree (user_id);
CREATE INDEX obras_notas_user_idx ON public.obras_notas USING btree (user_id);
CREATE UNIQUE INDEX perfis_username_unico ON public.perfis USING btree (lower(username)) WHERE (username IS NOT NULL);
CREATE INDEX push_inscricoes_user_idx ON public.push_inscricoes USING btree (user_id);
CREATE INDEX seguidores_seguido_idx ON public.seguidores USING btree (seguido);

alter table public.amizades
  add constraint amizades_check CHECK ((de <> para));
alter table public.amizades
  add constraint amizades_de_fkey FOREIGN KEY (de) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.amizades
  add constraint amizades_para_fkey FOREIGN KEY (para) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.amizades
  add constraint amizades_status_check CHECK ((status = ANY (ARRAY['pendente'::text, 'aceita'::text])));
alter table public.atividades
  add constraint atividades_colecao_check CHECK (((tipo = 'listou'::text) = (colecao IS NOT NULL)));
alter table public.atividades
  add constraint atividades_colecao_fkey FOREIGN KEY (user_id, colecao) REFERENCES colecoes(user_id, nome) ON DELETE CASCADE;
alter table public.atividades
  add constraint atividades_dados_check CHECK (((jsonb_typeof(dados) = 'object'::text) AND (length((dados)::text) <= 500)));
alter table public.atividades
  add constraint atividades_midia_id_fkey FOREIGN KEY (midia_id) REFERENCES midias(id) ON DELETE SET NULL;
alter table public.atividades
  add constraint atividades_obra_id_fkey FOREIGN KEY (obra_id) REFERENCES obras(id) ON DELETE CASCADE;
alter table public.atividades
  add constraint atividades_repost_de_fkey FOREIGN KEY (repost_de) REFERENCES atividades(id) ON DELETE CASCADE;
alter table public.atividades
  add constraint atividades_tipo_check CHECK ((tipo = ANY (ARRAY['adicionou'::text, 'iniciou'::text, 'finalizou'::text, 'avaliou'::text, 'releu'::text, 'favoritou'::text, 'resenhou'::text, 'listou'::text, 'conquistou'::text, 'postou'::text, 'repostou'::text])));
alter table public.atividades
  add constraint atividades_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.buscas
  add constraint buscas_midias_check CHECK (((array_length(midias, 1) >= 1) AND (array_length(midias, 1) <= 20)));
alter table public.buscas
  add constraint buscas_termo_check CHECK (((char_length(termo) >= 3) AND (char_length(termo) <= 200)));
alter table public.buscas
  add constraint buscas_tipo_check CHECK ((tipo = ANY (ARRAY['manga'::text, 'serie'::text, 'dorama'::text, 'anime'::text, 'filme'::text, 'livro'::text])));
alter table public.colecoes
  add constraint colecoes_nome_nao_vazio CHECK ((btrim(nome) <> ''::text));
alter table public.colecoes
  add constraint colecoes_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.colecoes
  add constraint colecoes_visibilidade_check CHECK ((visibilidade = ANY (ARRAY['privada'::text, 'link'::text])));
alter table public.comentarios
  add constraint comentarios_atividade_id_fkey FOREIGN KEY (atividade_id) REFERENCES atividades(id) ON DELETE CASCADE;
alter table public.comentarios
  add constraint comentarios_tem_conteudo CHECK ((((texto IS NOT NULL) AND (length(btrim(texto)) > 0)) OR (imagem_url IS NOT NULL)));
alter table public.comentarios
  add constraint comentarios_texto_tamanho CHECK (((texto IS NULL) OR (length(texto) <= 280)));
alter table public.comentarios
  add constraint comentarios_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.curtidas
  add constraint curtidas_obra_id_fkey FOREIGN KEY (obra_id) REFERENCES obras(id) ON DELETE CASCADE;
alter table public.curtidas
  add constraint curtidas_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.curtidas_atividade
  add constraint curtidas_atividade_atividade_id_fkey FOREIGN KEY (atividade_id) REFERENCES atividades(id) ON DELETE CASCADE;
alter table public.curtidas_atividade
  add constraint curtidas_atividade_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.erros
  add constraint erros_tamanho_check CHECK (((char_length(mensagem) <= 2000) AND (char_length(COALESCE(pilha, ''::text)) <= 8000) AND (char_length(COALESCE(url, ''::text)) <= 500) AND (char_length(COALESCE(agente, ''::text)) <= 300) AND (char_length(COALESCE(contexto, ''::text)) <= 200)));
alter table public.grupo_membros
  add constraint grupo_membros_grupo_id_fkey FOREIGN KEY (grupo_id) REFERENCES grupos(id) ON DELETE CASCADE;
alter table public.grupo_membros
  add constraint grupo_membros_papel_check CHECK ((papel = ANY (ARRAY['dono'::text, 'membro'::text])));
alter table public.grupo_membros
  add constraint grupo_membros_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.grupo_mensagens
  add constraint grupo_mensagens_de_fkey FOREIGN KEY (de) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.grupo_mensagens
  add constraint grupo_mensagens_grupo_id_fkey FOREIGN KEY (grupo_id) REFERENCES grupos(id) ON DELETE CASCADE;
alter table public.grupo_mensagens
  add constraint grupo_mensagens_texto_check CHECK (((char_length(texto) >= 1) AND (char_length(texto) <= 500)));
alter table public.grupos
  add constraint grupos_dono_fkey FOREIGN KEY (dono) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.grupos
  add constraint grupos_nome_check CHECK (((char_length(nome) >= 1) AND (char_length(nome) <= 60)));
alter table public.leituras
  add constraint leituras_obra_id_fkey FOREIGN KEY (obra_id) REFERENCES obras(id) ON DELETE CASCADE;
alter table public.leituras
  add constraint leituras_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.mensagens
  add constraint mensagens_de_fkey FOREIGN KEY (de) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.mensagens
  add constraint mensagens_para_fkey FOREIGN KEY (para) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.mensagens
  add constraint mensagens_texto_check CHECK (((char_length(texto) >= 1) AND (char_length(texto) <= 500)));
alter table public.metas
  add constraint metas_alvo_check CHECK (((alvo >= 1) AND (alvo <= 9999)));
alter table public.metas
  add constraint metas_lidos_check CHECK ((lidos >= 0));
alter table public.metas
  add constraint metas_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.midias
  add constraint midias_ano_check CHECK (((ano IS NULL) OR ((ano >= 1000) AND (ano <= 2200))));
alter table public.midias
  add constraint midias_capa_check CHECK (((capa_url IS NULL) OR (char_length(capa_url) <= 2000)));
alter table public.midias
  add constraint midias_generos_check CHECK ((COALESCE(array_length(generos, 1), 0) <= 12));
alter table public.midias
  add constraint midias_ids_objeto_check CHECK ((jsonb_typeof(ids_externos) = 'object'::text));
alter table public.midias
  add constraint midias_ids_texto_check CHECK ((NOT jsonb_path_exists(ids_externos, '$.*?(@.type() != "string")'::jsonpath)));
alter table public.midias
  add constraint midias_ids_vazio_check CHECK ((NOT jsonb_path_exists(ids_externos, '$.*?(@ == "")'::jsonpath)));
alter table public.midias
  add constraint midias_pub_check CHECK (((pub IS NULL) OR (pub = ANY (ARRAY['lancamento'::text, 'finalizada'::text, 'pausada'::text]))));
alter table public.midias
  add constraint midias_sinopse_check CHECK (((sinopse IS NULL) OR (char_length(sinopse) <= 5000)));
alter table public.midias
  add constraint midias_temporada_check CHECK (((temporada_lancamento IS NULL) OR (temporada_lancamento = ANY (ARRAY['WINTER'::text, 'SPRING'::text, 'SUMMER'::text, 'FALL'::text]))));
alter table public.midias
  add constraint midias_tipo_check CHECK ((tipo = ANY (ARRAY['manga'::text, 'serie'::text, 'dorama'::text, 'anime'::text, 'filme'::text, 'livro'::text])));
alter table public.midias
  add constraint midias_titulo_alt_check CHECK ((COALESCE(array_length(titulo_alt, 1), 0) <= 10));
alter table public.midias
  add constraint midias_titulo_check CHECK (((char_length(titulo) >= 1) AND (char_length(titulo) <= 300)));
alter table public.midias
  add constraint midias_total_check CHECK (((total IS NULL) OR ((total >= 0) AND (total <= 99999))));
alter table public.obras
  add constraint obras_compartilhada_de_fkey FOREIGN KEY (compartilhada_de) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.obras
  add constraint obras_finalizacoes_check CHECK (((jsonb_typeof(finalizacoes) = 'array'::text) AND (jsonb_array_length(finalizacoes) <= 100) AND (NOT jsonb_path_exists(finalizacoes, '$[*]?(@.type() != "string")'::jsonpath))));
alter table public.obras
  add constraint obras_midia_id_fkey FOREIGN KEY (midia_id) REFERENCES midias(id) ON DELETE SET NULL;
alter table public.obras
  add constraint obras_pub_status_check CHECK ((pub_status = ANY (ARRAY['lancamento'::text, 'finalizada'::text, 'pausada'::text])));
alter table public.obras
  add constraint obras_rating_check CHECK (((rating >= (0)::numeric) AND (rating <= (10)::numeric)));
alter table public.obras
  add constraint obras_releituras_check CHECK (((jsonb_typeof(releituras) = 'array'::text) AND (jsonb_array_length(releituras) <= 100) AND (NOT jsonb_path_exists(releituras, '$[*]?(@.type() != "string")'::jsonpath))));
alter table public.obras
  add constraint obras_resenha_tamanho CHECK (((resenha IS NULL) OR (length(resenha) <= 2000)));
alter table public.obras
  add constraint obras_status_check CHECK ((status = ANY (ARRAY['lendo'::text, 'comecar'::text, 'finalizado'::text, 'em_pausa'::text, 'dropado'::text])));
alter table public.obras
  add constraint obras_temporada_check CHECK (((temporada IS NULL) OR ((temporada >= 1) AND (temporada <= 99))));
alter table public.obras
  add constraint obras_tipo_check CHECK ((tipo = ANY (ARRAY['manga'::text, 'serie'::text, 'dorama'::text, 'anime'::text, 'filme'::text, 'livro'::text])));
alter table public.obras
  add constraint obras_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.obras
  add constraint obras_volumes_check CHECK (((volumes IS NULL) OR (jsonb_typeof(volumes) = 'array'::text)));
alter table public.obras_notas
  add constraint obras_notas_obra_fkey FOREIGN KEY (obra_id) REFERENCES obras(id) ON DELETE CASCADE;
alter table public.obras_notas
  add constraint obras_notas_user_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.perfis
  add constraint perfis_feed_tipos_check CHECK ((feed_tipos <@ ARRAY['adicionou'::text, 'iniciou'::text, 'finalizou'::text, 'avaliou'::text, 'releu'::text, 'favoritou'::text, 'resenhou'::text, 'listou'::text, 'conquistou'::text]));
alter table public.perfis
  add constraint perfis_titulo_tamanho CHECK (((titulo IS NULL) OR (char_length(titulo) <= 40)));
alter table public.perfis
  add constraint perfis_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.perfis
  add constraint perfis_visibilidade_check CHECK ((visibilidade = ANY (ARRAY['privado'::text, 'amigos'::text, 'publico'::text])));
alter table public.perfis_share
  add constraint perfis_share_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.push_inscricoes
  add constraint push_inscricoes_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.seguidores
  add constraint seguidores_nao_a_si_mesmo CHECK ((seguidor <> seguido));
alter table public.seguidores
  add constraint seguidores_seguido_fkey FOREIGN KEY (seguido) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.seguidores
  add constraint seguidores_seguidor_fkey FOREIGN KEY (seguidor) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.visitas
  add constraint visitas_dono_fkey FOREIGN KEY (dono) REFERENCES auth.users(id) ON DELETE CASCADE;


-- ============================================================
--  Funções (RPCs)
--
--  ---------- sobre o recuo destas funções ----------
--  No BANCO, três delas (`vincular_midia`, `notas_da_comunidade` e
--  `atividade_visivel_para`) estão gravadas com a indentação
--  destroçada: o recuo cresce a cada linha e chega a passar de cem
--  espaços, engolindo os comentários no meio do caminho. Foi um `paste`
--  com auto-indentação em algum momento, e o Postgres guarda o corpo
--  exatamente como recebeu.
--
--  Aqui elas aparecem com o recuo arrumado, para o arquivo servir para
--  ler. O SQL é o mesmo — só o espaço em branco muda. Se você rodar o
--  gerador de novo, o diff vai acusar essas linhas, e a diferença é
--  essa e só essa.
--
--  Consertar de verdade é recriar as três com o corpo limpo, no banco.
--  Não foi feito aqui porque mexer em função de produção para arrumar
--  espaço em branco é risco sem retorno — mas fica anotado, porque quem
--  abrir uma delas no painel vai achar que está corrompida.
-- ============================================================

CREATE OR REPLACE FUNCTION public.atividade_visivel_para(atividade_id uuid, quem uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.busca_em_cache(p_termo text, p_tipo text, p_dias integer DEFAULT 7)
 RETURNS TABLE(id uuid, titulo text, titulo_alt text[], sinopse text, capa_url text, generos text[], ano integer, adulto boolean, ids_externos jsonb, total integer, pub text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select m.id, m.titulo, m.titulo_alt, m.sinopse, m.capa_url,
         m.generos, m.ano, m.adulto, m.ids_externos, m.total, m.pub
    from public.buscas b
    join unnest(b.midias) with ordinality as x(mid, pos) on true
    join public.midias m on m.id = x.mid
   where b.termo = p_termo
     and b.tipo = p_tipo
     and b.em > now() - make_interval(days => greatest(1, coalesce(p_dias, 7)))
   order by x.pos;
$function$
;

CREATE OR REPLACE FUNCTION public.buscar_por_nick(nick text)
 RETURNS TABLE(user_id uuid, display_name text, username text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select p.user_id,
         coalesce(p.display_name, split_part(u.email, '@', 1)),
         p.username
    from public.perfis p
    join auth.users u on u.id = p.user_id
   where lower(p.username) = lower(trim(nick))
   limit 1;
$function$
;

CREATE OR REPLACE FUNCTION public.carimbar_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  new.updated_at = now();
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.colecao_publica(share uuid)
 RETURNS TABLE(id uuid, name text, chapter numeric, status text, favorite boolean, rating numeric, cover_url text, last_chapter numeric, first_chapter numeric, tipo text, updated_at timestamp with time zone, colecao text, dono text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select
    o.id, o.name, o.chapter, o.status, o.favorite,
    o.rating, o.cover_url, o.last_chapter, o.first_chapter,
    o.tipo, o.updated_at,
    c.nome as colecao,
    coalesce(u.raw_user_meta_data ->> 'display_name', 'Leitor') as dono
  from public.colecoes c
  join public.obras o
    on o.user_id = c.user_id and o.serie = c.nome
  join auth.users u on u.id = c.user_id
  where c.share_id = share
    and c.visibilidade = 'link'
    -- Arquivada não sai. A obra que a pessoa tirou da própria vista não
    -- pode aparecer no link que ela mandou para os outros.
    and not (o.tags @> array['_arquivada']::text[])
  -- A mesma ordem da pasta aberta na estante, para o link não mostrar
  -- uma sequência diferente da que o dono vê.
  order by o.name;
$function$
;

CREATE OR REPLACE FUNCTION public.eh_membro(g uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.grupo_membros
    where grupo_id = g and user_id = auth.uid()
  );
$function$
;

CREATE OR REPLACE FUNCTION public.estante_publica(share uuid)
 RETURNS TABLE(id uuid, name text, link text, chapter numeric, status text, favorite boolean, rating numeric, cover_url text, tags text[], last_chapter numeric, first_chapter numeric, serie text, updated_at timestamp with time zone, dono text, tipo text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select
    o.id, o.name, o.link, o.chapter, o.status, o.favorite,
    o.rating, o.cover_url, o.tags, o.last_chapter, o.first_chapter,
    o.serie, o.updated_at,
    coalesce(u.raw_user_meta_data ->> 'display_name', 'Leitor') as dono,
    o.tipo
  from public.perfis_share s
  join public.obras o on o.user_id = s.user_id
  join auth.users u on u.id = s.user_id
  where s.share_id = share and s.share_enabled = true
$function$
;

CREATE OR REPLACE FUNCTION public.marcar_busca(p_midia uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  update public.midias
     set vezes_buscada = vezes_buscada + 1,
         buscada_em = now()
   where id = p_midia;
$function$
;

CREATE OR REPLACE FUNCTION public.nick_disponivel(nick text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select not exists (
    select 1 from public.perfis
    where lower(username) = lower(trim(nick))
      and user_id is distinct from auth.uid()
  );
$function$
;

CREATE OR REPLACE FUNCTION public.notas_da_comunidade(midias uuid[])
 RETURNS TABLE(midia_id uuid, media numeric, n integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select o.midia_id,
         round(avg(o.rating)::numeric, 1) as media,
         count(*)::int                    as n
    from public.obras o
   -- ---------- o teto de 50 mora aqui dentro ----------
   -- Sem ele, uma chamada com dezenas de milhares de ids varreria a
   -- tabela inteira. A tela nunca pede mais que as cinco sugestões ou
   -- os cards de uma página.
   --
   -- Fatiar o array é melhor que uma SEGUNDA função com parâmetro de
   -- teto: tentei assim primeiro e o Postgres recusou — com
   -- `default`, `notas_da_comunidade(uuid[])` e
   -- `notas_da_comunidade(uuid[], int)` ficam ambíguas na chamada de
   -- um argumento só ("function is not unique"). Uma assinatura só,
   -- e o limite não é negociável pelo cliente.
   where o.midia_id = any (midias[1:50])
     -- Zero não é nota zero, é "não avaliei" — a mesma regra que
     -- lib/estatisticas.js aplica no app inteiro. Se entrasse na conta,
     -- uma obra que dez pessoas têm e duas avaliaram viraria média 1.8.
     and o.rating is not null
     and o.rating > 0
   group by o.midia_id
  having count(*) >= 3
$function$
;

CREATE OR REPLACE FUNCTION public.registrar_busca(p_termo text, p_tipo text, p_midias uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.registrar_total(p_midia uuid, p_total integer DEFAULT NULL::integer, p_pub text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.registrar_visita(dono_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  insert into public.visitas (dono, total) values (dono_id, 1)
  on conflict (dono) do update set total = public.visitas.total + 1;
$function$
;

CREATE OR REPLACE FUNCTION public.registrar_visita_share(share uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  insert into public.visitas (dono, total)
  select s.user_id, 1 from public.perfis_share s
  where s.share_id = share and s.share_enabled = true
  on conflict (dono) do update set total = public.visitas.total + 1;
$function$
;

CREATE OR REPLACE FUNCTION public.resumo_publico(share uuid)
 RETURNS TABLE(dono text, obras bigint, lendo bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select
    coalesce(u.raw_user_meta_data ->> 'display_name', 'Leitor') as dono,
    count(o.id)                                                 as obras,
    count(*) filter (where o.status = 'lendo')                  as lendo
  from public.perfis_share s
  join auth.users u on u.id = s.user_id
  left join public.obras o on o.user_id = s.user_id
  where s.share_id = share
    and s.share_enabled = true
  group by u.raw_user_meta_data ->> 'display_name'
$function$
;

-- As quatro `unaccent*` vêm da EXTENSÃO unaccent, e não deste projeto.
-- Nenhum código do app as chama. Elas aparecem aqui porque moram no
-- schema `public`, e ficam abertas ao papel `anon` porque pertencem ao
-- dono da extensão — um `revoke` de quem não é dono não faz nada e nem
-- reclama. São normalização de texto: não leem tabela, não escrevem.
CREATE OR REPLACE FUNCTION public.unaccent(regdictionary, text)
 RETURNS text
 LANGUAGE c
 STABLE PARALLEL SAFE STRICT
AS '$libdir/unaccent', $function$unaccent_dict$function$
;

CREATE OR REPLACE FUNCTION public.unaccent(text)
 RETURNS text
 LANGUAGE c
 STABLE PARALLEL SAFE STRICT
AS '$libdir/unaccent', $function$unaccent_dict$function$
;

CREATE OR REPLACE FUNCTION public.unaccent_init(internal)
 RETURNS internal
 LANGUAGE c
 PARALLEL SAFE
AS '$libdir/unaccent', $function$unaccent_init$function$
;

CREATE OR REPLACE FUNCTION public.unaccent_lexize(internal, internal, internal, internal)
 RETURNS internal
 LANGUAGE c
 PARALLEL SAFE
AS '$libdir/unaccent', $function$unaccent_lexize$function$
;

CREATE OR REPLACE FUNCTION public.vincular_midia(p_ids jsonb, p_tipo text, p_titulo text, p_titulo_alt text[] DEFAULT '{}'::text[], p_sinopse text DEFAULT NULL::text, p_capa_url text DEFAULT NULL::text, p_generos text[] DEFAULT '{}'::text[], p_ano integer DEFAULT NULL::integer, p_temporada text DEFAULT NULL::text, p_adulto boolean DEFAULT false, p_fonte text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_id      uuid;
  v_ids     jsonb;
  v_titulo  text;
begin
  if auth.uid() is null then
    raise exception 'precisa estar autenticado';
  end if;

  if p_ids is null or jsonb_typeof(p_ids) <> 'object' or p_ids = '{}'::jsonb then
    raise exception 'sem id externo, não dá para catalogar';
  end if;

  -- As SEIS chaves conhecidas agora. Todas viram texto: em jsonb, 1668 e
  -- "1668" são valores diferentes e passariam pelo índice único como se
  -- fossem duas obras.
  select coalesce(jsonb_object_agg(chave, valor), '{}'::jsonb)
    into v_ids
    from (
      select k as chave, trim(both from (p_ids ->> k)) as valor
        from unnest(array['anilist', 'mangadex', 'mal', 'mangaupdates', 'tmdb', 'imdb']) as k
       where p_ids ? k and coalesce(trim(both from (p_ids ->> k)), '') <> ''
    ) limpos;

  if v_ids = '{}'::jsonb then
    raise exception 'nenhum id externo conhecido veio na chamada';
  end if;

  -- Já existe? Basta bater UMA chave — é o que junta a série vinda do
  -- TMDB com a mesma obra que um dia chegue por outra fonte.
  select m.id into v_id
    from public.midias m
   where (v_ids ? 'anilist'      and m.ids_externos ->> 'anilist'      = v_ids ->> 'anilist')
      or (v_ids ? 'mangadex'     and m.ids_externos ->> 'mangadex'     = v_ids ->> 'mangadex')
      or (v_ids ? 'mal'          and m.ids_externos ->> 'mal'          = v_ids ->> 'mal')
      or (v_ids ? 'mangaupdates' and m.ids_externos ->> 'mangaupdates' = v_ids ->> 'mangaupdates')
      or (v_ids ? 'tmdb'         and m.ids_externos ->> 'tmdb'         = v_ids ->> 'tmdb')
      or (v_ids ? 'imdb'         and m.ids_externos ->> 'imdb'         = v_ids ->> 'imdb')
   limit 1;

  if v_id is not null then
    update public.midias
       set ids_externos = v_ids || ids_externos,
           atualizado_em = now()
     where id = v_id
       and ids_externos <> (v_ids || ids_externos);
    return v_id;
  end if;

  v_titulo := left(trim(both from coalesce(p_titulo, '')), 300);
  if v_titulo = '' then
    raise exception 'título vazio';
  end if;

  insert into public.midias (
    tipo, titulo, titulo_alt, sinopse, capa_url, generos,
    ano, temporada_lancamento, adulto, ids_externos, fonte
  ) values (
    case when p_tipo in ('manga','serie','dorama','anime','filme','livro')
         then p_tipo else 'manga' end,
    v_titulo,
    (select coalesce(array_agg(x), '{}')
       from unnest(coalesce(p_titulo_alt, '{}')) with ordinality t(x, n) where n <= 10),
    left(nullif(trim(both from coalesce(p_sinopse, '')), ''), 5000),
    left(nullif(trim(both from coalesce(p_capa_url, '')), ''), 2000),
    (select coalesce(array_agg(x), '{}')
       from unnest(coalesce(p_generos, '{}')) with ordinality t(x, n) where n <= 12),
    case when p_ano between 1000 and 2200 then p_ano else null end,
    case when p_temporada in ('WINTER','SPRING','SUMMER','FALL') then p_temporada else null end,
    coalesce(p_adulto, false),
    v_ids,
    left(nullif(trim(both from coalesce(p_fonte, '')), ''), 40)
  )
  returning id into v_id;

  return v_id;

exception when unique_violation then
  select m.id into v_id
    from public.midias m
   where (v_ids ? 'anilist'      and m.ids_externos ->> 'anilist'      = v_ids ->> 'anilist')
      or (v_ids ? 'mangadex'     and m.ids_externos ->> 'mangadex'     = v_ids ->> 'mangadex')
      or (v_ids ? 'mal'          and m.ids_externos ->> 'mal'          = v_ids ->> 'mal')
      or (v_ids ? 'mangaupdates' and m.ids_externos ->> 'mangaupdates' = v_ids ->> 'mangaupdates')
      or (v_ids ? 'tmdb'         and m.ids_externos ->> 'tmdb'         = v_ids ->> 'tmdb')
      or (v_ids ? 'imdb'         and m.ids_externos ->> 'imdb'         = v_ids ->> 'imdb')
   limit 1;
  return v_id;
end;
$function$
;


-- ============================================================
--  Gatilhos, publicação, extensões e RLS
-- ============================================================

-- obras.obras_updated_at: CREATE TRIGGER obras_updated_at BEFORE UPDATE ON public.obras FOR EACH ROW EXECUTE FUNCTION carimbar_updated_at()

-- Publicadas no supabase_realtime: amizades, grupo_mensagens, mensagens, obras

-- Extensões: pg_stat_statements, pgcrypto, plpgsql, supabase_vault, unaccent, uuid-ossp

-- Todas as tabelas de public estão com RLS ligada.
