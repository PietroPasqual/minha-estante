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
