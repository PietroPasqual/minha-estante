-- ============================================================
--  Integridade: o banco recusando o que não faz sentido
--  Rode este SQL uma vez no editor SQL do Supabase.
--
--  POR QUE
--  Vários limites do app existem só no JavaScript. O JavaScript é do
--  lado de quem envia, e quem envia tem o token da própria conta: dá
--  para chamar a API do PostgREST direto e gravar capítulo negativo,
--  nome de 10 MB, mil tags. Não é ataque sofisticado — é uma linha de
--  `curl`. E não precisa nem de má intenção: um import mal formatado
--  faz o mesmo.
--
--  Os números abaixo NÃO são inventados: cada um é o limite que o app já
--  aplica hoje, com folga onde a folga não custa nada. A intenção é
--  fechar a porta dos absurdos, não apertar quem já usa.
--
--  ---------- por que NOT VALID ----------
--  `not valid` faz a regra valer para toda gravação NOVA sem conferir as
--  linhas que já existem. Isso importa por duas razões:
--
--    1. Uma linha antiga fora do limite faria o `alter table` FALHAR, e
--       o script inteiro pararia no meio.
--    2. Conferir a tabela toda pede um bloqueio, e este banco está no ar.
--
--  A parte 3 deste arquivo mostra o que está fora do limite hoje. Depois
--  de olhar e corrigir (ou decidir que pode ficar), o `validate
--  constraint` da parte 4 fecha o caso — e ele pode rodar outro dia.
--
--  Nada aqui apaga, altera ou reescreve dado nenhum.
--  Pode rodar mais de uma vez.
-- ============================================================


-- ============================================================
--  PARTE 0 — o apoio que as regras precisam
--
--  CHECK não aceita subconsulta, então medir "a maior etiqueta do
--  array" precisa de uma função IMMUTABLE. `strict` para nulo devolver
--  nulo sem entrar no corpo, e `coalesce` no fim para array vazio
--  responder 0 em vez de nulo — um CHECK que dá nulo passa, e passar
--  calado é o oposto do que se quer aqui.
-- ============================================================
create or replace function public.maior_texto(t text[])
returns integer
language sql
immutable
strict
set search_path = ''
as $$
  select coalesce(max(char_length(x)), 0)::integer from unnest(t) x
$$;


-- ============================================================
--  PARTE 1 — as regras
-- ============================================================

-- ------------------------------------------------------------
--  obras: números
--
--  `chapter` é o capítulo em que a pessoa está. Não existe capítulo
--  negativo, e 999.999 é mais do que qualquer obra publicada — o recorde
--  real está na casa dos 8.000.
--
--  `first_chapter` e `last_chapter` vêm de catálogo externo, e é
--  justamente por isso que precisam de teto: um `parseFloat` de resposta
--  estranha vira número estranho.
-- ------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'obras_chapter_check') then
    alter table public.obras
      add constraint obras_chapter_check
      check (chapter is null or (chapter >= 0 and chapter <= 999999)) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'obras_capitulos_externos_check') then
    alter table public.obras
      add constraint obras_capitulos_externos_check
      check (
        (first_chapter is null or (first_chapter >= 0 and first_chapter <= 999999))
        and (last_chapter is null or (last_chapter >= 0 and last_chapter <= 999999))
      ) not valid;
  end if;

  -- ----------------------------------------------------------
  --  obras: textos
  --
  --  300 é o mesmo teto de `midias.titulo`, que guarda o nome da mesma
  --  obra do outro lado. 2000 em `cover_url` é o mesmo de
  --  `midias.capa_url`. `link` é endereço colado pela pessoa e cabe no
  --  mesmo teto.
  -- ----------------------------------------------------------
  if not exists (select 1 from pg_constraint where conname = 'obras_name_check') then
    alter table public.obras
      add constraint obras_name_check
      check (char_length(name) >= 1 and char_length(name) <= 300) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'obras_textos_check') then
    alter table public.obras
      add constraint obras_textos_check
      check (
        (link is null or char_length(link) <= 2000)
        and (cover_url is null or char_length(cover_url) <= 2000)
        and (serie is null or char_length(serie) <= 200)
      ) not valid;
  end if;

  -- ----------------------------------------------------------
  --  obras: tags
  --
  --  Uma estante organizada tem meia dúzia de etiquetas por obra; 30 é
  --  folga larga. O teto por etiqueta impede a tag que é um texto
  --  inteiro, e o `<= 30` impede o array que é um banco de dados.
  --
  --  ---------- por que uma função, e não uma subconsulta ----------
  --  Medir a maior etiqueta pede percorrer o array, e CHECK não aceita
  --  subconsulta de jeito nenhum — nem `select max(...) from unnest`,
  --  nem `all (select ...)`. O caminho que existe é uma função
  --  IMMUTABLE, que o Postgres aceita porque promete sempre responder o
  --  mesmo para a mesma entrada.
  -- ----------------------------------------------------------
  if not exists (select 1 from pg_constraint where conname = 'obras_tags_check') then
    alter table public.obras
      add constraint obras_tags_check
      check (
        coalesce(array_length(tags, 1), 0) <= 30
        and public.maior_texto(tags) <= 60
      ) not valid;
  end if;

  -- ----------------------------------------------------------
  --  obras: volumes
  --
  --  Hoje só se exige que seja um array. O que o app grava é uma lista
  --  de objetos `{ v, de, ate }` (ver lib/volumes.js), e uma obra
  --  encadernada tem dezenas de volumes — 500 é folga de sobra.
  -- ----------------------------------------------------------
  if not exists (select 1 from pg_constraint where conname = 'obras_volumes_forma_check') then
    alter table public.obras
      add constraint obras_volumes_forma_check
      check (
        volumes is null
        or (
          jsonb_array_length(volumes) <= 500
          -- todo item é objeto
          and not jsonb_path_exists(volumes, '$[*]?(@.type() != "object")')
          -- e todo item tem os três campos, numéricos
          and not jsonb_path_exists(volumes, '$[*]?(@.v.type() != "number")')
          and not jsonb_path_exists(volumes, '$[*]?(@.de.type() != "number")')
          and not jsonb_path_exists(volumes, '$[*]?(@.ate.type() != "number")')
        )
      ) not valid;
  end if;

  -- ----------------------------------------------------------
  --  leituras.delta
  --
  --  É "quantos capítulos foram lidos agora", e alimenta o gráfico da
  --  semana e o streak. Zero não é leitura e negativo não existe: a
  --  correção para baixo é uma edição da obra, não uma leitura. O app já
  --  respeita isso (`registrarNoHistorico` sai cedo com `!(delta > 0)`).
  --
  --  ---------- por que o teto é 999999, e não 10000 ----------
  --  10000 seria o limite natural de "li muito hoje". Mas o app registra
  --  leitura também quando alguém DIGITA o capítulo direto: ali o delta
  --  é `novo - antes` (ver `definirCap` no estanteSlice), e uma correção
  --  de 0 para 50000 é uma gravação legítima que um teto apertado
  --  recusaria em silêncio — o `.catch` de lá só reenfileira erro de
  --  rede, então a linha do histórico sumiria sem aviso.
  --
  --  O teto acompanha o de `chapter`: o que ele barra é o número
  --  impossível, não o número grande. Apertar isso é decisão de produto
  --  (separar "li" de "corrigi"), e não de integridade.
  -- ----------------------------------------------------------
  if not exists (select 1 from pg_constraint where conname = 'leituras_delta_check') then
    alter table public.leituras
      add constraint leituras_delta_check
      check (delta > 0 and delta <= 999999) not valid;
  end if;

  -- ----------------------------------------------------------
  --  visitas.total
  --
  --  Contador que só sobe. Negativo aqui é contador quebrado.
  -- ----------------------------------------------------------
  if not exists (select 1 from pg_constraint where conname = 'visitas_total_check') then
    alter table public.visitas
      add constraint visitas_total_check
      check (total >= 0) not valid;
  end if;

  -- ----------------------------------------------------------
  --  perfis: os textos que aparecem para outras pessoas
  --
  --  A bio para em 300 no `ConfiguracoesTab.jsx` (`slice(0, 300)`), e o
  --  @nick tem 3 a 30 pelo `limparNick`. `display_name` acompanha o
  --  teto de nome de grupo, que é 60.
  -- ----------------------------------------------------------
  if not exists (select 1 from pg_constraint where conname = 'perfis_textos_check') then
    alter table public.perfis
      add constraint perfis_textos_check
      check (
        (display_name is null or char_length(display_name) <= 60)
        and (bio is null or char_length(bio) <= 300)
        and (avatar_url is null or char_length(avatar_url) <= 2000)
        and (username is null or (char_length(username) >= 3 and char_length(username) <= 30))
      ) not valid;
  end if;

  -- ----------------------------------------------------------
  --  push_inscricoes
  --
  --  Endpoint é URL do serviço de push do navegador; as duas chaves são
  --  base64 de tamanho fixo (p256dh tem 87 ou 88 caracteres, auth tem
  --  22 ou 24). Os tetos abaixo são folga sobre isso — o que eles
  --  impedem é a linha de megabytes numa tabela que a função de push
  --  varre inteira todo dia.
  -- ----------------------------------------------------------
  if not exists (select 1 from pg_constraint where conname = 'push_inscricoes_tamanho_check') then
    alter table public.push_inscricoes
      add constraint push_inscricoes_tamanho_check
      check (
        char_length(endpoint) between 10 and 1000
        and char_length(p256dh) between 10 and 200
        and char_length(auth) between 10 and 100
      ) not valid;
  end if;
end $$;


-- ============================================================
--  PARTE 2 — o que ficou de pé
-- ============================================================
select
  c.conname                          as regra,
  c.conrelid::regclass::text         as tabela,
  c.convalidated                     as ja_conferida
from pg_constraint c
where c.conname in (
  'obras_chapter_check', 'obras_capitulos_externos_check', 'obras_name_check',
  'obras_textos_check', 'obras_tags_check', 'obras_volumes_forma_check',
  'leituras_delta_check', 'visitas_total_check', 'perfis_textos_check',
  'push_inscricoes_tamanho_check'
)
order by c.conrelid::regclass::text, c.conname;


-- ============================================================
--  PARTE 3 — o que já está fora do limite (só conta, não muda nada)
--
--  Se tudo vier zero, a parte 4 pode rodar na sequência.
-- ============================================================
select 'obras.chapter fora da faixa' as caso,
       count(*) from public.obras where chapter is not null and (chapter < 0 or chapter > 999999)
union all
select 'obras.name fora da faixa',
       count(*) from public.obras where char_length(name) < 1 or char_length(name) > 300
union all
select 'obras.tags demais ou longas demais',
       count(*) from public.obras
        where coalesce(array_length(tags, 1), 0) > 30
           or public.maior_texto(tags) > 60
union all
select 'leituras.delta fora da faixa',
       count(*) from public.leituras where delta <= 0 or delta > 999999
union all
select 'visitas.total negativo',
       count(*) from public.visitas where total < 0
union all
select 'perfis com texto longo demais',
       count(*) from public.perfis
        where char_length(coalesce(display_name, '')) > 60
           or char_length(coalesce(bio, '')) > 300;


-- ============================================================
--  PARTE 4 — conferir as linhas antigas
--
--  Rode DEPOIS de a parte 3 vir zerada (ou de você ter decidido o que
--  fazer com o que ela mostrou). Cada `validate` lê a tabela uma vez;
--  ele NÃO bloqueia leitura nem escrita, só espera as escritas que já
--  estavam em andamento.
--
--  Está comentado de propósito: é o único passo deste arquivo que pode
--  demorar, e ele não precisa acontecer no mesmo dia.
-- ============================================================
-- alter table public.obras            validate constraint obras_chapter_check;
-- alter table public.obras            validate constraint obras_capitulos_externos_check;
-- alter table public.obras            validate constraint obras_name_check;
-- alter table public.obras            validate constraint obras_textos_check;
-- alter table public.obras            validate constraint obras_tags_check;
-- alter table public.obras            validate constraint obras_volumes_forma_check;
-- alter table public.leituras         validate constraint leituras_delta_check;
-- alter table public.visitas          validate constraint visitas_total_check;
-- alter table public.perfis           validate constraint perfis_textos_check;
-- alter table public.push_inscricoes  validate constraint push_inscricoes_tamanho_check;
