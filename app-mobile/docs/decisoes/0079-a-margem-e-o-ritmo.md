# 0079 — A margem de 16 e o ritmo de 12 e 24

Data: 2026-12-08
Situação: aceita no código; falta o olho do dono no aparelho (regra 11)
Contexto do passo: Passo E2 do roteiro "Estanty mobile: o essencial". A
margem lateral de 24 tirava 48 pontos de uma tela de 412, e o conteúdo
da `Tela` separava tudo com o mesmo vão de 16: itens de uma lista, um
título e o que vem embaixo dele, e uma seção da outra.

## O que mudou

- **`espaco.margem` passou de 24 para 16.** Os 10 usos já passavam pelo
  token: o topo das abas, o topo das telas empilhadas (`margem - 4`, que
  encosta a borda do botão de voltar no conteúdo), o conteúdo e o rodapé
  da `Tela`, a lista e as contas da grade e das lombadas na Estante, e o
  carrossel da Descobrir. O título do topo continua alinhado com o
  conteúdo, agora a 16.
- **O vão entre os filhos da `Tela` passou de 16 para 12** (`espaco.padrao`),
  o vão entre itens.
- **O `TituloDeSecao` abre 12 acima dele** (era 8). Com o vão de 12, isso
  dá 24 antes de cada seção e 12 entre o título e o seu conteúdo.

O ritmo fica: 8 dentro de um grupo (os componentes já usavam
`espaco.apertado`), 12 entre itens e 24 entre seções.

### Por que no título, e não em grupos

O primeiro teste pôs 24 no vão da `Tela`. Na Home e na Descobrir, os
títulos se afastaram do próprio conteúdo, e os cartões da mesa ficaram
a 24 um do outro: nas telas, o título e os itens são filhos diretos da
`Tela`, e não grupos. Reagrupar mais de 20 telas era um passo bem maior.
O título já fazia o papel de começo de seção (o `marginTop` do ADR 0058),
então o vão de seção ficou nele.

## Medido na prévia

- 412: o conteúdo ganhou 16 pontos de largura. Na Home, os cartões da
  mesa ficam a 12 um do outro, e "Últimos progressos" e "Na estante" a 24
  do bloco anterior.
- 320: o Reler do cartão da Estante (ADR 0077) volta a caber na fileira
  do capítulo.

## O que fica para depois

- Na grade da Estante, um nome de 2 linhas mostrava o começo de uma
  terceira na prévia web ("JoJo's Bizarre Adventure: Steel Ball Run").
  Tratado no complemento abaixo.

## Complemento: o nome na grade

O nome da obra e o da pasta, na grade, têm no máximo duas linhas e a altura
mínima de 34, mas não tinham a altura de linha. Na Archivo 13, a linha
ficava com cerca de 14: duas somavam 28, e os 6 que sobravam na caixa
mostravam o topo da terceira. Em 412 acontecia com "JoJo's Bizarre
Adventure: Steel Ball Run"; em 320, também com "Tensei Shitara Slime datta
Ken", "Gavião Arqueiro" e "Secretly More Powerful…".

- **O nome ganha a linha de 17**, em `CartaoDeGrade` e em `PastaDeGrade`:
  duas linhas dão os 34 da altura mínima. As reticências caem no fim da
  segunda linha, e nada da terceira aparece.
- A distância até a linha do progresso não muda.

No aparelho, o corte em duas linhas é feito na montagem do texto, e o
vazamento talvez não aparecesse. A linha de 17 deixa as duas linhas iguais
nos dois lugares.

## Testes

- `topo-e-abas.test.tsx`: o título de seção abre 12 acima dele (era 8).
- O resto da suíte passou sem mudança.
- No complemento, `estante-tela.test.tsx`: na grade, o nome da obra e o da
  pasta têm duas linhas, e a altura mínima é igual a duas vezes a altura de
  linha.

## Rollback

Reverter o commit. Nada no banco, nada de dependência nova.
