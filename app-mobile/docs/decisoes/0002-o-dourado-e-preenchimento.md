# 0002 — O dourado é preenchimento, nunca texto

Data: 2026-09-11
Estado: aceita
Contexto do passo: Passo 2 — design system

## O problema

O critério de aceite do Passo 2 pede contraste AA em todos os pares de token.
O dourado não alcança, e não é por pouco:

| par | razão |
|---|---|
| `#F0A521` sobre `#FBF7EF` (claro) | **1.94** |
| `#F5B94A` sobre `#16130F` (escuro) | 10.51 |

No tema claro ele reprova por uma margem grande. Para chegar a 4.5 sobre o
papel, `#F0A521` teria de virar `#986915` — que não é dourado, é marrom.
Calculado: é preciso multiplicar os canais por 0,635.

Escurecer não é opção, então. E o par escuro passa com folga, o que torna a
tentação pior: seria fácil "resolver" só no claro e criar duas cores com o
mesmo nome fazendo coisas diferentes.

## A decisão

O dourado — e junto dele `medalha1`, `medalha2` e `medalha3` — é
**preenchimento**: estrela de nota, medalha de ranking, anel de marco,
fundo de selo. Nunca cor de texto, nunca cor de ícone de traço fino sobre
o papel.

Isso está no código, e não só aqui:

```ts
export const SOMENTE_PREENCHIMENTO: readonly NomeDeCor[] = [
  "gold", "medalha1", "medalha2", "medalha3",
];
```

Quando um elemento dourado precisa carregar palavra ou número, ele usa o par
de selo que já existe e já passa:

| par | claro | escuro |
|---|---|---|
| `badgeRatingInk` sobre `badgeRatingBg` | 6.26 | 6.80 |

É exatamente o que a web já fazia no selo de nota — a regra existia na
prática e não tinha nome.

## A consequência que vale dizer

Uma estrela dourada sozinha, a 1.94 sobre o papel, é visível como forma mas
não como informação para quem enxerga pouco. Por isso a nota nunca aparece
só como estrela: aparece como estrela **e** número, e o número usa o par do
selo. Vale a mesma regra do status — cor nunca é o único portador.
