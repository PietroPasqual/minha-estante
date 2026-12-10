# 0062 — O desenho do Steely, no app

Data: 2026-12-03
Situação: aceita no código; falta o aparelho (regra 11) e o olho do dono
nas prévias
Contexto do passo: Passo 16g, pedido do dono: "mexer no aplicativo do
Estanty e melhorar o design dele e o uso dele baseado nos protótipos do
nosso aplicativo Steely"
Muda: ADR 0004 e ADR 0058 (a barra de baixo ganha o "+" no meio), ADR 0057
(o cartão, a capa, o topo, o pontilhado e a letra de máquina saem) e ADR
0060 (o cartão do Perfil perde a alça). As cores do site não mudam.

## O que o dono pediu

Usar a linguagem visual dos protótipos do Steely — o app da escola do
dono — no Estanty nativo. O Steely tem os protótipos em
`docs/05-design/prototipos/` (PNG e HTML: o feed, as notificações, o
anúncio em quatro etapas, o "Meu perfil", as configurações de segurança…)
e os tokens em `packages/tokens/tokens.json`. Os dois repositórios foram
só **lidos**: nada do código do Steely entrou aqui, só o desenho — os
cantos, a letra e os padrões de tela.

**As cores são as do site.** A primeira versão deste passo trouxe também
a paleta do Steely (o azul-marinho). Vendo as prévias, o dono disse: "a
ideia é manter as cores do site padrão, só deixar no mesmo estilo". A
paleta voltou a ser a do site, valor por valor; do Steely ficou o estilo.

## O que veio do Steely, e o que ficou do Estanty

| do Steely | no Estanty |
| --- | --- |
| o cartão chapado: borda de 1, canto de 12 ou 18, sem sombra | `Cartao`, no lugar da `Sombra` (a caixa de borda grossa com a sombra deslocada) |
| Space Grotesk nos títulos e nos números | `familias.display` e `familias.contador`; o corpo continua Archivo |
| o `.chip` e o `.chip.on` | o status em pílula cheia, as abas da Estante, os filtros e os gêneros |
| o `.banner` e o `.info` | a sessão aberta na Pilha e as alterações que não subiram |
| o `.group` com linhas, cada uma com o quadro do ícone | as Configurações (`GrupoDeLinhas`, `LinhaDeMenu`, `QuadroDeIcone`) |
| a barra de baixo com o "+" no meio | o "+" abre a Nova obra, de qualquer aba |
| o `.footer` preso embaixo do formulário | a Nova obra e o Editar |
| o topo com o título grande e o avatar | as abas |
| **as cores** (o azul-marinho e o verde de destaque) | **não vieram**: as cores são as do site — o papel creme e a tinta no claro, o marrom quase preto no escuro, o vermelho de destaque —, e a marca continua na Anton |

## As cores, e o que o contraste mostrou

Todas as cores que já existiam continuam as do site, sem mudança. A
`linha` do site (a tinta a 16% no claro, a 18% no escuro) virou a borda
do cartão e a divisória. `tokens.ts` ganhou duas, tiradas da paleta do
site:

- **`contorno`**, a borda do campo de texto: um cinza quente entre o
  papel e a tinta (`#8A8378` no claro, `#81796D` no escuro);
- **`veu`**, o fundo atrás das folhas: a tinta a 45% no claro e o preto
  da faixa do site (`#0D0B08`) a 70% no escuro. Antes era a tinta a 40%
  nos dois temas — no escuro, a tinta é clara, e o fundo das folhas
  ficava esbranquiçado.

E perdeu `mastBg` e `mastInk` (a faixa escura do topo, que saiu com o
topo do Steely), `deslocamentoDaSombra`, `AlturaDeSombra`,
`AFUNDAMENTO_AO_TOQUE` e `mono` (sem uso depois do desenho novo). Os
tons ralos de uma cor — o fundo do selo, do aviso, da aba aberta e do
quadro do ícone — saem de `tom(cor, alfa)`, em `src/design/tom.ts`.

Medindo os tons com a mesma conta do `contraste.test` (a cor misturada ao
fundo antes de medir, ADR 0053):

- **O status como TEXTO sobre o próprio tom reprova no claro:** o
  vermelho sobre 14% dele mesmo dá **3,69**, o verde **3,78**. Por isso
  os selos ("Faltam 5", "Em dia ✓") são **a tinta com um ponto da cor** —
  o ponto é desenho e pede só 3:1 —, e a pílula cheia do status usa a
  `sobreStatus`, que já passava sobre as cinco cores.
- **O dourado cheio sobre o próprio tom dá 1,86 no claro**, nem como
  ícone. O quadro da Aparência usa a `badgeRatingInk` (a tinta dourada da
  nota): **5,37**.
- **A borda do campo passa 3:1** (WCAG 1.4.11): 3,51 sobre o papel e
  3,75 sobre o cartão no claro; 4,31 e 3,80 no escuro. A `linha` dos
  cartões é divisória e não precisa disso.
- O nome da aba aberta, vermelho sobre o papel: 4,52 no claro, 6,00 no
  escuro.

Os casos novos do `contraste.test`: a borda do campo, a tinta sobre o tom
de cada selo e aviso, o rótulo apagado sobre o aviso da sessão, o ícone
sobre o próprio tom (3:1) e o caso que reprova de propósito — o status
como texto e o dourado como ícone, no claro — para lembrar por que o
desenho é assim.

## A navegação

### A barra de baixo: Pilha · Estante · **+** · Ler · Descobrir

- **O "+" é ação, e não destino:** abre a Nova obra (`push`), com o
  toque do Haptics, e nunca fica marcado. Ele substitui o "+" redondo
  que flutuava no canto da Estante — que cobria o último cartão e a barra
  de seleção, e só existia numa aba.
- **A aba aberta** tem a pílula no tom do vermelho atrás do ícone, e o
  ícone e o nome vermelhos. As outras, apagadas. Os nomes perderam a
  caixa alta.
- **O risco conhecido.** No ADR 0058, o dono leu um vermelho fixo no meio
  da barra (o quadrado do Ler) como a aba marcada, e achou feio. O "+" do
  Steely também é um vermelho fixo no meio. O que muda: é um círculo com
  o sinal de "+", tem o nome "Adicionar" embaixo, e a aba aberta tem a
  marca dela, que não se parece com ele. **Se o dono ainda confundir**,
  o fundo do "+" vira a tinta (`cor.ink`) numa linha da `BarraDeAbas`.
  Decisão pendente com ele.

### O topo

- **A Pilha abre com a marca** (`comMarca`); as outras abas, com o nome
  do lugar em título de 28 — o "Perfil" do protótipo. O avatar redondo
  abre o Perfil (ADR 0060).
- **As telas abertas por cima** mantêm o "Voltar" e o "Início" do ADR
  0056, agora em quadrados de canto 12, com o título no meio.

## As telas

- **Pilha:** a sessão aberta é o aviso do Steely (o tom do vermelho, o
  quadro do relógio e a seta); o atalho das Estatísticas virou uma linha
  com o quadro do gráfico; as alterações que não subiram, um aviso no tom
  do dourado ("é pendência, não erro").
- **Estante:** as abas são chips cheios na cor do status, com a contagem
  numa pílula; a busca tem a borda do campo; o "+" flutuante saiu.
- **O cartão da obra:** sem a faixa lateral e sem a caixa alta; o status
  em pílula cheia, o nome em Space Grotesk, os selos com o ponto, a barra
  de 8 sem borda e a linha fina antes do pé.
- **Ler:** o painel do cronômetro tem um filete de 4 na cor do tipo
  (vermelho leitura, azul pausa); os botões são os do Steely — o
  principal cheio, o secundário na superfície com a linha.
- **Descobrir:** os cartões das Populares e as molduras são o cartão
  chapado; os chips de gênero são o `.chip` (o tracejado saiu).
- **Perfil e Configurações:** o cartão perde a alça vermelha torta; o
  nome do bloco virou o rótulo miúdo, e os cartões de identidade levam a
  borda no tom do vermelho. "Perfil | Configurações" é um controle
  segmentado. As Configurações viraram listas agrupadas, cada linha com o
  ícone, o nome, a frase do que há dentro e a seta.
- **Nova obra e Editar:** o botão de salvar fica **preso embaixo**, fora
  da rolagem, acima da barra do sistema — quem preenchia o nome e o
  status tinha de descer a tela inteira para achá-lo. O Editar ganhou o
  "Cancelar" ao lado.
- **A barra de status do sistema** acompanha o tema (escura no claro).

## A fonte nova (regra 10)

`@expo-google-fonts/space-grotesk` (^0.4.1).

- **Peso:** só o 700, importado pelo caminho do peso
  (`@expo-google-fonts/space-grotesk/700Bold`), como a Archivo e a Anton
  — o índice empacotaria todos os pesos (a lição do Passo 15). Medido
  neste passo, `expo export` das duas plataformas:

  | | antes | depois | diferença |
  | --- | --- | --- | --- |
  | iOS | 5.162.435 | 5.248.339 | +85.904 bytes (+83,9 KiB) |
  | Android | 6.429.131 | 6.515.071 | +85.940 bytes (+83,9 KiB) |

  Os assets cresceram 86.516 bytes (o `.ttf`); o bundle **diminuiu** 612
  bytes no iOS e 576 no Android. O teto não muda: sobram **121 KiB** nas
  duas.
- **Manutenção:** o `expo/google-fonts`, o mesmo repositório dos pacotes
  da Anton e da Archivo que o app já usa.
- **Licença:** o pacote é MIT; a fonte é OFL-1.1, que permite embutir no
  app.
- **Permissões:** nenhuma.

## Os testes

- **18 testes afirmavam o desenho antigo** (a sombra deslocada, a faixa
  do status, a caixa alta, a alça, as quatro abas, o chip tracejado, o
  "+" da Estante). Foram reescritos para o desenho novo, guardando o que
  protegiam de comportamento: a capa nunca vazia, o "+1" que avança, os
  nomes acessíveis, só a aba aberta marcada.
- **Novos:** a marca só na Pilha; o rodapé preso fora da rolagem e
  acima da barra do sistema; o "+" da barra; o selo com a tinta e o
  ponto; o ícone dourado das Configurações; os casos de contraste acima.
- **Saíram:** a letra de máquina (o token `mono` não tinha mais uso) e o
  "+" da Estante na seleção (o "+" não existe mais lá). A prop `alcaAlt`
  do cartão do Perfil e a `alt` dos números saíram junto com a alça. O
  `Pontilhado` (e o `Tracejado`) ficaram sem uso e saíram.
- **Mutações: 25 de 25.** Uma 26ª escapou — a dica da linha de menu cair
  para a frase quando não havia dica — e era um ramo que nenhuma linha
  usava: a dica virou obrigatória no tipo, e uma linha nova sem ela não
  compila.

## A prévia

`docs/previa/montar.sh` carrega a Space Grotesk, e `?tema=claro` na rota
abre a prévia no tema claro (`/estante?tema=claro`). Os prints de antes e
depois foram mandados ao dono antes de qualquer APK.

## O que falta

- **O aparelho (regra 11).** Ver no iOS e num Android fraco: a fonte nova
  carregando, a borda de 1 nítida, a rolagem da Estante e do Perfil, e o
  rodapé com o teclado aberto — no Android a janela encolhe e o rodapé
  sobe com o teclado; no iOS ele fica atrás do teclado até fechá-lo.
  Se incomodar, o próximo passo é o `automaticallyAdjustKeyboardInsets`.
- **O dono decide:** a cor do "+" do meio (vermelho, como no Steely, ou a
  tinta).

## Rollback

Reverter o commit. A dependência sai com o `package.json` e o
`package-lock.json`; não há banco, servidor ou dado envolvido.

## Complemento: o quadro do relógio da sessão (Fase 3, passo 5, 10/12)

- **O quadro do relógio diz se o tempo corre.** Vermelho quando corre;
  neutro (`surface2` com o ícone na tinta) quando o regressivo está
  pausado ou o relógio da sessão está parado. É a mesma regra que já
  apagava o número, agora num nome só (`parado`).
- **O cartão vai a 0,82 de opacidade sob o dedo**, numa `View` de dentro.
  O `Pressable` mantém o nome acessível e o papel de botão.
- **Sem o quadradinho de estado da proposta:** o próprio quadro já mostra
  se a sessão corre.

### Testes

`pilha-tela.test.tsx`: o quadro vermelho com o cronômetro correndo,
neutro com o regressivo pausado e com o relógio parado, e a opacidade na
peça de dentro.
