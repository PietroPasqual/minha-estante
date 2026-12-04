# 0065 — Os cantos curtos

Data: 2026-12-04
Situação: aceita no código; falta o olho do dono no aparelho (regra 11)
Contexto do passo: Passo 16k, pedido do dono: "se quiser deixar tudo meio
quadrado", logo depois do carimbo do site (ADR 0064)
Muda: ADR 0062 (os cantos de 8, 12 e 18 e as pílulas do Steely)

## A decisão

O site é quase reto: o canto mais comum do `index.css` é 8, e o carimbo
(ADR 0064) pede peças firmes. Os cantos encurtam em `tokens.ts`:

| token | antes | agora | onde |
| --- | --- | --- | --- |
| `raio.pequeno` | 8 | **4** | chips, selos, status, abas da Estante, barras de progresso, a capa |
| `raio.medio` | 12 | **6** | cartões, campos, botões, o +1, o "+" da barra |
| `raio.grande` | 18 | **8** | os grupos de linhas e os cartões grandes |
| `raio.pilula` (999) | — | **sai** | |
| `raio.redondo` | — | **999** | só o que é redondo de verdade: o avatar (topo e Perfil) e o círculo da estrela na capa |

Os 29 usos da pílula viraram `raio.pequeno`, menos os três redondos e o
"+" da barra, que virou `raio.medio` — o quadrado carimbado do site.

Pessoas continuam redondas (o avatar é `50%` no site também); o resto é
"meio quadrado", como o dono pediu.

## Medido nesta execução

- `npm run conferir`: 134 suítes, 3620 testes, linhas 95,29%. Três testes
  do `desenho-do-site.test.tsx` tinham o canto escrito à mão (8 e 12) e
  passaram a 4 e 6.
- Orçamento: Android 6 517 533 bytes (folga 119 KiB). Só valores mudaram.
- Prévia web: as telas no escuro e no claro, e os 18 fluxos passando.

## Rollback

Voltar os valores de `raio` e trocar `raio.redondo` por `raio.pilula`, ou
reverter o commit do Passo 16k.
