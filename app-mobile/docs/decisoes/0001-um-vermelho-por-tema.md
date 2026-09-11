# 0001 — Um vermelho por tema, e o rótulo sobre ele é sempre o `paper`

Data: 2026-09-11
Estado: aceita
Contexto do passo: Passo 2 — design system

## O problema

Na web o vermelho da marca existe em três valores ao mesmo tempo:

| onde | valor |
|---|---|
| `index.css:86` | `--red: #DB392D` |
| `index.css:91` | `--red-rgb: 226, 59, 46` (que é `#E23B2E`) |
| `public/icone.svg`, `lib/janelinha.js:51` | `#E23B2E` |

O `--red-rgb` não é derivado do `--red`: é o valor anterior, mantido à mão.
Toda transparência do app (`rgba(var(--red-rgb), …)` aparece em nove lugares)
usa um vermelho 3% mais claro que o do preenchimento sólido ao lado dele.

Ninguém reclamou porque a diferença é pequena. Ela não fica pequena num
sistema tipado, onde a transparência e o sólido saem do mesmo token.

## A medição

Contraste WCAG sobre `--paper` (`#FBF7EF`), calculado, não estimado:

| par | razão | veredito |
|---|---|---|
| `#DB392D` sobre `#FFFFFF` | 4.53 | AA |
| `#DB392D` sobre `#FBF7EF` | **4.24** | só AA-grande |
| `#F1EADC` sobre `#FF5A47` (escuro) | **2.58** | reprova |

O comentário do `index.css` afirma 4.53 e está **certo** — sobre o branco.
O app quase nunca põe vermelho sobre branco: põe sobre o papel creme, que é
o fundo da tela. Nesse par o valor cai para 4.24 e o rótulo de um botão
vermelho deixa de passar em corpo de texto.

No tema escuro o problema é outro e maior: o `--ink` claro sobre o vermelho
claro dá 2.58, que reprova em qualquer tamanho.

## A decisão

**Um valor por tema, com o RGB derivado dele:**

- claro: `#D3372B`
- escuro: `#FF5A47`

`#D3372B` é `#DB392D` escurecido em 3,5%. Sobre o papel dá **4.51**; sobre o
branco dá 4.82. Não há regressão no par que já passava, e o par que o app
realmente usa passa a passar. A mudança é pequena o bastante para não ser
percebida como outra cor da marca — foi escolhida procurando o menor
escurecimento que alcança 4.5, e não uma cor nova.

**O rótulo sobre vermelho é sempre `--paper`**, nos dois temas:

| tema | rótulo | fundo | razão |
|---|---|---|---|
| claro | `#FBF7EF` | `#D3372B` | 4.51 |
| escuro | `#16130F` | `#FF5A47` | 6.00 |

Uma regra só, sem ramo por tema. É o mesmo padrão que a web já tinha
inventado para o dourado (`--sobre-gold`) e não tinha estendido ao vermelho.

## O que isto não decide

A web continua como está. Trocar `#E23B2E` no `public/icone.svg` mexe num
arquivo que serve favicon e manifest ao mesmo tempo, e há um teste que exige
o valor atual (`src/styles/__tests__/marca-e-icone.test.js:48`). A
`lib/janelinha.js:51` tem um teste equivalente. São três arquivos e dois
testes, em produção, por um ganho estético — trabalho de um PR próprio da
web, com o orçamento de 2,4 kB conferido, e não deste passo.

O ícone do app nativo nasce com `#D3372B`.
