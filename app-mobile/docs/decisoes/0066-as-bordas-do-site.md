# 0066 — As bordas do site e o avatar quadrado

Data: 2026-12-04
Situação: aceita no código; falta o olho do dono no aparelho (regra 11)
Contexto do passo: Passo 16l, pedido do dono: "adicionar as bordas que tem
no site no aplicativo e fazer a foto do usuário ser quadradinha"
Muda: ADR 0062 (a borda fina e apagada do Steely; o avatar redondo) e ADR
0065 (`raio.redondo` deixa de valer para o avatar)

## A decisão

- **A borda do site:** `border: 2px solid var(--ink)` é a regra mais
  repetida do `index.css` (125 vezes). No app, `borda.padrao` vai de 1
  para **2** (e `borda.enfase` de 2 para 3), e toda borda de caixa — o
  cartão, os grupos de linhas, os campos, os chips e as abas não
  marcados, os botões secundários, a capa, a lombada, a barra de baixo e
  a de seleção — sai da `linha` (a tinta a 16%) e da `contorno` para a
  **tinta**. Os 77 usos já passavam por `borda.padrao`: os valores mudam
  num lugar.
- **O que continua apagado, de propósito:** as divisórias entre linhas
  (são fundo, não caixa), o filete do diário, o botão "−" sem capítulo
  (desligado), o trilho do interruptor e os gráficos (barras e mapa de
  calor, com 1 e a `linha`: o quadradinho de 10 com borda de 2 na tinta
  virava grade preta).
- **O avatar é quadradinho:** o do topo (40) e o do Perfil (76) passam a
  `raio.medio` (6). `raio.redondo` fica só para o círculo da estrela na
  capa.

No escuro a tinta é o creme claro, e a borda também — como no site.

## Medido nesta execução

- `npm run conferir`: 134 suítes, 3620 testes, linhas 95,29%. Seis
  expectativas tinham a borda fina escrita à mão (`desenho-do-site`,
  `perfil-do-site`, `para-voce-tela`) e passaram a 2 na tinta.
- Orçamento: Android 6 517 490 bytes (folga 119 KiB).
- Prévia web: as telas no escuro e no claro, e os 18 fluxos passando.
- O contraste da tinta sobre o papel e a superfície passa de longe o 3:1
  das bordas de controle (WCAG 1.4.11); a `contorno` segue nos tokens e no
  `contraste.test`, sem uso nas telas.

## Rollback

Voltar `borda` a 1/2, trocar `borderColor: cor.ink` das caixas por
`cor.linha` (os campos por `cor.contorno`) e os avatares a `raio.redondo`
— ou reverter o commit do Passo 16l.
