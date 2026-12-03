# 0060 — O Perfil do site, e a pessoa do topo abrindo o Perfil

Data: 2026-10-07
Situação: aceita
Contexto do passo: Passo 16e, o que o dono pediu depois de ver o Perfil
do app ao lado do Perfil do site
Muda: ADR 0039 (o Perfil deixa de ser só "nível, título e insígnias") e
ADR 0056 (a pessoa do topo abre o Perfil, e não a Conta)
Alterada por: ADR 0062 (03/12) — o cartão perde a alça torta e a régua; o
nome do bloco vira o rótulo miúdo, e a identidade, a borda no tom do vermelho

## O que o dono pediu

Ele perguntou "como está a aba de perfil pelo aplicativo?". A comparação
com o site mostrou duas diferenças, e propus as duas:

1. o Perfil do app ser o do site: os blocos, com os cartões de moldura e a
   etiqueta pendurada;
2. a pessoa do topo abrir o Perfil, com a troca "Perfil | Configurações"
   em cima, como no site.

A resposta: "pode fazer os dois ajustes e me manda como fica com as
molduras também".

## A moldura do site (`CartoesDoPerfil.tsx`)

**`CartaoDoPerfil`** é o `.perfil-card` da web:

- fundo de superfície, borda de tinta de 2,5, canto de 10 e a sombra
  deslocada de 5;
- **a alça**: a etiqueta vermelha pendurada para fora da borda de cima,
  inclinada (-3°; a `alt` vai do outro lado e inclina 2,5°);
- o título na letra de cartaz com a sombra vermelha;
- o botão de recolher no canto, com o nome do cartão ("Recolher Diário"):
  cinco botões "Recolher" seguidos não diriam nada a quem ouve a tela.

Os cartões de **identidade** (o topo, a sequência, o título e as
insígnias) têm a borda de 3, a sombra de 6 e a **régua vermelha** em cima,
e não recolhem — é a hierarquia da tela do site.

A alça é enfeite para o leitor de tela: o título do cartão já diz o
mesmo.

## A tela (`app/perfil.tsx` e `BlocosDoPerfil.tsx`)

As duas famílias do site, na ordem padrão de quem nunca mexeu em nada
(`modulos.js`):

**Quem a pessoa é e o que está acontecendo**

1. **O topo** (alça "Leitor"): a inicial no quadrado, o nome, o @, o
   título guardado e as insígnias, o selo **"Leitor desde"**, o nível e
   **as quatro caixinhas** — Entrou, Última vez online, Amigos e Obras na
   estante.
2. **A sequência** (alça "Sequência de leitura"): a chama acesa ou
   apagada, os dias seguidos, o recorde quando é maior, e o mapa dos seis
   meses. Some para quem nunca leu.
3. **O título**: a troca, como antes.
4. **As insígnias**: a escolha e a ordem, como antes.
5. **"Lendo agora"** (alça "Agora"): a capa, o tipo, onde parou e a barra.
   O título tem o verbo do tipo ("Vendo agora"). Some quando não há
   nenhuma.

**O acervo**, sob o próprio cabeçalho ("Acervo · N obras")

6. **Anime, séries & filmes** e **Mangá & livros** (alça "Estatísticas"):
   total, nota média e favoritos; a barra e a legenda dos status, com as
   arquivadas em vermelho; as releituras fora da barra; e "Ver estatísticas
   detalhadas".
7. **O diário**: três meses, e "Ver os outros N meses". A data que é um
   teto ganha o "~"; o término tem o risco vermelho, o recomeço o dourado.
8. **As favoritas**: a grade de capas.

Tocar numa obra (Lendo agora, diário, favoritas) abre a obra.

### O que conta o quê

Como no site:

- **os números do acervo e "Obras na estante" contam a estante inteira**,
  com as arquivadas à parte;
- **o diário e as favoritas mostram só o que está à vista**: arquivar é
  dizer "não quero mais ver isto".

### De onde vem cada coisa

A conta de cada bloco é **porte da web, conferido contra ela** (ADR 0007):

| no app | da web |
| --- | --- |
| `nucleo/statsPerfil.ts` | `features/perfil/statsPerfil.js` |
| `nucleo/diario.ts` | `lib/diario.js` |
| `nucleo/lendoAgora.ts` | `lib/lendoAgora.js` |
| `totaisDeReleitura`, `maisRelidas` | `lib/releitura.js` |

O vetor é `vetores/vitrine.json` (16 obras de exemplo, gerado de
`gerar-vitrine.mjs`); `vitrine.test.ts` confere 36 casos.

Os dados novos:

- **as datas da conta** (`datasDaSessao`): `created_at` e
  `last_sign_in_at` do usuário da sessão, como na web. Só as datas saem
  de lá — o e-mail e o token, não;
- **as leituras com a obra** (`leiturasDoPerfil`): os mesmos seis meses
  que a web carrega, do aparelho;
- **a estante inteira** (`todas`, no `useConquistasDaConta`);
- **os amigos**: a contagem que as conquistas já pediam ao servidor. Sem
  servidor, "—".

As datas seguem o formato do `HeroCard` ("3 mar 2025"; "7 out · 13:42",
com o ano só quando é outro), em `nucleo/datasDoPerfil.ts`.

## A pessoa do topo abre o Perfil

- **O botão do topo das abas se chama "Perfil" e abre o Perfil.**
- **"Perfil | Configurações"** fica no alto das duas telas
  (`AbasDoPerfil`). A Conta virou "Configurações".
- **Trocar de aba SUBSTITUI a tela** (`router.replace`): ir e voltar entre
  as duas não empilha nada, e o "Voltar" sai para a aba de onde a pessoa
  veio. A regra do ADR 0056 (nada de pilha de Contas) continua.
- A linha "Nível, título e insígnias" saiu das Configurações: o título e
  as insígnias moram no Perfil.

## O que ficou de fora, e por quê

O Perfil do site tem mais blocos. Ficaram para depois:

- **Destaques, Obra da vez e "Lendo agora" escolhido à mão**: dependem de
  colunas de `perfis` (`destaques`, `obra_da_vez`, `lendo_agora`) que o app
  ainda não lê nem grava;
- **Em exibição agora** e **Maior maratona**: precisam de consultas novas;
- **Amigos e Depoimentos**: são o social (Passo 11);
- **a bio, a foto, a moldura do avatar e a ordem dos blocos**: são
  edições do perfil que o app ainda não faz.

O recolher dos cartões fica na memória da tela: a web o guarda, e o app
ainda não.

## Os testes

- **`perfil-do-site.test.tsx`** (novo):
  - a alça fora do leitor de tela, inclinada, e do outro lado na `alt`;
  - o recolher, com o nome do cartão;
  - a régua e a borda dos cartões de identidade;
  - as datas;
  - a sequência (some sem leitura; a chama; o recorde);
  - o "Lendo agora" (o verbo, a posição, a barra vermelha e a verde);
  - os números (as caixas, a barra, a legenda com o verbo, as releituras,
    o vazio);
  - o diário (três meses e o resto; o "~"; os riscos);
  - as favoritas.
- **`perfil-tela.test.tsx`:**
  - as abas;
  - as quatro caixinhas e o "Leitor desde", e os travessões sem dados;
  - o "Lendo agora" pela leitura mais recente;
  - as arquivadas contando no acervo e fora do diário e das favoritas;
  - o caminho para as Estatísticas.
- **`perfil-servico.test.ts`:** as datas da sessão e as leituras dos seis
  meses.
- **`conta-tela.test.tsx`:** as abas, e a linha do Perfil fora.
- **`topo-e-abas.test.tsx`** e **`topo-no-roteador.test.tsx`:** a pessoa
  abre o Perfil; trocar de aba não empilha; o "Voltar" sai para a aba.

## Medido

- **Mutações: 42 de 42 pegas**:
  - a alça (escondida, inclinada, do outro lado), a régua, a borda, o
    recolher e o nome dele;
  - as abas (substituir e não empilhar; a aba aberta não faz nada);
  - a sequência (sumir, a chama, o recorde), o "Lendo agora" (o verbo, a
    barra verde), os números (o verbo, as arquivadas, o zero, a releitura,
    a nota), o diário (os três meses, o "~", os riscos, o toque) e as
    favoritas;
  - na tela: o que conta a estante inteira e o que conta só a vista, o
    "Lendo agora" pelas leituras, os amigos sem servidor, o "Leitor
    desde", a aba aberta;
  - a pessoa do topo, as abas das Configurações, as datas, os seis meses
    e a estante inteira no hook.
- **Testes:** 3.575 (130 arquivos), 72 a mais. O portão (`npm run
  conferir`) passa numa cópia limpa; os vetores, sem deriva (27).
- **Tamanho: +32,8 KiB** (iOS 5.156.888 bytes, Android 6.423.517). Folga
  de 210 KiB nos dois.

## Riscos

- **Nada disto foi visto num aparelho.** A alça inclinada e a sombra do
  título são desenho novo no app; o risco é o recorte da alça no Android.
- **A tela ficou mais longa** (oito cartões). No Android fraco, a rolagem
  é a primeira coisa a olhar.
- **A sequência e o mapa já existem na Pilha e nas Estatísticas**: o
  Perfil repete, como o site.
