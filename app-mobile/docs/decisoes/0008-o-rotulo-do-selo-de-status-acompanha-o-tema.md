# 0008 — O rótulo do selo de status acompanha o tema

Data: 2026-09-11
Situação: aceita

## Contexto

O card da Estante desenha o status como um selo cheio: um retângulo pintado
com a cor do status e o rótulo por cima. A primeira versão escreveu esse
rótulo em `#FFFFFF` para todo status que não fosse `lendo`.

No tema claro isso passa, porque as quatro cores de status são escuras:

| status     | branco sobre a cor (claro) |
| ---------- | -------------------------- |
| Lendo      | 4,83                       |
| Começar    | 6,33                       |
| Em pausa   | 7,38                       |
| Finalizado | 4,84                       |

No tema escuro as mesmas quatro cores são claras, e o mesmo branco despenca:

| status     | branco sobre a cor (escuro) |
| ---------- | --------------------------- |
| Lendo      | 3,09                        |
| Começar    | 3,01                        |
| Em pausa   | 3,15                        |
| Finalizado | 2,24                        |

O rótulo do selo tem 9 pt em maiúsculas. Nada disso chega perto dos 4,5:1 de
AA, e é justamente o texto que diz em que pé a obra está.

Um valor fixo escrito no meio de uma tela não tem como saber em que tema vai
ser desenhado. O defeito não é a cor branca: é a cor não pertencer à paleta.

## Decisão

A paleta ganha `sobreStatus`, a cor do rótulo desenhado por cima de qualquer
uma das quatro cores de status. Ela vale `#FBF7EF` no claro e `#16130F` no
escuro — os mesmos valores de `sobreRed`, pelo mesmo motivo do ADR 0001: no
claro o rótulo é o papel sobre uma cor escura, no escuro é a tinta sobre uma
cor clara.

Medida contra as quatro cores, em ambos os temas, a razão mais apertada é
4,52 (Lendo, no claro) e a mais folgada é 8,28 (Finalizado, no escuro).

`sobreRed` continua existindo e continua sendo o que o ADR 0001 diz: a cor do
rótulo sobre o vermelho da marca, que aparece em botão e masthead, não só em
selo de status. Os dois coincidem hoje; são regras diferentes e podem deixar
de coincidir.

## Consequências

- `src/testes/contraste.test.ts` mede `sobreStatus` contra as quatro cores de
  status nos dois temas e reprova abaixo de 4,5:1.
- O mesmo arquivo guarda o motivo do token existir: um teste que afirma que o
  branco fixo reprovaria nas quatro cores do tema escuro. Trocar `sobreStatus`
  por `#FFFFFF` no escuro derruba a suíte com as quatro razões na mensagem.
- Nenhuma tela escreve cor de texto literal sobre um fundo de status.
