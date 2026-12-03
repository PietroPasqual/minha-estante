# 0004 — Quatro destinos, com o lugar do quinto já reservado

Data: 2026-09-11
Estado: aceita
Contexto do passo: Passo 2 — navegação
Depende de: decisão 4 do Passo 1 (Social fica fora da Fase 1)
Alterada por: ADR 0058 (07/10) — o Ler fica no meio, mas sem o vermelho fixo
e sem o degrau: o dono o lia como a aba marcada. E pelo ADR 0062 (03/12) — o
meio da barra passa a ser o "+" de adicionar obra, e o Ler fica logo à direita
dele; continuam quatro destinos.

## O contexto

O prompt propunha cinco destinos: Pilha · Estante · **Ler** · Descobrir ·
Social. A decisão 4 do Passo 1 tirou o Social da primeira build de loja —
ele é o que puxa a revisão de conteúdo de usuário inteira, e o núcleo do app
(estante, sessão de leitura, offline) se sustenta sem ele.

Sobram quatro. E quatro com um botão central é um arranjo ruim: o centro de
uma barra de quatro cai **entre** dois itens, não em cima de um.

## A decisão

A barra tem **cinco posições fixas**. Na Fase 1, a quinta não é um destino
vazio nem um item desabilitado: ela simplesmente não é montada, e as quatro
restantes se distribuem em cinco colunas de grade com a terceira reservada
ao botão Ler.

```
 F1   [ Pilha ] [ Estante ] ( Ler ) [ Descobrir ] [   —   ]
 F2   [ Pilha ] [ Estante ] ( Ler ) [ Descobrir ] [ Social ]
```

O Ler fica na coluna 3 nas duas fases. É a barra vermelha do meio da pilha,
mais larga e elevada que os vizinhos, e o único elemento da interface que
repete a proporção de 78% do ícone.

## Por que não quatro colunas agora e cinco depois

Porque a posição de um destino na barra é memória muscular. Quem passar três
meses tocando "Descobrir" na quarta posição de quatro vai continuar tocando
ali quando ela virar a quarta de cinco — e ali, em cinco, ainda é Descobrir.
Reservar a coluna faz a promoção do Social custar zero para quem já usava o
app.

O custo é uma coluna de grade vazia à direita na Fase 1, com o Descobrir
fora do canto. É um desequilíbrio visível e assumido: mais barato que
reaprender a barra.

## O que fica fora da barra

**Perfil e configurações** vivem no avatar do masthead, alcançável de
qualquer tela. Isso não é economia de espaço — é que Perfil não é um lugar
onde se fica, é um lugar aonde se vai fazer uma coisa e voltar. A web já o
tratava como seção; no polegar ele é um destino de ida e volta.

## A alternativa recusada

Perfil como quinta aba e Descobrir dentro do fluxo de adicionar obra. Foi
recusada porque o Descobrir não é só "adicionar": "Em alta esta semana" e
"Para você" são leitura de descoberta, feitas sem intenção de adicionar nada
naquele momento. Enterrá-las num fluxo de adição transforma uma seção que se
navega numa etapa que se atravessa.
