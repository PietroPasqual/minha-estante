# 0074 — O topo, a barra de abas e a tela vazia com a cara do site

Data: 2026-12-05
Situação: aceita no código; falta o olho do dono no aparelho (regra 11)
Contexto do passo: Passo 16y. O segundo lote das ideias "para que o app
pareça mais com o site" (o primeiro foi o ADR 0073). O dono respondeu
"Pode continua" depois do merge do cartão e das abas da Estante.

## O que mudou

### O topo (`Masthead`, em `Tela.tsx`)

O `.masthead` do site termina numa borda de 5 na cor de destaque. O topo
do app ganhou a mesma borda, com 4 de altura: no celular, 5 pesava. Ela
é a assinatura do topo do Estanty e também separa o topo fixo do que rola
por baixo dele, que antes passava sem linha nenhuma.

Vale para os dois topos: o da aba e o da tela aberta por cima (a obra, a
Conta, o Sobre). O topo é o mesmo lugar em todo o app.

O fundo continua o papel (ADR 0062). A textura de pontos e o degradê do
site não vieram: no celular, o topo é estreito e a textura vira ruído.

### A barra de abas (`BarraDeAbas`)

O "você está aqui" era o ícone e o nome no vermelho, com a pílula rosada
atrás do ícone (ADR 0062). Agora é o do site:

- **A `.bnav-marca`:** um risco vermelho de 28 × 4, colado na borda de
  cima da barra, em cima da aba aberta.
- **O ícone e o nome da aba aberta na tinta**; as outras ficam na `muted`.
- **O rótulo no peso 800** do `.bnav-txt`. Sem caixa alta, como lá — e a
  caixa alta foi o que quebrou "DESCOBRIR" em duas linhas no primeiro
  APK (ADR 0056).

O vermelho sai do ícone e vai para uma marca só, que não se confunde com
o "+" vermelho do meio da barra (ADR 0058: o vermelho quer dizer algo;
aqui, "você está aqui").

### A tela vazia (`CaixaVazia`, em `Moldura.tsx`)

A caixa tracejada já existia, mas só a Descobrir a usava. A Estante dizia
o vazio numa frase solta.

- **A caixa é o `.empty` do site:**
  - a borda tracejada na tinta a 40%. É moldura, e não controle, então
    não pede os 3:1 de um botão;
  - o título no `.big display`, Anton em caixa alta;
  - o rostinho, que muda com o caso.
- **A Estante usa a caixa** nos seis casos de vazio, cada um com título
  e frase (`src/recursos/estante/vazio.ts`). Quem procurou e não achou
  vê o "(・_・?)" do site.
- **A frase da estante vazia estava errada desde o ADR 0062.** Ela
  mandava tocar no "+" vermelho "no canto", e o "+" tinha ido para o
  meio da barra. Agora diz "no meio da barra de baixo".
- **A frase da caixa ganhou a família do corpo.** Sem ela, saía na letra
  do sistema, a única da caixa diferente; a prévia mostrou.

O `VazioDoPerfil` não mudou: ele já é o `.perfil-empty` do site, que é
outra caixa, menor.

## O que este ADR revê

- **ADR 0062:** a pílula rosada da aba aberta sai, e o topo ganha a borda.
  O papel no fundo do topo fica.
- **ADR 0058:** continua valendo. O vermelho da barra passa a ser uma
  marca só, a do lugar aberto.

## Testes

- `topo-e-abas.test.tsx`:
  - a borda vermelha de 4 nos dois topos;
  - a marca da aba aberta, que é uma só, vermelha e colada na borda;
  - o ícone e o nome da aba aberta na tinta, e as outras na `muted`;
  - o rótulo no peso 800.

  Esses testes substituem os que fixavam o ícone vermelho e a pílula.
- `desenho-do-site.test.tsx`:
  - o título da caixa vazia em Anton e caixa alta;
  - a borda da caixa na tinta a 40%;
  - o rostinho que muda com o caso.
- `estante-tela.test.tsx`: o título e a frase de cada caso, e a frase
  nova da estante vazia.
- `aba-estante.test.tsx`:
  - a estante vazia, a busca sem resultado e os favoritos vazios dentro
    da caixa;
  - o rostinho fora do leitor de tela.

## Medido nesta execução

- **Suíte inteira no Windows:** 146 suítes, 3.807 testes; linhas 95,19%.
  - Falharam as três suítes que já falham no Windows: avatar,
    movimento-e-escala e personalizar-tela.
  - Falharam também a descobrir-tela e a para-voce-tela, por tempo, sob a
    carga da suíte inteira. Sozinhas, as duas passam: 19 de 19 e 17 de
    17. A para-voce-tela passa igual sem as mudanças deste passo.
  - O CI roda no Linux.
- **Orçamento,** com as variáveis de mentira do CI (contra o Passo 16x):

  | Plataforma | Total (bytes) | Diferença | Folga |
  | --- | --- | --- | --- |
  | iOS | 5.498.826 | +638 | 158 KiB |
  | Android | 6.765.664 | +670 | 159 KiB |
- **Prévia web, a 412 de largura:**
  - a Estante no escuro e no claro;
  - a busca sem resultado, com a caixa vazia;
  - o Sobre, uma tela aberta por cima.

## Rollback

Reverter o commit. Nada no banco e nenhuma dependência nova.
