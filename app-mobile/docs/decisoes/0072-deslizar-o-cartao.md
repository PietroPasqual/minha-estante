# 0072 — Deslizar o cartão da Estante

Data: 2026-12-05
Situação: aceita no código; falta o aparelho (regra 11)
Contexto do passo: Passo 16w. O dono recebeu uma lista de ideias de
usabilidade, escolheu esta ("Pode ser"): no celular, o −/+ pequeno pede
mira, e um deslize curto resolve com uma mão só.

## O que faz

Na Estante, no modo Lista:

- **Para a direita:** +1 capítulo (ou episódio, página, minuto). É o
  mesmo `avancar` do botão +1, com as mesmas regras do fim (ADR 0028): o
  aviso "Chegou ao fim", com Desfazer, continua vindo de lá.
- **Para a esquerda:** a obra que está em Lendo vai para Em pausa; a que
  está em Em pausa, na Fila ou em Dropado volta para Lendo. O aviso diz
  para onde ela foi e tem **Desfazer**, que devolve o status de antes.
- **A finalizada não desliza para lado nenhum.** No lugar do +1 ela tem o
  Reler, e recomeçar a contagem não pode sair de um gesto feito sem
  querer ao rolar a lista. A esquerda fica parada pelo mesmo motivo.

Atrás do cartão aparece o que vai acontecer: "+1 cap." na tinta, ou o
status de destino na cor dele, com o texto `sobreStatus` (a mesma pílula
do selo de status). Ao cruzar o limiar o celular dá um toque leve, e de
novo se o dedo volta: a pessoa sabe, sem olhar, se soltar vale.

## As regras, medidas

Puras, em `src/nucleo/deslize.ts`:

- **Quando o cartão pega o gesto:** depois de 12 pontos de lado, e só se
  andou mais de 1,5× na horizontal do que na vertical. Até lá o toque é
  do abrir, da estrela e do +1, e segurar continua entrando na seleção. A
  rolagem da lista nunca é reta; sem a folga, toda passada de dedo
  viraria deslize.
- **O lado sem ação fica com a lista:** a finalizada não pega o gesto.
- **Quando vale:** 30% da largura do cartão, nunca menos de 72 pontos. Um
  peteleco rápido (0,9 ponto/ms e 48 pontos) vale antes. A velocidade só
  conta se aponta para o lado em que o cartão está: quem puxou e voltou
  o dedo desistiu.
- **Até onde o cartão vai:** 60% da largura, para o rótulo de trás
  continuar à vista.

## Sem biblioteca nova

O `react-native-gesture-handler` e o `reanimated` estão no `package.json`
(vieram com o modelo do Expo), mas nenhum arquivo do app os importava. O
primeiro `import` traria o JavaScript deles para o bundle, que tem teto
(`orcamento.json`), e o gesture handler pediria o
`GestureHandlerRootView` na raiz. Um cartão que segue o dedo e volta cabe
no sistema de toque do próprio React Native (`onMoveShouldSetResponder`,
`onResponderMove`, `onResponderRelease`) e no `Animated`, com o driver
nativo.

Isso também deixa o gesto testável na tela inteira: o teste entrega os
eventos de toque ao cartão (onde começou, por onde andou, em que
milissegundo soltou) e confere o que foi gravado.

## Acessibilidade

- **Todo gesto tem outro caminho** (regra do prompt mestre): a direita é
  o botão +1; a esquerda virou a ação "Mover para Em pausa" (ou "Mover
  para Lendo") do cartão, que o VoiceOver e o TalkBack oferecem nas ações.
  A barra da seleção também move.
- **O "reduzir movimento"** (ADR 0054): o cartão segue o dedo, porque
  quem o leva é a pessoa; a volta, que é do app, acontece de uma vez, sem
  a mola.
- O fundo de trás sai do leitor de tela: o rótulo dele é só desenho.

## O aviso desceu

O aviso com Desfazer morava no cabeçalho da lista. Com o deslize, o que
gera aviso acontece em qualquer cartão, e quem estava no meio de uma
estante de 700 obras não via o Desfazer lá em cima. Pausar na aba
"Lendo" ainda faz a obra sair da aba, o que torna o aviso a única pista
do que aconteceu.

Agora ele fica preso embaixo da lista, acima da barra de abas, e a lista
encolhe para ele em vez de ficar por baixo. Vale para todos os avisos da
Estante: o "Chegou ao fim" do +1 tinha o mesmo defeito.

O lote de status da barra da seleção continua sem Desfazer: só o deslize
o ganhou, porque só ele pode sair sem querer.

## Testes

- `deslize.test.ts`: o limiar, quando o gesto é pego, onde o cartão
  fica, o que vale ao soltar, o que cada lado faz com cada status e o
  aviso.
- `aba-estante.test.tsx`, "deslizar o cartão": a direita avança; o
  deslize curto não grava; o peteleco vale; o dedo que volta desiste; o
  toque leve na ida e na volta; a esquerda pausa e o Desfazer devolve; a
  Fila vai para Lendo; a finalizada não desliza; rolar não vira deslize;
  na seleção, na grade e nas lombadas não há deslize; a ação acessível; o
  aviso fora da lista.

## Mutações

**Catorze mutantes, 14 pegos.** Uma rodada de controle, sem mutante,
passou antes de contar. Eles cobriram:

- a folga contra a rolagem, o lado sem ação e o peteleco com o dedo
  voltando;
- a finalizada nos dois lados e o piso do limiar;
- a resistência do lado sem ação;
- o toque leve só na ida;
- soltar sem olhar onde o dedo terminou;
- o cartão sem pegar o gesto antes dos filhos;
- o aviso sem a volta de status;
- o deslize ligado na seleção;
- a ação acessível que não faz nada, nos dois pontos.

## Custo

Medido contra o `main` (o commit do Passo 16v), as duas exportações
com as variáveis de mentira do CI:

- **iOS:** +9.040 bytes, 5.497.864 no total;
- **Android:** +8.929 bytes, 6.764.736 no total;
- **só JavaScript:** os assets não mudaram.

É o `Animated`, que entra no bundle pela primeira vez, mais o
componente e as regras. **A folga ficou em 159 KiB** nas duas.

## Riscos

- **Nada disto rodou num aparelho.** O limiar, a folga contra a rolagem e
  o peso do toque leve são números escolhidos aqui, e é o polegar que
  diz se estão certos. No iOS, o voltar da pilha também é um deslize, e
  começa na borda esquerda; a Estante é uma aba, sem voltar, mas vale
  conferir.
- **A lista pode tentar rolar junto** num deslize torto. O cartão não
  devolve o gesto depois de pegar, mas a primeira fração de movimento já
  pode ter ido à lista.
