# 0073 — O cartão da obra e as abas da Estante com a cara do site

Data: 2026-12-05
Situação: aceita no código; falta o olho do dono no aparelho (regra 11)
Contexto do passo: Passo 16x. O dono pediu ideias "para que o app
pareça mais com o site e lembre o estilo", específicas e com desenho,
"ao mesmo tempo que simples mobile". Recebeu quatro (o cartão da obra, o
topo, as abas de status, a barra de abas com a tela vazia) e respondeu
"O que achar melhor". A recomendação foi começar pelo cartão e pelas
abas: são o que mais aparece na Estante, e juntos já dão a sensação de
"é o site".

## O que mudou

### O cartão da obra (`CartaoDaObra`)

Cada peça vem de uma regra do `index.css` do site:

- **A faixa do status na borda esquerda** (`.card::before`): 8 pontos na
  cor do status, com a borda de 2 na tinta separando a faixa do resto.
  Ela tinha saído no Steely (ADR 0062) por brigar com o canto redondo;
  com o canto curto do ADR 0065 ela cabe, como no site. Numa lista longa,
  o olho acha o status pela borda antes de ler o selo. É desenho: o
  leitor de tela não a vê, e o status continua no selo e no nome do
  botão de abrir.
- **O nome em Anton e caixa alta** (`.card-title display`), em duas
  linhas, como no site. O Anton é estreito: cabem bem mais letras que no
  Space Grotesk na mesma largura, e o nome inteiro está no rótulo do
  botão e na tela da obra.
- **O selo do status** (`.status-static`): a pílula cheia na cor dele,
  agora com a borda de 2 na tinta, peso 800 e caixa alta.
- **O número do capítulo em Anton** (`.cap-num display`), com o
  sublinhado de 3 no vermelho (era 2). A finalizada continua sem
  sublinhado: ela não avança.

A caixa alta é sempre `textTransform`: o texto guardado é o que a pessoa
escreveu, e é ele que o leitor de tela lê.

### As abas de status da Estante (`ChipDeAba`)

- **O nome em caixa alta, peso 800, 12,5** (`.tab`).
- **Todos e Favoritos acesos ficam na tinta, com a letra no papel**
  (`.tab.active[data-tab="todos"]`). Eram vermelhos, e o vermelho ali
  não dizia nada (ADR 0058). O comentário do código já dizia "ficam na
  tinta"; o código não fazia.
- **A borda na tinta nos dois estados** (`.tab.active` tem a borda na
  tinta; antes, acesa, a borda sumia na cor do fundo).
- **A contagem acesa** é a superfície com a tinta (`.tab.active .count`),
  que se lê sobre qualquer cor de status.
- **A apagada** continua com a borda na tinta e a superfície (ADR 0066,
  ADR 0070), e a letra passou da `muted` para a tinta, como no site.

## O que do site NÃO veio, e por quê

- **A sombra dura no cartão inteiro e na aba acesa** (`.card` e
  `.tab.active`). No app ela é a marca do que registra leitura — o +1 e
  o "+" da barra (ADR 0064). Espalhada, ela deixaria de dizer "aperte
  aqui". Se o dono quiser a sombra na aba acesa, é uma linha: o
  `Carimbo` em volta do `ChipDeAba` ativo.
- **A aba em pílula** (`border-radius: 999px`): o dono pediu "tudo meio
  quadrado" (ADR 0065).
- **A aba apagada sem borda**: no site ela é um fundo de 5% da tinta.
  Sem a borda, ela vira texto solto, e o ADR 0070 acabou de pôr borda
  nos controles que não se viam.

## O que este ADR revê

- **ADR 0062 (Steely):** "sem caixa alta" e o Space Grotesk no nome e no
  número valem fora daqui. No cartão da obra e nas abas da Estante, o
  desenho volta ao do site. O resto do app não mudou: o `familias.display`
  continua Space Grotesk, e trocá-lo seria um passo à parte.
- **ADR 0058:** fica mais cumprido, não menos — sai o vermelho das abas
  Todos e Favoritos.

## Testes

- `desenho-do-site.test.tsx`: o selo do status com a borda, o peso 800
  e a caixa alta; a faixa na cor do status, escondida do leitor de tela;
  o número em Anton com o sublinhado de 3, e sem ele na finalizada; o
  nome em Anton, caixa alta, duas linhas (no lugar do teste que fixava o
  Space Grotesk sem caixa alta).
- `aba-estante.test.tsx`: Todos acesa na tinta com a letra no papel e
  caixa alta; Lendo apagada na superfície com a tinta; Lendo acesa no
  vermelho com a `sobreStatus`; a borda na tinta nos dois estados.

## Medido nesta execução

- Suíte inteira no Windows: 146 suítes, 3.802 testes; linhas 95,17%.
  Falharam as três suítes que já falham no Windows (avatar,
  movimento-e-escala e personalizar-tela: caminhos com barra invertida e
  tempo de carga) e a descobrir-tela, por tempo, sob a carga da suíte
  inteira; sozinha, ela passa (19 de 19). O CI roda no Linux.
- Orçamento, com as variáveis de mentira do CI: iOS 5.498.188 bytes
  (+324 contra o Passo 16w), Android 6.764.994 bytes (+258). Folga de
  159 KiB nas duas, igual.

## Rollback

Reverter o commit. Nada no banco, nada de dependência nova: o Anton e o
Archivo 800 já vinham carregados no `_layout.tsx`.
