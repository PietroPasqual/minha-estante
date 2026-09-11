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
--  Este arquivo é para as que JÁ EXISTEM, e que ninguém vai consertar
--  obra por obra.
--
--  ---------- os três caminhos estão cobertos, e cada um do seu jeito ----------
--  A primeira versão deste cabeçalho dizia "o app novo já não cria mais
--  essas linhas" quando o formulário ainda criava — ele sempre manda
--  `chapter` junto, e a guarda 2 do `completarProgresso` lia isso como
--  "a pessoa decidiu o número". A revisão adversarial pegou.
--
--  Agora são três, e a diferença entre eles é se a pessoa VÊ o número
--  antes de ele mudar:
--
--    <select> do card   salta na gravação, com Desfazer no toast
--    barra de seleção   idem, desfazendo o lote inteiro
--    formulário         o chip preenche o campo NA HORA, à vista, e o
--                       Cancelar é o desfazer
--
--  Então o app não cria mais linhas assim por caminho nenhum, e este
--  arquivo é de uma vez só.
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
--    coalesce(chapter,0)     quem já está no total ou acima dele não é
--      < last_chapter        tocado. O total vem de uma API que atrasa,
--                            e 210 de 206 é caso real — REBAIXAR
--                            apagaria leitura de verdade.
--
--  ---------- o `coalesce` não é decorativo ----------
--  `obras.chapter` é `numeric` SEM `not null` (esquema-atual.sql:156), e
--  o app já sabe disso: o `resumo-dos-amigos.sql:56` escreve
--  `coalesce(o.chapter, 0)`, e o JS lê `Number(obra.chapter) || 0` em
--  todo lugar. Um backup restaurado pode trazer `"chapter": null` — o
--  `lib/backup.js:99` permite de propósito.
--
--  Sem o `coalesce`, `null < 357` é NULL, e a linha escapava de TUDO:
--  do update, das quatro contagens do passo 1, e — o pior — da
--  conferência "tem de ser 0" do passo 3, que usa a mesma comparação e
--  responderia ZERO declarando sucesso sobre uma linha intocada. Uma
--  conferência que não enxerga justamente o caso que ela existe para
--  pegar é o defeito desta rodada inteira, de novo.
--
--  Medido num Postgres 16 do `instalacao/instalar.sh`: com
--  `chapter is null`, as duas contagens do passo 3 davam 0 e a linha
--  continuava em `finalizado` com o capítulo vazio.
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
--  Não toca em `status` nem em `finalizacoes`.
--
--  ---------- e NÃO mexe no `updated_at`, o que exige uma manobra ----------
--  Escrevi aqui, na primeira versão, que ele "não toca no `updated_at`".
--  Era falso: existe o gatilho `obras_updated_at` (BEFORE UPDATE, em
--  `esquema-atual.sql:922`) que carimba `now()` em toda gravação, sem
--  perguntar.
--
--  E `updated_at` não é coluna de auditoria parada — é SINAL SOCIAL:
--
--    resumo-dos-amigos.sql:79   `ativas` conta obra mexida nos últimos 7
--                               dias, e aparece no cartão do amigo;
--    resumo-dos-amigos.sql:114  a Trilha mostra a ÚLTIMA obra de cada
--                               um, ordenada por `updated_at desc`;
--    estanteService.js:130      a ordenação "Recentes" da estante;
--    Card.jsx, EstanteAmigo.jsx  o "há instantes" do `tempoRel`.
--
--  Ou seja: rodar isto sem cuidado faria toda conta afetada parecer
--  ATIVA por uma semana e poria uma obra terminada há anos como "a
--  última coisa que fulano mexeu" no feed dos amigos dele. Um script de
--  manutenção não pode falsificar atividade de ninguém.
--
--  Daí o passo 2 desligar o gatilho, dentro de uma transação: se
--  qualquer coisa falhar, o `rollback` devolve o gatilho junto. O
--  `disable trigger` vale para a tabela enquanto a transação estiver
--  aberta, então rode isto quando o app não estiver em uso pesado — são
--  segundos, e o `commit` fecha.
--
--  ---------- e ANOTE depois de rodar ----------
--  Volte ao item 21 do PENDENTE.md e troque a linha da tabela de
--  premissas de "nunca rodado" para `N obras em DD/MM/AAAA`, com o N da
--  linha "VAI SUBIR" do passo 1.
--
--  O motivo não é burocracia: um `update` em massa sobre produção é
--  irreversível e não deixa marca. Depois dele, a linha da obra fica
--  IDÊNTICA a uma que a pessoa mesma preencheu — não há como, olhando o
--  banco, saber se foi ela ou se foi este arquivo. Sem a anotação, a
--  pergunta "isso já rodou?" não tem resposta em lugar nenhum.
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
   where status = 'finalizado' and last_chapter > 0 and coalesce(chapter, 0) >= last_chapter
  union all
  select 4, 'VAI SUBIR',                              count(*)::text
    from public.obras
   where status = 'finalizado' and last_chapter > 0 and coalesce(chapter, 0) < last_chapter
  union all
  select 5, 'contas afetadas',                        count(distinct user_id)::text
    from public.obras
   where status = 'finalizado' and last_chapter > 0 and coalesce(chapter, 0) < last_chapter
  union all
  -- As quatro linhas acima têm de FECHAR com a primeira. Se não
  -- fecharem, há linha escapando de todo bucket — foi o que acontecia
  -- com `chapter is null` antes do `coalesce`.
  select 6, 'confere (2+3+4 tem de bater com a linha 1)', (
      (select count(*) from public.obras
        where status = 'finalizado' and coalesce(last_chapter, 0) <= 0)
    + (select count(*) from public.obras
        where status = 'finalizado' and last_chapter > 0 and coalesce(chapter, 0) >= last_chapter)
    + (select count(*) from public.obras
        where status = 'finalizado' and last_chapter > 0 and coalesce(chapter, 0) < last_chapter)
  )::text
) t order by ord;

-- A amostra existe para você BATER O OLHO num caso concreto antes de
-- gravar. Um total absurdo aqui (um mangá de 9 capítulos virando 9000)
-- é sinal de `last_chapter` sujo, e aí o certo é limpar o total, não
-- subir o progresso até ele.
select name, tipo, coalesce(chapter, 0) as de, last_chapter as para,
       (last_chapter - coalesce(chapter, 0)) as sobe
  from public.obras
 where status = 'finalizado' and last_chapter > 0 and coalesce(chapter, 0) < last_chapter
 order by (last_chapter - coalesce(chapter, 0)) desc
 limit 20;


-- ------------------------------------------------------------
-- 2) O conserto
-- ------------------------------------------------------------
-- Um `update` só. As três condições do cabeçalho estão no `where`, e é
-- o `coalesce(chapter, 0) < last_chapter` que garante que ninguém desce.
--
-- A transação existe pelo gatilho: sem desligá-lo, cada linha tocada
-- ganharia `updated_at = now()` e a conta inteira apareceria "ativa esta
-- semana" para os amigos, com uma obra antiga no topo da Trilha. O
-- `rollback` implícito de qualquer falha devolve o gatilho.
begin;

alter table public.obras disable trigger obras_updated_at;

update public.obras
   set chapter = last_chapter
 where status = 'finalizado'
   and last_chapter > 0
   and coalesce(chapter, 0) < last_chapter;

alter table public.obras enable trigger obras_updated_at;

commit;


-- ------------------------------------------------------------
-- 3) A conferência DEPOIS
-- ------------------------------------------------------------
-- A linha que importa é a primeira: ela tem de vir zero. Se não vier, o
-- update não pegou tudo e há algo no `where` que eu não previ.
select 'DEPOIS' as quando, item, valor from (
  select 1 as ord, 'ainda no meio (tem de ser 0)' as item, count(*)::text as valor
    from public.obras
   where status = 'finalizado' and last_chapter > 0 and coalesce(chapter, 0) < last_chapter
  union all
  -- A prova de que o passo 2 não deixou capítulo vazio para trás. Sem o
  -- `coalesce` acima, esta linha respondia 0 sobre uma obra intocada.
  select 2, 'com total e capitulo vazio (tem de ser 0)', count(*)::text
    from public.obras
   where status = 'finalizado' and last_chapter > 0 and chapter is null
  union all
  select 3, 'finalizadas com total, agora no fim', count(*)::text
    from public.obras
   where status = 'finalizado' and last_chapter > 0 and coalesce(chapter, 0) >= last_chapter
  union all
  -- Esta não muda: é a prova de que o arquivo não inventou total para
  -- quem não tem. O número tem de ser igual ao da linha 2 do passo 1.
  select 4, 'sem total conhecido (intocadas)', count(*)::text
    from public.obras where status = 'finalizado' and coalesce(last_chapter, 0) <= 0
) t order by ord;
