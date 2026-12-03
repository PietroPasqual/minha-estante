# 0057 — O desenho do site, no app

Data: 2026-10-07
Situação: aceita
Contexto do passo: Passo 16b, o que o dono disse do segundo APK (ADR 0056),
com cinco capturas: Estante, cartões, Descobrir, Ler e Pilha
Alterada por: ADR 0062 (03/12) — o desenho do Steely: o cartão chapado no
lugar da sombra deslocada, sem a faixa, a caixa alta, o pontilhado e a letra
de máquina; o "+" da Estante vai para a barra de baixo. A prévia continua.

## O que o dono pediu

"Tá bem feio, arruma tudo. O design em geral com vários defeitos e
probleminha ali e aqui que fazem parecer algo sem graça perto do site."
E, antes de gerar outro APK: "me manda como está a tela".

## A prévia: o app e o site renderizados aqui

Um APK leva meia hora, e o dono valida pelo celular. Para mostrar a tela
antes e comparar com o site, montei duas prévias **fora do repositório**,
na pasta de rascunho da sessão:

- **O site** (`app-react`) compilado com um Supabase de mentira, que devolve
  uma estante de exemplo.
- **O app** exportado para a web (`expo export --platform web`, com o
  `react-native-web` instalado só na cópia de rascunho). Roda o código de
  verdade das telas e o repositório de verdade, num SQLite dentro do
  navegador semeado com a mesma estante. Só as peças que falam com o
  servidor (o cliente do Supabase, a sessão, a Descobrir e a
  sincronização) são trocadas por versões de mentira, no `metro.config.js`
  da cópia.
- O Chromium tira os prints em 412 pontos de largura, a do celular do dono.

**Nada disso entrou no app nem no `package.json`.** Dependência nova é
decisão do dono (regra 10). Se a prévia virar ferramenta do projeto, o
`react-native-web` e o `react-dom` entram como dependências de
desenvolvimento, com essa justificativa. **Decisão pendente do dono.**

A prévia não substitui o aparelho: o Android desenha sombra, fonte e
imagem do jeito dele. Mas ela pegou os defeitos que o dono fotografou, e
mais três que ele não tinha visto.

## O que estava errado

1. **As capas vazias.** Os filmes e séries (capas do TMDB) apareciam como
   quadrados escuros sem nada. A capa só desenhava a inicial **quando a
   imagem falhava**, e uma conexão que trava não é uma falha: o Android
   espera, e o quadrado fica vazio.
2. **O cartão da obra** não lembrava o do site: título pequeno, estrela
   solta no meio, "Rever" largo espremendo o nome ("Gigantes de / Aço"),
   e nenhuma noção de quanto falta.
3. **A Estante gastava meia tela antes da primeira obra:** sete abas em
   duas linhas, a contagem, Filtros e "+ Adicionar", e mais Lista, Grade,
   Lombadas e Selecionar noutras duas.
4. **As lombadas da Pilha cortavam o começo do nome** ("eed", "ch"). O
   texto girado era medido na largura da lombada (36) antes de girar.
5. **Na Descobrir, "Ver na estante" quebrava em duas linhas** dentro do
   botão.
6. **No Ler, o cartão de começar tinha moldura dupla:** a `Sombra` já
   desenha a borda, e o cartão desenhava outra.
7. **O topo e a barra de baixo não eram os do site**, e o fundo era chapado.
8. **"Últimos progressos":** cada data terminava num ponto diferente.

## O que mudou

### A capa (`Capa.tsx`)

- **A inicial fica sempre por baixo da imagem.** A imagem a cobre quando
  chega; enquanto não chega, ou se nunca chegar, a capa tem cara de capa.
  Para o leitor de tela, a letra não existe.
- **O desenho é o `.cover-ph` do site:** o fundo da capa com pontos e a
  inicial na letra de cartaz. Borda arredondada em 8 e, onde o site tem,
  a sombra deslocada (`comSombra`).

### O cartão da obra (`CartaoDaObra`)

O `.card` da web:

- a faixa com a cor do status na borda esquerda;
- o selo do status e a estrela no alto;
- a capa maior, com sombra;
- o nome na letra de cartaz, em caixa alta;
- os selos: o tipo (fora do mangá, com a temporada), "Faltam N" em
  vermelho, "Em dia ✓" em verde, a releitura e o volume;
- no rodapé tracejado, o capítulo em número grande (sublinhado de
  vermelho enquanto avança), o total ao lado, e o +1 ou o Reler;
- a barra do quanto já foi, verde quando acaba.

**Os três alvos continuam irmãos** (abrir, favoritar, avançar), com os
mesmos nomes para o leitor de tela.

### A Estante

- **A busca com a lupa.**
- **Uma linha só:** a contagem na letra de máquina, os três modos num
  controle de ícones, Filtros e Selecionar.
- **As abas numa fileira que corre de lado, com a contagem dentro**
  (`TODOS 17`, `LENDO 6`). Ativa, a aba ganha a cor do status e a sombra.
  O nome continua sendo só o da aba; a contagem vai no valor, que o
  leitor de tela lê depois do nome. Ela usa a mesma regra da aba
  (`filtrarObras`).
- **O "+" redondo no canto** (o `.fab` do site) no lugar de
  "+ Adicionar". Ele some na seleção, que tem barra própria. A frase da
  estante vazia passou a apontar para ele.
- **O fundo pontilhado** do site (`Pontilhado`).

### O topo e a barra de baixo

- **O topo é o `.masthead` do site:** a marca numa caixa de borda clara,
  com o cursor vermelho; a grade de pontos e as listras em diagonal; a
  faixa vermelha de 5; os botões quadrados com a sombra deslocada. **Nas
  quatro abas, o topo mostra a marca**, como o site, e não o nome da aba.
  A aba ativa é dita pela barra de baixo.
- **A barra de baixo é a `.bottom-nav` do site:** o risco vermelho em cima
  da aba ativa, rótulos sem caixa alta. **O Ler continua no meio, em
  destaque** (ADR 0004): o quadrado vermelho com sombra, um degrau acima.

### O resto

- **Pilha:**
  - as lombadas com o nome inteiro, de baixo para cima (a caixa do texto
    nasce com o comprimento da lombada e gira inteira);
  - "Em cima da mesa" com o cartão novo, e com o abrir e o +1 como
    irmãos — antes o +1 estava DENTRO do botão de abrir;
  - os progressos com os números na letra de máquina e a data numa coluna
    fixa.
- **Descobrir:**
  - "✓ Na estante" e "＋ Fila" em caixa alta, numa linha, com a borda do
    site;
  - os cartões das Populares mais largos, com o nome na letra de cartaz;
  - a busca em caixa, e não em pílula.
- **Ler:**
  - sem a moldura dupla;
  - o botão principal vermelho, como o do site; o de perigo, no contorno;
  - as chaves com o botão claro.
- **Conta:** as linhas do menu viraram caixas com a sombra e uma seta.
- **Detalhe da obra e Perfil:** o nome na letra de cartaz; a faixa
  vermelha no alto do cartão do Perfil.
- **A letra de máquina** (`familias.mono`): a do sistema — Menlo no iOS,
  monospace no Android. Nada a baixar.

## Os testes

- **`desenho-do-site.test.tsx`:**
  - a inicial por baixo da imagem, escondida do leitor de tela;
  - a imagem que falha sai;
  - a sombra da capa ocupa o próprio espaço;
  - a faixa na cor do status;
  - "Faltam" e "Em dia", e a barra só com total;
  - o tipo fora do mangá, com a temporada;
  - o número grande e o nome em caixa alta;
  - a lombada girada com o comprimento certo;
  - "✓ Na estante" numa linha;
  - a letra de máquina por plataforma.
- **`aba-estante.test.tsx`:**
  - a contagem de cada aba;
  - o modo marcado;
  - o "+" que some na seleção.

## Medido

- **Mutações: 21 de 21 pegas** (a capa, o cartão, a lombada, o botão das
  Populares, as contagens, o modo marcado, o "+" na seleção, a letra de
  máquina e a marca do topo).
- **Testes:** 3.449 (127 arquivos), 17 a mais. O portão (`npm run
  conferir`) passa.
- **Tamanho: +12,8 KiB** (iOS 5.110.516 bytes, Android 6.377.248). **Cabe
  no teto por 484 bytes no iOS e 752 no Android.** Qualquer acréscimo
  passa do teto. **O dono decidiu em 07/10:** o teto passa a ser o medido
  mais 256 KiB, como em 02/10 (iOS 5.372.000, Android 6.639.000; a conta
  está no `orcamento.json`).

## Riscos

- **Nada disto foi visto no aparelho.** A prévia é o navegador. Sombra,
  pontilhado em SVG e o texto girado podem sair diferentes no Android: o
  próximo APK é a validação.
- **O pontilhado é um SVG por tela** (no topo, outro). Num Android fraco,
  vale olhar se a rolagem da Estante continua lisa.
- **O cartão ficou mais alto** (como o do site): cabem menos obras por tela.
