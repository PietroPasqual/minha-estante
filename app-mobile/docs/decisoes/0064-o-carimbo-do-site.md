# 0064 — O carimbo do site, no app

Data: 2026-12-04
Situação: aceita no código; falta o olho do dono no aparelho (regra 11)
Contexto do passo: Passo 16j, pedido do dono: "dar uma estilizada para
lembrar minimamente o site também e o estilo que tudo começou"
Muda: ADR 0062 (o +1 e o "+" da barra deixam de ser chapados; os títulos
das abas saem da Space Grotesk)

## O pedido

O app está no estilo do Steely (ADR 0062), com as cores do site. O dono
quer que ele lembre, um pouco, o site e o primeiro desenho do app — o
desenho de borda grossa e sombra dura que o ADR 0057 trouxe da web.

## A decisão: duas marcas, e só duas

O site tem dois sinais que se reconhecem de longe: a **sombra dura
deslocada** (`box-shadow: 3px 3px 0 var(--ink)` com borda de 2 na tinta,
mais de cem vezes no `index.css`) e a **Anton** nos títulos e na marca.
"Minimamente" quer dizer escolher onde cada um vale:

- **O carimbo** (`src/componentes/Carimbo.tsx`): borda de 2 na tinta e a
  sombra da tinta, 3 para baixo e para a direita; ao tocar, a peça desce
  2 sobre a sombra. Só no que **registra leitura** — o **+1** (cartão da
  Estante, mesa da Home, detalhe da obra) e o **"+" da barra**. Espalhada
  por tudo, como era no ADR 0057, a sombra deixava de dizer "aperte aqui";
  num lugar só, ela é o gesto principal do app.
- **A Anton** nos títulos das abas (HOME tem a marca; ESTANTE, LER,
  DESCOBRIR), em caixa alta, 30/38: a mesma letra da logo e dos títulos
  do site. As telas abertas por cima seguem na Space Grotesk.

Os cartões, as listas, os chips e os outros botões ficam como no ADR 0062.

## Detalhes

- O RN não desenha sombra dura: é uma camada da tinta atrás da peça
  (como a antiga `Sombra`). A margem de 3 à direita e embaixo fica dentro
  do componente, para o cartão de canto cortado (`overflow: hidden`) não
  comer a sombra. O +1 mantém o alvo de 44.
- O "+" da barra sobe 17: o círculo de 46 com a sombra de 3 termina na
  altura dos ícones das abas, e o nome "Adicionar" fica na linha dos
  outros nomes (Passo 16i).
- No escuro a tinta é clara, e a sombra também: é como o site faz.

## Medido nesta execução

- `npm run conferir`: 134 suítes, 3620 testes, linhas 95,29%
  (`carimbo.test.tsx` novo; `desenho-do-site.test.tsx` atualizado: o +1
  agora tem a sombra na tinta).
- Orçamento: Android 6 517 530 bytes (folga 119 KiB); iOS 5 250 852
  (folga 118 KiB). Nenhuma fonte nova: a Anton já estava no app.
- Prévia web: as telas no escuro e no claro, e os 18 fluxos do Passo 16i
  passando.

## Rollback

Reverter o commit do Passo 16j. Para tirar só a sombra, o `BotaoMaisUm` e
a `BarraDeAbas` voltam a não usar o `Carimbo`.
