# 0040 — A Privacidade: quem vê o perfil, a estante e o nível

Data: 2026-10-02
Situação: aceita
Contexto do passo: Passo 12d do prompt mestre ("Perfil, dados e
configurações": Privacidade, e "separação clara entre configuração da conta,
preferência do aparelho e o que é público")

## O que a produção disse (02/10, só leitura e contagens agregadas)

- **Os 46 perfis estão com `visibilidade = 'publico'`**, e o padrão da
  coluna é `'publico'`.
  - A web acredita no contrário: o `VISIBILIDADE_PADRAO` de
    `lib/relacao.js` é "amigos", e o comentário dele diz que o passo 2 do
    `feed-desligado.sql` "desce de volta todo mundo que estava em
    público".
  - Esse passo está **comentado** no arquivo, como opcional, e não foi
    rodado.
  - Resultado: todas as contas com perfil estão abertas a qualquer conta
    logada, inclusive as de quem nunca escolheu isso.
- `estante_visivel`: 44 em "amigos" e 2 em "publico". `mostrar_nivel`: os 46
  ligados.
- `pode_ver_estante` trata a conta **sem** linha em `perfis` como "amigos"
  (`coalesce(..., 'amigos')`), e abre "amigos" também ao colega de grupo,
  o que a web não espelha.

## O recorte

Uma tela nova, **Privacidade** (`app/privacidade.tsx`), aberta pela Conta.
Ela tem o que, no painel de Privacidade da web, é da conta:

| Controle | Coluna |
| --- | --- |
| Quem vê o perfil | `visibilidade` |
| Quem vê a estante | `estante_visivel` |
| Se o nível aparece | `mostrar_nivel` |

A tela usa os mesmos textos da web, que dizem o alcance real de cada
escolha. Junto vão:

- o aviso de que o link público é outra porta, com um botão para ele;
- o aviso de ser sugerido a estranhos com os dois controles em "Qualquer
  pessoa";
- um resumo **"quem vê o quê"** para três pessoas: um amigo, quem só segue
  e qualquer pessoa com conta.

Ficaram de fora:

- **o que o feed publica**: o feed está fora do escopo (regra 8);
- **as anotações em lote**: "mostrar todas" e "esconder todas";
- **os bloqueados**: dependem do social, no Passo 11.

## Decisões

### As regras vêm da web, por vetor

`gerar-privacidade.mjs` (24 geradores) grava, a partir de `lib/relacao.js`:

- os três valores e os dois padrões;
- como uma linha torta é lida;
- quem vê o perfil e a estante para cada relação (nenhuma, eu mesmo, amigo,
  convite pendente, só segue, desconhecido) contra cada valor, inclusive os
  tortos.

O resumo da tela sai dessas regras. A diferença do grupo, que o banco abre e
a web não sabe, a tela diz em palavras: "Amigos" inclui quem está num grupo
com você.

### Só do servidor, sem cópia no aparelho

O Perfil (12c) mostra a última resposta sem rede. A Privacidade, não: uma
tela de privacidade com o estado de ontem pode fazer a pessoa achar que
fechou o que está aberto. Sem rede, ela diz que não sabe e oferece "Tentar
de novo".

### Gravar como no Perfil

As regras de gravação são as do 12c:

- é uma coluna por vez, por `update`, pela mesma fonte;
- não tem fila nem otimismo;
- a resposta tem de trazer o valor **cru** pedido, porque um valor torto
  viraria o padrão na leitura e passaria por confirmado;
- a linha que não existe não nasce aqui.

Para a conta sem linha, a tela diz o que vale hoje: ninguém vê um perfil que
não existe, e a estante vale como "Amigos".

Um toque por vez: enquanto grava, os chips e o interruptor não gravam de
novo. O teste pegou o interruptor passando por cima da guarda dos chips.

### A web não decide o padrão do app

O app lê o que está gravado. O padrão "amigos" só vale para um valor torto,
como na web. Ele não fala pelas 25 contas sem linha, cujo perfil nasceria
público.

## Custo

Bundle **+14,6 KiB** (iOS +14.951 bytes, Android +14.874), só JavaScript: iOS
4.945.846 bytes, Android 6.212.794, medido numa cópia limpa. **Folga de 161
KiB nas duas.** Nenhuma dependência nova.

## Mutações

Vinte e quatro mutantes no núcleo, no serviço, no escopo de colunas, na tela
e na Conta. Na primeira rodada, 23 pegos. Escapou a guarda de "salvando" do
`mudar`: os chips têm a deles, mas o interruptor não. Ele virou caso, e a
segunda rodada deu **1 de 1**.

## Decisões pendentes (do dono)

- **Os 46 perfis públicos e o padrão `'publico'`.** Fechar é o passo 2 do
  `feed-desligado.sql` (um `update` em massa) mais o `alter ... set default
  'amigos'`. Sobrescreve escolhas e não tem volta automática, e é decisão
  de privacidade (regra 12). Enquanto isso, a web e o banco discordam do
  padrão.
- **Criar o perfil pelo app** (ADR 0039), com que visibilidade.
- **As anotações em lote** e os bloqueados, nos próximos passos.

## Riscos

- **Nada disto rodou num aparelho.** O `Switch` nativo e os chips, com leitor
  de tela, só medindo.
- A tela confia na RLS de `perfis` e na `pode_ver_estante`, conferidas em
  produção; os testes usam dublê.
