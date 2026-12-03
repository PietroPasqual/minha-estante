# 0058 — O vermelho com sentido, e as molduras da Descobrir

Data: 2026-10-07
Situação: aceita
Contexto do passo: Passo 16c, o que o dono disse das prévias do Passo 16b
(ADR 0057), com um print da Descobrir no segundo APK
Muda: ADR 0004 (o Ler deixa de ser "a barra vermelha do meio")
Alterada por: ADR 0062 (03/12) — a regra do vermelho continua; a aba aberta
ganha a pílula no tom do vermelho, e o meio da barra volta a ter um vermelho
fixo: o "+" de adicionar, do Steely (o risco está anotado lá)

## O que o dono pediu

Ele mandou a Descobrir do segundo APK e perguntou: "esse detalhe em
laranja é quando está selecionado ou não? Porque se não for, está bem
feio". E: "pode continuar a melhorar a aparência do aplicativo".

O laranja era o **Ler da barra de baixo**: um quadrado vermelho fixo, um
degrau acima da barra (ADR 0004). Com a Descobrir aberta, ele parecia a
aba marcada. **Não era seleção** — e o desenho do Passo 16b manteve o
mesmo quadrado.

## A regra: o vermelho diz alguma coisa

Olhando as telas na prévia (`docs/previa/`), o vermelho estava em toda
parte: o Ler, o +1 de cada cartão (cinco ou seis numa tela da Estante), o
"＋ Fila" de cada sugestão e de cada Popular, o selo "Lendo", o "Faltam",
a barra e o "+" do canto. Um vermelho que está em tudo não diz nada.

No site, os botões de rotina são **papel com borda de tinta** (o `.stepper`
do cartão e o `.con-btn` da descoberta). O vermelho fica para o que é
estado ou chamada:

| fica vermelho | sai do vermelho |
| --- | --- |
| a aba aberta (o risco e o ícone) | o Ler, quando não é a aba aberta |
| o status "Lendo" (a faixa e o selo) | o +1 do cartão, da Pilha e do detalhe |
| o "Faltam N" | o "＋ Fila" da Descobrir |
| a barra do quanto já foi | |
| o "+" redondo da Estante e "Começar a ler" | |
| a faixa do topo | |

"Na estante" ficou **verde**, o `.ok` do site: a obra já está com você.

## O que mudou

### A barra de baixo (`BarraDeAbas`)

- **As quatro abas são desenhadas igual**, como a `.bottom-nav` do site.
- **A aba aberta tem o risco vermelho em cima (30×4) e o ícone
  vermelho.** As outras, ícone e rótulo apagados.
- **O Ler continua no meio** (a posição do ADR 0004 vale), mas sem o
  quadrado e sem o degrau. **Isto muda o ADR 0004**, que o descrevia como
  "a barra vermelha do meio, mais larga e elevada": foi o que o dono leu
  como seleção.

### Os botões de rotina

- **`BotaoMaisUm`** (novo): o +1 de papel, com borda e a sombra
  deslocada. É o mesmo nos três lugares que avançam um capítulo — o
  cartão da Estante, a mesa da Pilha e o detalhe da obra.
- **`BotaoQueroComecar`:** "＋ Fila" em papel; "✓ Na estante" em verde.

### A Descobrir (a tela do print)

- **As linhas têm moldura** (`LinhaEmoldurada`): fundo de superfície,
  borda de tinta e canto de 8, como o `.pv-item` do site. As duas listas
  (a semana e as Recomendadas) usam a mesma caixa.
- **As Recomendadas empilham as ações:** "＋ Fila" em cima, o ✕ embaixo e
  apagado — recusar não tem o peso de aceitar. A capa cresceu para
  56×84, com sombra.
- **A razão da sugestão** ("Porque você escolheu Aventura") é tinta, e não
  cinza: é o app falando de você.
- **Os gêneros são chips leves** (`.pv-genero`): tracejados e apagados até
  serem escolhidos. O desenho tem 34 de altura; o toque continua com 44.
- **"↻ Trocar" virou uma pílula pequena.**
- **A semana vazia é a caixa tracejada do site** (`CaixaVazia`), com o
  rostinho e o título.
- **As Populares são cartões com moldura e sombra**, com a posição no
  canto da capa (1, 2, 3…), como o `.popular-card`. O botão fica colado no
  pé, e os botões da fileira alinham.

### O resto

- **As seções respiram:** o título de seção (`TituloDeSecao`) abre 8 a
  mais em cima. "Últimos progressos" encostava na mesa da Pilha, e os
  grupos da Conta pareciam uma lista só.
- **Estatísticas:** "1256 cap. · 409 ep. · 127 min" quebrava no meio de um
  número. Agora vai uma unidade por linha, e os quatro quadros têm a mesma
  altura.
- **A sombra deslocada (`Sombra`)** estica a caixa de borda junto com a de
  fora. Num cartão esticado (as Populares, os quadros), a sombra aparecia
  por baixo de uma caixa mais baixa.
- **Perfil:** a inicial num quadrado com a sombra vermelha, como o avatar
  do site. A letra não existe para o leitor de tela: o nome vem ao lado.

## Os testes

- **`topo-e-abas.test.tsx`:**
  - fora do Ler, nada vermelho no Ler, e nenhum degrau;
  - no Ler, o vermelho vai para ele e sai das outras;
  - o vão em cima do título de seção.
- **`desenho-do-site.test.tsx`:**
  - o +1 de papel, com a sombra de tinta;
  - "＋ Fila" de papel e "Na estante" verde;
  - a moldura da linha e a caixa tracejada;
  - a sombra que estica.
- **`descobrir-tela.test.tsx`:** a caixa vazia com título; a posição das
  Populares, escondida do leitor de tela.
- **`para-voce-tela.test.tsx`:** o chip tracejado até ser escolhido, com
  os 44 de toque.
- **`estatisticas-tela.test.tsx`:** uma unidade por linha.
- **`perfil-tela.test.tsx`:** a inicial escondida do leitor de tela.
- **`movimento-e-escala.test.tsx`:** o +1 com o teto dos símbolos saiu do
  detalhe para o `BotaoMaisUm`. O censo foi atualizado.

## Medido

- **Mutações: 22 de 22 pegas** (a cor do ícone e o risco da aba aberta, o
  degrau do Ler, o +1 de papel, o "＋ Fila" e o "Na estante", o vão do
  título de seção, a moldura, a caixa tracejada, a posição das Populares,
  as unidades das Estatísticas, a inicial do Perfil, a sombra que estica e
  o chip do gênero).
- **Testes:** 3.459 (127 arquivos), 10 a mais. O portão (`npm run
  conferir`) passa.
- **Tamanho: +3,0 KiB** (iOS 5.113.627 bytes, Android 6.380.335). Folga
  de 252 KiB no iOS e 253 no Android.

## Riscos

- **A borda tracejada (os chips e a caixa vazia) não foi vista num
  Android.** É a borda inteira, que o Android desenha; a de um lado só é
  que ele não desenha (ver `Tracejado`).
- **Sem o quadrado vermelho, o Ler pode ficar menos achável.** A posição
  no meio continua, e é a mesma do site. Se o dono sentir falta do
  destaque, a volta é uma moldura que só fica vermelha com o Ler aberto.
- **Nada disto foi visto num aparelho:** o próximo APK é a validação.
