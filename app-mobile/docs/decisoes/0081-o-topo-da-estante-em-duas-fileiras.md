# 0081 — O topo da Estante em duas fileiras

Data: 2026-12-08
Situação: aceita no código; falta o olho do dono no aparelho (regra 11)
Contexto do passo: Passo 4 do roteiro "Estanty mobile: o essencial". Antes
da primeira obra havia três fileiras: a busca com os filtros, a contagem
com os modos e a seleção, e as abas de status. O dono viu duas
alternativas em protótipo e escolheu a B.

## O que mudou

- **A busca e os filtros continuam na primeira fileira**, com a busca
  larga.
- **Os modos e a seleção foram para a fileira das abas**, no fim à
  direita. As abas continuam correndo de lado, agora na largura que sobra.
- **Os três modos viraram um botão só.** Ele mostra o ícone do modo
  aberto, e cada toque passa ao próximo: lista, grade, lombadas e de volta
  à lista. O nome diz os dois ("Ver em grade, agora em lista"). Dentro de
  uma pasta, o topo usa o mesmo botão. O controle de três botões (o
  `.segmentado` da web) saiu do código.
- **A linha "17 obras" saiu.** A aba Todos já mostra o número, também no
  valor acessível. A linha só volta quando há busca ou filtro ("3 obras
  encontradas"), quando a estante ainda carrega ou quando a leitura falhou
  ("Estante não lida").
- **Filtros, seleção e modo têm 48×48** (eram 46).

Em 412×915 a primeira obra sobe cerca de 60 pontos. Nenhuma função ficou
escondida.

## A alternativa que não veio

- **A: tudo na fileira da busca** (busca, filtros, modo e seleção, com as
  abas embaixo). Em 412 a busca já cortava o texto, e em 320 ficava com
  cerca de 120 pontos.

## O que fica para depois

- Em 320, a fileira das abas mostra cerca de uma aba e meia de cada vez.
  Se incomodar, a seleção pode ir para a fileira da busca.
- A lupa da busca some quando o campo fica estreito na prévia web. É o
  ponto 2 do Passo 5.

## Testes

- `aba-estante.test.tsx`: a contagem é a da aba Todos, e a linha só
  aparece com busca ("1 obra encontrada"); o botão de modo diz o modo
  aberto e o próximo e anda com o toque; modo, filtros e seleção têm 48.
  Os testes que tocavam em "Lista", "Grade" e "Lombadas" passam pelo botão
  novo.

## Rollback

Reverter o commit. Nada no banco, nada de dependência nova.
