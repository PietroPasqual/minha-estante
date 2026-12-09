# 0082 — Toque e telas estreitas

Data: 2026-12-08
Situação: aceita no código; falta o olho do dono no aparelho (regra 11)
Contexto do passo: Passo 5 do roteiro "Estanty mobile: o essencial".
Revisamos os alvos de toque abaixo de 48 e os cortes em 320 de largura.

## O que mudou

- **Os chips de gênero e de tipo da Descobrir (`ChipLeve`) passaram de 34
  para 38 de altura.** Com o `hitSlop` de 5 em cima e embaixo, o toque
  fica com 48. As fileiras continuam a 10 uma da outra. Assim as áreas de
  toque de duas fileiras só se encostam, sem se cruzar. O teste confere as
  duas coisas.
- **O campo da busca da Estante ganhou `minWidth: 0`.** Na prévia web, o
  campo dentro da fileira com `flex: 1` não encolhia abaixo da largura
  própria. Ele empurrava a lupa para fora e cortava o texto, em 320 e no
  protótipo estreito. No Android e no iOS o `TextInput` já encolhe, então
  ali nada muda. É o único campo do app com ícone na mesma fileira.

## O que fica para o aparelho

O roteiro pede para reproduzir o corte da busca no aparelho, e aqui não
há aparelho. O dono confere em 320 de largura e com a fonte do sistema
aumentada. Se o corte aparecer no celular mesmo com o `minWidth: 0`, a
causa é outra, e o assunto volta.

## O que não mudou

Os outros alvos que revisamos já tinham 44 ou mais com folga: o `+1`, o
Reler, a estrela, os botões do topo da Estante (48 desde a ADR 0081) e as
fileiras da mesa do Ler.

## Complemento: o campo de minutos do cronômetro

Nos prints do E3 apareceu outro corte em 320: o botão "Iniciar" do
cronômetro saía pela borda do cartão. O campo de minutos não tinha largura
própria e, na prévia web, ocupava a largura padrão de um campo de texto.
Agora tem 88 de largura, o que basta para os três dígitos que ele aceita
(até 720). No aparelho, ele também deixa de variar com o texto digitado.

## Complemento: a página da obra (Fase 2, passo 2, 09/12)

- **O esqueleto da capa tem o tamanho da capa (76×108).** Antes era
  96×138, e a página encolhia quando a obra chegava. A capa não cresceu,
  porque em 320 o nome em Anton perderia espaço.
- **Uma barra de progresso fina embaixo do contador**, na cor do status,
  só quando a obra tem total. O texto "de N cap." continua.
- **As tags viraram selos**, iguais aos de gênero do cartão (fundo
  `surface2`, Archivo 12, sem borda), em vez de uma frase com pontos.
- **Arquivar e Apagar ficam lado a lado, depois de um divisor fino.** Os
  dois mantêm a borda 2, porque se tocam (ADR 0078). O texto pode quebrar
  de linha em vez de encolher. Com a fonte do sistema a 1,3× ou mais, eles
  se empilham.
- **Resposta ao toque** no "−", no "Editar a obra", em Arquivar e Apagar
  (o fundo muda) e no link "Ler ↗" (a opacidade cai). O estado fica numa
  `View` de dentro, e o estilo do `Pressable` continua o mesmo.
- **O histórico de leituras virou um `Cartao discreto`** com uma linha
  fina entre os dias, porque só informa (ADR 0078).
- **O link continua texto.** A proposta pedia um botão com borda fina, mas
  borda fina é de quem só informa.

### Testes

`detalhe-tela.test.tsx`: o esqueleto e a capa com o mesmo tamanho; a barra
na cor do status e sem total nenhuma barra; cada tag um texto; o histórico
num cartão discreto com a linha entre os dias; Arquivar e Apagar em
fileira depois do divisor, e em coluna com a fonte a 1,5×.

## Complemento: Perfil, aviso e seleção (Fase 2, passo 5, 09/12)

- **O Perfil carrega com um esqueleto** (a foto e três linhas num cartão
  fino, mais dois blocos), e não mais com o indicador de giro do sistema.
  O conjunto continua com o nome acessível "Carregando".
- **O status do Perfil fica numa caixinha `surface2` com uma faixa
  vermelha de 3 (`borda.enfase`) à esquerda.** Antes era uma linha solta,
  igual ao resto do texto. O nome acessível ("Status: …") não mudou.
- **O "Lendo agora" do Perfil mostra que abre a obra**: uma seta "→" em
  `muted` no fim, e o fundo muda sob o dedo. O estado fica numa `View` de
  dentro, e o rótulo do botão não mudou.
- **O aviso com Desfazer ganhou uma faixa vermelha de 4 à esquerda.**
  Antes ele tinha o mesmo fundo e a mesma borda dos cartões e se perdia
  entre eles. O fundo continua `surface`. A proposta pedia o `tipBg`, mas
  nele o "Desfazer" vermelho fica abaixo de AA (4,48 no claro e 4,30 no
  escuro).
- **Na barra de seleção, cada status leva um quadradinho 8×8 na cor
  dele**, e um divisor fino separa os status de ★, Pasta, #Tag e
  Arquivar. Os botões mudam o fundo sob o dedo. O `Pressable` mantém a
  altura mínima de 44, e o estado fica numa `View` de dentro.

### Testes

`perfil-tela.test.tsx`: o esqueleto com o nome "Carregando"; a caixinha
do status com a faixa e o fundo; a seta dentro do botão do "Lendo agora".
`selecao-tela.test.tsx`: o quadradinho na cor de cada status, a altura
mínima e o divisor. `fim-tela.test.tsx`: a faixa vermelha do aviso.

## Complemento: a marcação da seleção (Fase 2, passo 5b, 09/12)

O dono achou feia a marcação da seleção na Estante. Os problemas eram
estes:

- a caixa de marcar (22, com o ✓ de 12) ficava colada no canto de cima à
  esquerda, por cima da faixa, da borda e da capa;
- o cartão marcado ganhava um contorno vermelho de 3 _por fora_ da borda
  de tinta, com um raio diferente (`medio` contra `grande`);
- os não marcados ficavam a 0,75 de opacidade, apagados como se
  estivessem desligados;
- a ★ e o +1 continuavam à vista sem responder.

O que mudou:

- **A marcação mora no próprio cartão.** `CartaoDaObra`, `CartaoDeGrade`
  e `Lombada` recebem `marcacao` (indefinida fora da seleção). O
  `Marcavel` ficou só com o papel de caixa de marcar para o leitor de
  tela: o nome da obra, o estado e o conteúdo escondido. Ele não desenha
  mais nada.
- **A caixa (`CaixaDeMarcar`) tem 28, borda 2 na tinta e `raio.pequeno`.**
  Marcada, ela fica vermelha com o ✓ de 16 em `sobreRed`. Ela fica no
  lugar da ★: no canto do título na lista e no canto da capa na grade. Na
  lombada ela fica no alto, debaixo da cor do status, e o nome encurta
  para não passar por baixo.
- **Marcada, a borda do próprio cartão fica vermelha e chega a 3**
  (`borda.enfase`): a borda de 2 troca de cor, e uma linha de 1 por
  dentro completa. Assim não há borda dupla nem deslocamento de 1 ao
  marcar. Na grade, a borda vermelha fica sobre a capa.
- **A opacidade de 0,75 saiu.** O não marcado fica igual ao cartão
  normal, com a caixa vazia.
- **Na seleção, a ★ sai e o +1 (ou Reler/Rever) fica invisível**, sem
  receber toque. O espaço do +1 continua lá, então o cartão não muda de
  altura ao entrar na seleção e a lista não pula.
- **Os quadradinhos coloridos da barra de seleção saíram.** Os botões de
  status voltaram a ser só texto. O divisor e a resposta ao toque
  ficaram.

### Testes

`selecao-tela.test.tsx`:

- fora da seleção há a ★ e o +1, e não há caixa;
- na seleção a ★ sai, a caixa aparece e o +1 fica invisível e sem toque;
- marcada, a borda do cartão fica vermelha e a caixa ganha o ✓;
- a grade e a lombada com a caixa e a borda;
- o `Marcavel` sem opacidade;
- os botões de status sem quadradinho.

`movimento-e-escala.test.tsx`: o teto do ✓ passou para a
`CaixaDeMarcar`.
