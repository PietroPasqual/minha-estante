# 0025 — A Pilha fecha, e as novidades ficam com o catálogo

Data: 2026-10-01
Situação: aceita
Contexto do passo: Passo 8 do prompt mestre (fechamento)

## O aceite

O prompt dá um aceite para a Pilha: "abrir o app e voltar a ler leva no
máximo dois toques". A Pilha é a rota `index`, a primeira tela; com uma
sessão em andamento, o **card da sessão** no topo é um toque até o Ler, e
diz o tempo que falta antes de ser tocado. Sem o card, o botão central da
barra também é um toque.

## O que entrou

- **Card da sessão ativa.** Lê a sessão do SQLite (quem grava é só a tela
  Ler) e mostra estado, obra e o cronômetro que está correndo — a pausa
  durante o intervalo, o limite fora dele —, com o tempo derivado dos
  instantes (`recursos/sessao/resumo.ts`). O tique de 1 s existe só com a
  Pilha em foco e uma sessão para mostrar.
- **Primeiro uso.** Estante vazia e nenhuma sessão: no lugar de "Nada
  aberto agora", um cartão que diz o que fazer e leva a adicionar a
  primeira obra.
- **Últimos progressos.** Derivados das leituras dos últimos 14 dias, por
  obra e por dia LOCAL (`nucleo/progressos.ts`): dez `+1` numa noite são
  "+10", correções entram na soma e um grupo que soma zero não aparece. Sem
  tabela nova — a mesma linha que a meta e a sequência contam (ADR 0010).
- **Lombadas em carrossel.** A lombada saiu da Estante para
  `componentes/Lombada.tsx` (duas cópias divergiriam no primeiro ajuste) e
  a Pilha mostra até 20 numa rolagem horizontal do sistema — que o
  VoiceOver e o TalkBack sabem atravessar —, cada uma um botão com nome e
  status, e "Ver tudo" leva à Estante.

## O botão central Ler já existia

O `PROMPT-QUE-FALTA.md` dizia que "o `ler` é uma aba comum". Não era: a
`BarraDeAbas` desenha o Ler na coluna 3 como a barra vermelha elevada que o
ADR 0004 pede. A afirmação foi escrita sem abrir o componente; corrigida.

## As novidades de capítulo ficam com o catálogo

O prompt manda "avaliar se `lib/novidades.js` serve". Avaliado: ele só
compara números guardados (o `last_chapter` conhecido contra o atual).
Quem DESCOBRE o capítulo novo é a conferida da web (`conferirNovidades`),
que pergunta ao MangaDex e ao AniList obra por obra e regrava
`last_chapter` e `pub_status` — e o app não tem essa conferida, nem
`pub_status` no SQLite. Portá-la é trabalho do catálogo (Passo 9), e o
aviso de capítulo novo é do Passo 13, que o prompt condiciona a "decisão
explícita". Mostrar novidades sem a conferida seria mostrar só o que a web
de outra pessoa descobriu — um número que muda de sentido conforme quem
usa a web. Fica para quando a conferida existir no app.
