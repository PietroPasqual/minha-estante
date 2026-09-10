-- ============================================================
--  As obras já marcadas como Finalizado que ficaram no meio
--
--  PARA REVISAR E RODAR no editor SQL do painel. Não depende de
--  migração nenhuma: mexe só em `obras.chapter`.
--
--  ---------- por que este arquivo existe ----------
--  Até a mudança do `completarProgresso` (lib/releitura.js), marcar uma
--  obra como Finalizado gravava só o status. O número ficava onde a
--  pessoa tinha parado de clicar no `+` — e o relato do dono foi
--  exatamente esse: "fica no capítulo 1 ou minuto 1".
--
--  O app novo já não cria mais essas linhas. Este arquivo é para as que
--  JÁ EXISTEM, e que ninguém vai consertar obra por obra.
--
--  ---------- por que isso não é cosmético ----------
--  Várias telas leem o NÚMERO e não o status: a soma da estante, o
--  quadro "Lidos" das estatísticas, o ranking dos amigos e a prévia do
--  link compartilhado. Uma obra terminada valendo 1 capítulo puxa todas
--  elas para baixo, para a pessoa e para quem olha o ranking dela.
--
--  ---------- a regra que manda ----------
--  SÓ MEXE ONDE NÃO HÁ DÚVIDA. Três condições, e as três precisam valer:
--
--    status = 'finalizado'   a pessoa JÁ AFIRMOU que terminou. Este
--                            arquivo não decide isso por ninguém — ele
--                            faz o número parar de contradizer o que ela
--                            disse.
--    last_chapter > 0        sem total conhecido não existe "o fim".
--                            Manhwa em lançamento fica como está.
--    chapter < last_chapter  quem já está no total ou acima dele não é
--                            tocado. O total vem de uma API que atrasa,
--                            e 210 de 206 é caso real — REBAIXAR
--                            apagaria leitura de verdade.
--
--  ---------- isto muda dado de OUTRAS PESSOAS ----------
--  Não são só as suas obras: são as de todas as contas. Vale dizer em
--  voz alta, porque é a mesma linha que o item 20 do PENDENTE.md não
--  atravessou — lá a normalização por peso foi recusada por MUDAR O
--  PLACAR de alguém sem ela ter feito nada.
--
--  A diferença é o que sustenta este arquivo: lá o app inventaria uma
--  conversão que ninguém pediu; aqui a pessoa já disse "terminei", e o
--  número é que estava mentindo sobre a afirmação dela. Não estamos
--  criando uma alegação — estamos parando de contradizer uma.
--
--  Ainda assim, o passo 1 mostra a lista ANTES de qualquer gravação,
--  com uma amostra, justamente para você poder desistir.
--
--  ---------- o que este arquivo NÃO faz ----------
--  Não escreve em `leituras` nem em `metas`. Isso é deliberado e é a
--  parte mais importante: uma linha em `leituras` por capítulo somado
--  jogaria o acervo inteiro de todo mundo na meta DESTA semana e no
--  gráfico "Progresso por semana". Terminar de catalogar não é ler
--  agora. Mesma decisão do lado do app, e lá está presa por teste.
--
--  Não toca em `status`, em `finalizacoes` nem em `updated_at` além do
--  que o próprio update encosta.
--
--  ---------- como rodar ----------
--  Cole no editor SQL do painel e execute. É idempotente por
--  construção: depois de rodar, nenhuma linha satisfaz mais as três
--  condições, então rodar de novo não mexe em nada. Para ENSAIAR sem
--  gravar, comente o passo 2 — os passos 1 e 3 só leem.
-- ============================================================


-- ------------------------------------------------------------
-- 1) O relatório ANTES — olhe isto antes de gravar
-- ------------------------------------------------------------
-- O que interessa é a proporção: se "vai subir" vier perto do total de
-- finalizadas, é o defeito em cheio; se vier quase zero, o problema era
-- menor do que parecia e não vale rodar.
select 'ANTES' as quando, item, valor from (
  select 1 as ord, 'finalizadas no total'           as item, count(*)::text as valor
    from public.obras where status = 'finalizado'
  union all
  select 2, 'sem total conhecido (ficam como estão)', count(*)::text
    from public.obras where status = 'finalizado' and coalesce(last_chapter, 0) <= 0
  union all
  select 3, 'ja no fim ou acima (nao sao tocadas)',   count(*)::text
    from public.obras
   where status = 'finalizado' and last_chapter > 0 and chapter >= last_chapter
  union all
  select 4, 'VAI SUBIR',                              count(*)::text
    from public.obras
   where status = 'finalizado' and last_chapter > 0 and chapter < last_chapter
  union all
  select 5, 'contas afetadas',                        count(distinct user_id)::text
    from public.obras
   where status = 'finalizado' and last_chapter > 0 and chapter < last_chapter
) t order by ord;

-- A amostra existe para você BATER O OLHO num caso concreto antes de
-- gravar. Um total absurdo aqui (um mangá de 9 capítulos virando 9000)
-- é sinal de `last_chapter` sujo, e aí o certo é limpar o total, não
-- subir o progresso até ele.
select name, tipo, chapter as de, last_chapter as para, (last_chapter - chapter) as sobe
  from public.obras
 where status = 'finalizado' and last_chapter > 0 and chapter < last_chapter
 order by (last_chapter - chapter) desc
 limit 20;


-- ------------------------------------------------------------
-- 2) O conserto
-- ------------------------------------------------------------
-- Um `update` só. As três condições do cabeçalho estão no `where`, e é
-- o `chapter < last_chapter` que garante que ninguém desce.
update public.obras
   set chapter = last_chapter
 where status = 'finalizado'
   and last_chapter > 0
   and chapter < last_chapter;


-- ------------------------------------------------------------
-- 3) A conferência DEPOIS
-- ------------------------------------------------------------
-- A linha que importa é a primeira: ela tem de vir zero. Se não vier, o
-- update não pegou tudo e há algo no `where` que eu não previ.
select 'DEPOIS' as quando, item, valor from (
  select 1 as ord, 'ainda no meio (tem de ser 0)' as item, count(*)::text as valor
    from public.obras
   where status = 'finalizado' and last_chapter > 0 and chapter < last_chapter
  union all
  select 2, 'finalizadas com total, agora no fim', count(*)::text
    from public.obras
   where status = 'finalizado' and last_chapter > 0 and chapter >= last_chapter
  union all
  -- Esta não muda: é a prova de que o arquivo não inventou total para
  -- quem não tem. O número tem de ser igual ao da linha 2 do passo 1.
  select 3, 'sem total conhecido (intocadas)', count(*)::text
    from public.obras where status = 'finalizado' and coalesce(last_chapter, 0) <= 0
) t order by ord;
