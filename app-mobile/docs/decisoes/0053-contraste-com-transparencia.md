# 0053 — O contraste mede a transparência e os pares que faltavam

Data: 2026-10-06
Situação: aceita
Contexto do passo: Passo 14 do prompt mestre ("acessibilidade, desempenho e
endurecimento"), na parte que não pede aparelho

## O que havia

`contraste.test.ts` mede, nas duas paletas, a razão de contraste da WCAG.
Ele já cobria o texto principal, o masthead, os status sobre o papel, os
selos, o dourado (que só serve de preenchimento) e a barra da meta.

**Faltavam duas coisas:**

- **as cores com transparência.** A função lia só `#hex`, e o texto
  secundário (`muted`) e a tinta da dica (`tipInk`) são `rgba`. O que o
  olho vê depende do fundo, e o texto secundário é o segundo mais usado do
  app;
- **os pares sobre a superfície do cartão.** No escuro, `surface` é **mais
  clara** que o papel: uma cor que passa sobre o papel pode não passar
  sobre o cartão.

## A medida

A cor transparente agora é **misturada ao fundo** antes de medir. Um caso
confere a mistura com valores conhecidos: preto a 50% sobre branco dá 3,95.

| Par                                                             | Claro         | Escuro        |
| --------------------------------------------------------------- | ------------- | ------------- |
| texto secundário, nos seis fundos onde aparece                  | 7,15 a 7,88   | 6,02 a 7,57   |
| a dica no fundo dela                                            | 11,11         | 8,48          |
| status, erro e sucesso sobre o cartão                           | 4,83 a 7,38   | 5,19 a 7,31   |
| texto principal nos fundos de capa, botão desligado e conquista | 15,17 a 17,01 | 10,36 a 12,83 |

**Todos passam AA (4,5).** Nenhuma cor mudou.

**O único par abaixo é o vermelho sobre `surface2` no claro (4,21).** Ele
só aparece como preenchimento (a barra da meta e o gráfico), onde o mínimo
é 3:1. Um caso registra que ele reprova como texto e passa como
preenchimento, para lembrar se um dia virar texto.

O texto secundário também é medido sobre o fundo do botão desligado. A
WCAG dispensa os controles desligados, mas o app quer que eles sejam
legíveis.

## Mutações

**Oito mutantes, 8 pegos.** Eles cobriram:

- o texto secundário mais claro nas duas paletas;
- a dica mais clara;
- a superfície do escuro mais clara;
- o fundo da capa do escuro mais claro;
- o `social` do escuro mais escuro;
- a transparência ignorada na mistura;
- a mistura invertida.

Um nono mutante encurtava a lista de fundos **no próprio teste**. Com as
cores de hoje, que passam em todos os fundos, ele não tinha como ser pego,
e não conta.

## Custo

Nenhum no app: só o teste mudou. Numa cópia limpa, o Android saiu idêntico
(6.360.582), e o iOS variou 2 bytes (5.093.711) sem mudança de código.
**A folga continua em 17 KiB.**

## Riscos

- **A conta não vê a tela.** Ela mede os pares que o código usa. Uma cor
  sobre uma capa de obra (uma imagem) não tem como ser medida assim.
- **Nada disto rodou num aparelho.** O brilho, o modo de cores do sistema
  e a tela ao sol só se julgam no aparelho.
