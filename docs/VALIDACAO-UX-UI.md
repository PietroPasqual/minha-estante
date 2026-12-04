# Validação das melhorias de UX/UI — dezembro de 2026

O documento "Estanty — Validação de Melhorias de Uso (UX) e Aparência
(UI)" propôs oito itens (UX 01–04, UI 01–04) e um plano em três ondas.
Antes de mexer em qualquer coisa, cada item foi conferido contra o código
da `main` (commit `463eb04`) e contra o app rodando no Chromium, com o
harness de `docs/telas/`.

**O que mais pesou na conferência:** as capturas citadas pelo documento
(`depois-dark-360x800.jpg` e `depois-dark-1440x900.jpg`) são de antes de
várias mudanças que já entraram. Na foto, a lixeira e o lápis aparecem na
linha do capítulo. No código de hoje eles estão no menu `⋯`. Por isso
cada item abaixo diz o que o **código** mostra, e não o que a foto
mostrava.

Os quadrados com "1", "2", "6" nas fotos também enganam: são as capas de
mentira que o `capturar.mjs` gera (um SVG colorido com o número da obra),
e não o desenho de "obra sem capa" do app.

## O resultado, item por item

| item | o que o documento pedia | o que o código mostrava | o que foi feito |
|---|---|---|---|
| **UX 01** | tirar editar/excluir da linha do capítulo | **já resolvido**: Editar e Excluir moram no menu `⋯` (`Card.jsx`), e a linha de baixo tem só `−`, o número (que se toca para digitar), `+` e o total | nada |
| **UX 02** | faixa "Para retomar" no topo da aba Lendo | **valia**: nada destacava a obra com capítulo novo, e na ordenação padrão os favoritos sobem antes da data, então "o que li por último" não estava no topo | **feito**: `ParaRetomar.jsx` + `lib/retomar.js` |
| **UX 03** | motivo nas sugestões; filtro por clima/ritmo | **motivo já existe**: cada card do *Para você* diz a regra que o trouxe ("Porque você avaliou bem obras de Fantasia", `useParaVoce.js`), e estante nova recebe a escolha de gêneros | motivo: nada. Clima/ritmo: **não feito**, ver abaixo |
| **UX 04** | 3 gostos no onboarding; exportar citações como imagem | **metade existia**: o onboarding oferecia as populares do Estanty como grade de toque, e o *Para você* só pedia gêneros a quem abrisse a aba sem base | **feito**, numa segunda rodada: até 3 gêneros no primeiro passo da entrada, e a "Citação em cartão" no menu `⋯` |
| **UI 01** | menos pílulas na face do card | **valia**: até nove sinais com o mesmo peso | **feito**: tags, "Faltam N"/"Em dia", volume e resenha viram texto miúdo |
| **UI 02** | capa tipográfica 2:3 para obra sem imagem | **metade existia**: o card e a grade da estante já tinham a capa tipográfica, mas a estante pública, a do amigo, o perfil e a retrospectiva não passavam o `tipo` à `Capa` e caíam na inicial solta | **feito**: o `tipo` chega a essas telas |
| **UI 03** | enxugar o que fica acima do primeiro card | **metade existia**: a dica já se dispensa de vez (✕ grava `estante:dicas-off`), a meta já cabe numa linha no celular e a busca duplicada já saiu | **feito**: a contagem que repetia o selo da aba sai da vista no celular |
| **UI 04** | vista "pôsteres puros" na estante pública | **valia**: a pública tinha Lista e Grade, as duas com capítulo e barra de progresso | **feito**: terceira vista, "Capas" |

## O que mudou

### UI 01 — a face do card com quatro sinais de primeira leitura

Capa, título, nota e progresso (o número e a barra) continuam como
estavam. Os selos que **destoam** continuam pílulas, porque são exceção e
precisam ser vistos: tipo, capítulo novo, pausada, releitura e a média
da comunidade.

O resto passa para a linha da hora, como texto de 12px sem caixa:
"Faltam 326 · #seinen · #clássico · agora". As tags continuam botões que
filtram a estante, com 24px de altura (o alvo mínimo do WCAG 2.2). Os
nomes de classe `badge behind` e `badge uptodate` foram mantidos, porque
o `vermelho-semantico.test.js` trava a cor de status por eles. O
`.card-sinais` só tira a pílula.

### UI 02 — capa tipográfica em todas as telas

A `Capa` já sabia desenhar a capa tipográfica, mas só quando recebia o
`tipo`. Agora recebem: a estante pública (Lista, Grade e Capas), a lista
pública, a estante e o perfil do amigo, a trilha, a afinidade, os
destaques, os favoritos, a obra da vez, o "lendo agora", a lista em
destaque, a maratona e a retrospectiva.

As capas muito pequenas (a de 34px da coluna de contexto, o leque de
pastas e a prévia da aparência) ficaram com a inicial: nesse tamanho um
título não se lê.

### UI 03 — 21px a menos no celular

Medido a 360×800 com o harness. O primeiro card da aba Todos estava em
y=387 e passou para y=366. A linha "16 obras" repetia o "Todos 16" da aba
logo abaixo. Ela sai da **vista**, não do DOM, então o leitor de tela
continua ouvindo a contagem. Com busca, filtro ou arquivo ela volta,
porque aí "3 de 16" é notícia.

O documento estimava ~120px de ganho. Essa estimativa era da foto antiga:
hoje a busca duplicada já não existe e a meta já ocupa uma linha só. O
que ainda ocupa espaço é a dica, e ela já pode ser desligada de vez pelo
✕. Juntar a meta e o filtro Tudo/Ler/Assistir numa linha não cabe a
360px: medido, as duas somam ~390px numa largura útil de ~340.

### UX 02 — a faixa "Para retomar"

Até quatro obras com status Lendo, fora do arquivo, numa fileira baixa
(98px no celular, com rolagem lateral, e quatro colunas a partir de
700px). Cada uma leva capa, nome, capítulo atual e um `+1`, que passa
pelo mesmo `mudarCap` do card (meta, teto do total, fim da obra). Tocar
no nome leva ao card na lista, sem abrir formulário.

- **Ordem:** primeiro a que saiu capítulo novo (`novidades`, mais
  capítulos primeiro). Depois, a última mexida.
- **Não se reordena sob o dedo:** enquanto o conjunto for o mesmo, a
  ordem fica parada (o mesmo cuidado do `ordem-estavel.js`).
- **Quando aparece:** na aba Lendo. Em Todos, só quando saiu capítulo
  novo. Com até quatro obras em andamento e nada novo, ela repetiria os
  cards da tela e não aparece.
- **Quando some:** com busca, filtro, arquivo, pasta aberta ou seleção.
- **Peso:** fica fora da entrada (`lazy`), como os avisos. O teto do
  bundle continua com 5,3 kB de folga.

### UI 04 — a vista "Capas" da estante pública

Só os pôsteres 2:3, três por linha no celular e quantos couberem de
140px para cima no PC. A nota fica num canto e o nome no
`figcaption`. No PC o nome aparece ao passar o mouse. Em tela de toque
(`hover: none`) ele fica sempre à vista numa tarja fina, porque esconder
o nome onde não há mouse seria esconder a estante.

### UX 04 — três gostos na entrada

No primeiro passo do onboarding, quem chega com a estante vazia vê
"Do que você gosta? Escolha até 3" acima da grade das populares, com
sete gêneros em chips. A escolha é gravada na mesma gaveta do *Para
você* (`descoberta:<id>`, em `lib/gostos.js`), então o que se marca na
entrada aparece marcado na aba, e vice-versa.

- **Três, e não mais:** passando de três, sai o mais antigo. O limite
  agora vale nos dois lugares (`QUANTOS_ESCOLHIDOS`), e a recomendação
  por gênero escolhido usa os três.
- **Não é obrigatório:** o passo continua sendo "trazer a primeira obra".
  Os gostos são um atalho para o *Para você*, e o contador "0/4" não muda.
- **Quem já tem estante não é perguntado:** o *Para você* dela já tem
  de onde tirar gênero (as notas).

### UX 04 — citação em cartão

No menu `⋯` de cada obra, "Citação em cartão" abre um modal com o
trecho, a referência ("Capítulo 374", preenchida com o progresso e
editável) e a prévia. "Compartilhar" gera um PNG de 1080×1350 (4:5, a
proporção do feed) e abre o menu do aparelho, ou baixa o arquivo onde
não há menu. É o mesmo caminho da retrospectiva, que saiu do modal para
`compartilharArquivo` em `lib/cartaoRetrospectiva.js`.

- **O trecho começa vazio.** O Estanty não guarda citações. Resenha e
  anotação entram só por botão ("Usar minha resenha", "Usar minha
  anotação"), e o modal avisa quando a resenha está marcada com spoiler
  ou quando a anotação é privada. Na primeira rodada esse era o
  impedimento: a anotação não podia sair do app sem uma decisão. A
  decisão agora é da pessoa, com o texto na frente.
- **O texto sempre cabe.** A letra desce de 76px a 38px até o trecho
  caber, e o bloco fica centrado na faixa. O campo aceita até 400
  caracteres. Nesse limite a menor letra ainda sobra (conferido na
  imagem gerada).
- **A prévia é o próprio cartão:** o mesmo `desenharCitacao` pinta o
  `<canvas>` do modal e o arquivo, então os dois não divergem.
- **Mesmo idioma da retrospectiva:** papel e tinta do tema claro, a cor
  do perfil na faixa, moldura de 6px com sombra dura, Anton e Archivo.
- **Peso:** o modal e o CSS dele entram por `lazy()` (2,9 kB gzip, os dois juntos). A
  entrada subiu 0,2 kB, do item de menu e das duas ações da loja. Sobram
  5,1 kB de teto.

## O que não foi feito, e por quê

- **Filtro por clima/ritmo (UX 03).** O StoryGraph faz isso porque a
  própria comunidade dele marca humor e ritmo em cada livro. O catálogo
  do Estanty vem do AniList, TMDB, MangaDex e Open Library, e nenhum
  deles tem esses campos. Inventar um mapa de "gênero → clima" seria
  rotular a obra de alguém com um palpite. O caminho honesto é coletar a
  marcação das pessoas (na resenha, por exemplo), e isso é decisão de
  produto, com tabela nova.

## Capturas

Tema escuro, com os dados do harness. As de "antes" são da `main` em
`463eb04`, fotografadas na mesma sessão:

| | antes | depois |
|---|---|---|
| estante, celular | `telas/validacao-ux-ui-antes-estante-360x800.jpg` | `telas/validacao-ux-ui-depois-estante-360x800.jpg` |
| estante, PC | `telas/validacao-ux-ui-antes-estante-1440x900.jpg` | `telas/validacao-ux-ui-depois-estante-1440x900.jpg` |
| aba Lendo com a faixa, celular | — | `telas/validacao-ux-ui-depois-retomar-360x800.jpg` |
| aba Lendo com a faixa, PC | — | `telas/validacao-ux-ui-depois-retomar-1440x900.jpg` |
| pública na vista Capas, celular | — | `telas/validacao-ux-ui-depois-capas-360x800.jpg` |
| pública na vista Capas, PC | — | `telas/validacao-ux-ui-depois-capas-1440x900.jpg` |
| três gostos na entrada, celular | — | `telas/validacao-ux-ui-depois-gostos-360x800.jpg` |
| citação em cartão, celular | — | `telas/validacao-ux-ui-depois-citacao-360x800.jpg` |
| citação em cartão, PC | — | `telas/validacao-ux-ui-depois-citacao-1440x900.jpg` |
| o cartão gerado (PNG 1080×1350) | — | `telas/validacao-ux-ui-depois-cartao-citacao-1080x1350.jpg` |

## Onde cada coisa está presa

| o quê | teste |
|---|---|
| regra da faixa (quem entra, ordem, quando some) | `app-react/src/lib/retomar.test.js` |
| faixa na tela (abas, recortes, `+1`, ordem parada) | `app-react/src/features/estante/__tests__/para-retomar.test.jsx` |
| vista Capas (só capas, nota por extenso, capa tipográfica) | `app-react/src/features/publica/__tests__/vista-capas.test.jsx` |
| a capa da vista Capas não alarga a página | entrada nova em `capa-nao-arrasta-a-pagina.test.js` |
| três gostos (gaveta comum, limite de três, quem é perguntado) | `app-react/src/features/onboarding/__tests__/populares-no-onboarding.test.jsx` e `app-react/src/lib/gostos.test.js` |
| desenho do cartão (quebra de linha, letra que desce, reticências) | `app-react/src/lib/cartaoCitacao.test.js` |
| modal da citação (trecho vazio, atalhos com aviso, compartilhar) | `app-react/src/features/estante/__tests__/citacao-modal.test.jsx` |
