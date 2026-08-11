-- ============================================================
--  Repostar: levar o post de alguém para o seu feed
--
--  PARA REVISAR E RODAR no editor SQL do painel. Depende de
--  atividades.sql.
--
--  ---------- por que é uma LINHA em `atividades`, e não uma tabela
--  como `curtidas_atividade` ----------
--  Curtir é invisível fora da contagem — ninguém vê "fulano curtiu" na
--  linha do tempo. Repostar é o oposto: o ato aparece no SEU feed, para
--  quem te segue ou é seu amigo, exatamente como um post seu apareceria.
--  Por isso `repostou` é um TIPO de atividade, não uma tabela de marca.
--
--  ---------- repost_de aponta para o ORIGINAL, não uma cópia ----------
--  Copiar o texto/imagem do original para `dados` deixaria a cópia
--  desatualizada se o autor original apagasse o post — o repost
--  continuaria mostrando um conteúdo que já não existe em lugar nenhum.
--  Uma referência (FK, CASCADE) resolve isso de graça: o original some,
--  o repost some junto, do mesmo jeito que apagar uma obra apaga os
--  eventos dela.
--
--  ---------- simples ou "citando" ----------
--  `dados.legenda` é OPCIONAL — vazio é o repost simples (um toque, como
--  o Retweet clássico); preenchido é o "citar" (Quote), o comentário de
--  quem repostou por cima do original. Mesma coluna, mesmo teto de 280
--  que toda legenda do app já usa.
--
--  ---------- um repost por pessoa por original ----------
--  Repostar nasce como TOGGLE: repostar de novo o que você já repostou
--  não soma um segundo post — apaga e recria seria mais barulho que
--  reescrever, e duas linhas suas dizendo "você repostou X" no mesmo
--  feed não ajudam ninguém. O índice único abaixo faz o banco recusar a
--  segunda linha em vez do app precisar lembrar de conferir antes.
-- ============================================================

alter table public.atividades
  add column if not exists repost_de uuid;

alter table public.atividades
  drop constraint if exists atividades_repost_de_fkey;
alter table public.atividades
  add constraint atividades_repost_de_fkey foreign key (repost_de)
      references public.atividades(id) on delete cascade;

alter table public.atividades drop constraint if exists atividades_tipo_check;
alter table public.atividades
  add constraint atividades_tipo_check
  check (tipo in (
    'adicionou', 'iniciou', 'finalizou', 'avaliou', 'releu', 'favoritou',
    'resenhou', 'listou', 'conquistou', 'postou', 'repostou'
  ));

-- Repostar duas vezes o mesmo original não é um estado que exista —
-- ver o cabeçalho. Parcial (`where`) porque a regra só faz sentido para
-- linhas de repost; todo o resto de `atividades` continua sem essa
-- restrição.
drop index if exists atividades_repost_unico;
create unique index atividades_repost_unico
  on public.atividades (user_id, repost_de)
  where tipo = 'repostou' and repost_de is not null;


-- ------------------------------------------------------------
-- RLS: a mesma política de sempre, uma condição a mais
-- ------------------------------------------------------------
-- "Repostar um id de atividade adivinhado" teria o mesmo problema que a
-- policy de `obra_id` já evita: um insert aceito ou recusado vira um
-- jeito de descobrir se aquele id existe. A diferença é que aqui a
-- pergunta não é "essa atividade é SUA" (não é — é de quem você está
-- repostando), é "você CONSEGUE VER essa atividade" — e é exatamente o
-- que o `exists` abaixo confere: a subconsulta roda com a MESMA sessão
-- de quem está inserindo, então já sai filtrada pelas três regras de
-- visibilidade de `atividades` (dono/amigo/seguidor) sem eu copiar
-- nenhuma delas aqui — o mesmo truque documentado em
-- curtidas-atividade.sql.
drop policy if exists "dono publica sua atividade" on public.atividades;
create policy "dono publica sua atividade" on public.atividades for insert
  with check (
    auth.uid() = user_id
    and (obra_id is null or exists (
      select 1 from public.obras o
      where o.id = atividades.obra_id and o.user_id = auth.uid()))
    and (repost_de is null or exists (
      select 1 from public.atividades a where a.id = atividades.repost_de))
  );


-- ------------------------------------------------------------
-- Índice
-- ------------------------------------------------------------
-- "Quantas vezes ESTE post foi repostado" e "eu já repostei X" — as
-- duas perguntas que a tela faz. O único acima já cobre a segunda
-- (prefixo `user_id, repost_de`); esta cobre a primeira.
create index if not exists atividades_repost_de_idx
  on public.atividades (repost_de) where repost_de is not null;


-- ------------------------------------------------------------
-- Relatório
-- ------------------------------------------------------------
select
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'atividades'
      and column_name = 'repost_de')                                    as coluna_repost_de,
  pg_get_constraintdef(
    (select oid from pg_constraint where conname = 'atividades_tipo_check')
  )                                                                      as tipos_aceitos,
  (select count(*) from pg_indexes
    where schemaname = 'public' and indexname = 'atividades_repost_unico') as indice_unico;

-- Esperado: coluna_repost_de 1, tipos_aceitos com 'repostou' na lista,
--           indice_unico 1.
--
-- Para desfazer:
--   drop index if exists public.atividades_repost_unico;
--   drop index if exists public.atividades_repost_de_idx;
--   alter table public.atividades drop constraint if exists atividades_repost_de_fkey;
--   alter table public.atividades drop column if exists repost_de;
--   (o CHECK de tipo fica com 'repostou' aceito, mas sem a coluna
--    nenhuma linha nova consegue usá-lo)
