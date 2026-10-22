# Telas — antes e depois

As capturas foram feitas no Chromium, com o app REAL rodando: sessão
semeada no `localStorage`, chamadas ao Supabase interceptadas com dados de
mentira, e a navegação feita pelos botões da própria interface (é assim
que a foto prova que o caminho existe naquela largura). O harness é o
`capturar.mjs` ao lado, e o cabeçalho dele explica como rodar.

**"Antes" é o commit `fab0b7a`**, a base do redesenho, construído e
fotografado com os mesmos dados. Não é uma reconstrução de memória.

Os arquivos são JPEG de 720px de largura porque este repositório guarda um
teto de peso para o bundle, e 16 PNG de tela cheia somam 3 MB. Os
originais em PNG não entram aqui.

## O que mudou, na foto

| | antes | depois |
|---|---|---|
| celular, tema claro | `antes-light-360x800.jpg` | `depois-light-360x800.jpg` |
| celular, tema escuro | `antes-dark-360x800.jpg` | `depois-dark-360x800.jpg` |
| tablet, tema claro | `antes-light-768x1024.jpg` | `depois-light-768x1024.jpg` |
| tablet, tema escuro | `antes-dark-768x1024.jpg` | `depois-dark-768x1024.jpg` |
| PC, tema claro | `antes-light-1440x900.jpg` | `depois-light-1440x900.jpg` |
| PC, tema escuro | `antes-dark-1440x900.jpg` | `depois-dark-1440x900.jpg` |

E quatro telas que só existem depois:

- `depois-light-perfil-360x800.jpg` e `depois-light-perfil-1440x900.jpg` —
  as três famílias de peso do Perfil;
- `depois-light-vazia-360x800.jpg` — a estante nunca usada, com o convite;
- `depois-light-grade-320x568.jpg` — a grade de duas colunas no telefone
  mais estreito.

## As telas que faltavam

Elas estavam declaradas como pendência na entrega: o harness cobria as
quatro sem mudança estrutural, mas ninguém tinha rodado. Rodaram, e cada
uma foi olhada:

- `depois-dark-entrada-360x800.jpg` — **esta legenda estava errada, e o
  E11 descobriu por quê.** Ela dizia "a tela de entrada com a apresentação
  abaixo do formulário"; a foto é da APRESENTAÇÃO, e o formulário não
  aparece nela. O harness semeava `estanty:ja-entrou` e a chave real
  sempre foi `estante:ja-entrou` (`lib/apresentacao.js`), então ela nunca
  casava e a `PortaDeEntrada` mandava todo mundo para a apresentação. O
  formulário de login nunca tinha sido fotografado. A chave está
  corrigida no `capturar.mjs` e no `capturar-extras.mjs`, e as três telas
  de entrada agora têm harness próprio — ver a seção abaixo.

  A outra metade da legenda também envelheceu: os cards ali eram inertes
  por `pointer-events: none` e `aria-hidden`, e os dois juntos deixavam o
  TECLADO passar. Hoje é `inert`, que faz as três coisas (ver o E10, e o
  `VitrineEntrada.jsx`, que tem a medição).
- `depois-dark-social-1440x900.jpg` — o Social no PC. Foi esta foto que
  mostrou o aviso vermelho sumindo dentro da aba vermelha.
- `depois-dark-chat-360x800.jpg` — a conversa no telefone, com o campo de
  escrever acima da barra de baixo (o item D9).
- `depois-dark-sessao-360x800.jpg` — o Modo Foco, com as duas saídas no
  rodapé em vez de escondidas.
- `depois-dark-paisagem-844x390.jpg` — o telefone deitado: o cabeçalho
  numa linha só, medido em 58px.
- `depois-dark-contexto-1920x1000.jpg` — a coluna "Continuar", que só
  existe a partir de 1600px e nunca tinha sido fotografada.
- `depois-dark-pasta-1920x1000.jpg` — a mesma largura, dentro de uma
  pasta: é o caso que quebrava antes do invólucro da estante.

## As três telas de entrada (`capturar-entrada.mjs`)

Apresentação, login e cadastro — por onde todo mundo passa antes de
existir dentro do app. Elas ficaram de fora dos dois harnesses anteriores
pelo erro de chave descrito acima, e ganharam um próprio no E11: sete
larguras (320, 390, 844×390 deitado, 768, 1000, 1440, 1920), dois temas, e
o caso que nenhum outro harness cobre — **o telefone deitado com o teclado
virtual aberto**.

O teclado não existe no navegador de mesa. O que ele faz num telefone é
encolher a janela, então é isso que o harness faz: 844×390 vira 844×190,
com o campo de email focado. É a situação em que um cartão centralizado
fica cortado, e o comentário do `.auth-wrap` afirma que o `clamp` do
espaço de cima NÃO centraliza de verdade justamente por isso. Continua
verdade, medido: o `clamp` encosta no piso de 32px, o topo do cartão fica
em +113px (alcançável rolando) e o botão de enviar continua ao alcance. Se
ele centralizasse, o topo iria para um valor negativo e nenhuma rolagem o
traria de volta.

Ele também MEDE, e não só fotografa — as três telas ficavam fora do
alcance da `varredura.mjs`, que varre o app de dentro (precisa de sessão).
As perguntas são as duas dela (transbordo e `fixed` preso) mais duas que o
E10 acrescentou: **algum nível de título foi pulado?** e **algum focável
mora dentro de `aria-hidden` sem `inert`?** A segunda é o defeito que o
E10 encontrou — 16 controles do teclado dentro de uma região marcada como
escondida, em todas as sete larguras.

```
cd app-react
VITE_SUPABASE_URL=https://estanty-demo.supabase.co \
  VITE_SUPABASE_ANON_KEY=demo npx vite build
npx vite preview --port 4173 --host 127.0.0.1 &
node ../docs/telas/capturar-entrada.mjs              # o conjunto curado
node ../docs/telas/capturar-entrada.mjs /tmp/fotos antes   # as 46
```

### Por que só oito fotos entraram, e não 46

Porque as outras 38 são iguais duas a duas. O E8–E10 mudou pouquíssimo
pixel de propósito: `inert`, nível de título e região `aria-live` não têm
aparência, e a abertura do E9 é movimento, que uma foto parada não mostra.
A apresentação antes e depois é a mesma imagem.

O que mudou de verdade na tela são os ESTADOS, e eles são transitórios —
nenhuma foto de tela parada os pega:

| | antes | depois |
|---|---|---|
| erro de credencial | `antes-light-estado-erro.jpg` | `depois-light-estado-erro.jpg` |
| conta criada | `antes-light-estado-sucesso.jpg` | `depois-light-estado-sucesso.jpg` |
| conta criada, tema escuro | — | `depois-dark-estado-sucesso.jpg` |

No erro, os dois campos passam a ter borda vermelha: o servidor diz que um
dos dois está errado e não diz qual, então marcar só um inventaria uma
certeza que a resposta não tem. Antes, os quatro campos ficavam idênticos e
só a frase embaixo do botão mudava.

No sucesso, a frase vira bloco com borda e corpo maior. Ela é o fim do
fluxo e a única vez em que a pessoa precisa sair do app para continuar —
ir à caixa de entrada —, e saía com os mesmos 13px de "Entrando…".

E três telas que nunca tinham sido fotografadas, pelo erro de chave:

- `depois-light-login-390x844.jpg` — o formulário de login, no telefone.
- `depois-light-cadastro-768x1024.jpg` — o cadastro na faixa do meio, com
  a promessa empilhada acima do cartão (o E3).
- `depois-light-login-teclado-844x190.jpg` — o deitado com o teclado
  aberto.

## A varredura (`varredura.mjs`)

As fotos acharam três defeitos que 4.400 testes não viam. Dois deles
tinham causa procurável, e este harness procura — em oito larguras, em
cada tela e camada que ele consegue abrir. As larguras incluem as
BORDAS de propósito (320, 1920 e o telefone deitado): foi só ao
acrescentá-las que a varredura passou a achar coisa, e os dois defeitos
que ela achou moravam exatamente lá.

1. **Algum `position: fixed` está preso?** `fixed` não é sempre relativo
   à janela: qualquer ancestral com `transform`, `filter`, `perspective`,
   `contain: paint` ou `will-change` vira o bloco de contenção dele. Foi
   o que aconteceu com a folha de busca, escrita dentro de um cabeçalho
   que tem `will-change: transform`.
2. **A página ficou mais larga que a janela?** Um item de grade sem piso
   explícito vale o min-content do conteúdo — e o min-content de uma capa
   é a largura **intrínseca** da imagem. Por isso as capas do harness são
   1200×1800 e não miniaturas: com miniaturas, a primeira varredura
   passou verde por cima do defeito.
3. **O cabeçalho preso cortou no lugar certo?** Onde o cabeçalho gruda
   com `top` negativo (parte sobe, parte fica), nada da marca pode sobrar
   no alto, e a faixa que fica tem de medir o que `--mast-faixa` promete.
   Entrou depois das duas primeiras; o porquê está no comentário de
   `CABECALHO_PRESO` no próprio harness.

```
cd app-react
VITE_SUPABASE_URL=https://estanty-demo.supabase.co \
  VITE_SUPABASE_ANON_KEY=demo npx vite build
npx vite preview --port 4173 --host 127.0.0.1 &
node ../docs/telas/varredura.mjs
```

Se o Playwright não estiver em `app-react/node_modules` (o fluxo do CI
o instala com `npm i --no-save playwright`), aponte o `PLAYWRIGHT_MODULE`
para o `index.mjs` dele — por exemplo, um Playwright global:
`PLAYWRIGHT_MODULE=$(npm root -g)/playwright/index.mjs node ../docs/telas/varredura.mjs`.

Ele imprime uma linha por caso no `stderr` (para dizer onde parou, se
parar) e o relatório no `stdout`. Casos marcados `(pulado)` são portas
que aquela largura não tem — a lupa do celular no PC, o `⋯ Mais` acima de
1200px —, e não defeitos. Em 22/10/2026, com tudo verde, sobravam
exatamente estes: `busca` em 5 larguras, `paleta` em 2 e `mais` em 2.
Um caso pulado em TODAS as larguras é sinal de outra coisa: o botão
mudou de nome e o harness parou de achá-lo.

### O dublê de rede, e a falha de 19/10/2026

A varredura não fala com o Supabase: o `abrirPagina` intercepta tudo que
vai para o `HOST` e responde com uma sessão, 39 obras e um perfil de
mentira. Esse dublê precisa acompanhar o jeito como o app PEDE os dados,
e em 19/10/2026 ele tinha ficado para trás.

A estante passou a chegar em páginas (`lerPaginas` no
`services/estanteService.js`: 500 por vez, ordenadas por `id`, e a
seguinte pedindo `id=gt.<último>`). O dublê devolvia as mesmas 39 obras
para a segunda página; o app viu um cursor que não avançava e abortou a
carga — que é a trava certa. Com a estante vazia, o onboarding "Primeiros
passos" abriu por cima de tudo, e quase todo caso da execução agendada
deu `locator.click: Timeout 4000ms exceeded`. Até um "CABEÇALHO PRESO" em
1920×1000 apareceu, efeito da página sem conteúdo. No mesmo dia, o caso
`em-alta` era pulado nas oito larguras: o botão tinha virado "For you".

O conserto (commit `50c5d98`, 22/10/2026) é de duas linhas no harness: o
dublê devolve `[]` quando a URL traz `id=gt.`, e o caso aceita
`/^(Em alta|For you)$/i`. Medido local: 120 casos, "nada a relatar".

A lição vale para a próxima: **quando a varredura inteira expira de uma
vez, olhe primeiro o que está por cima da tela**, não o layout. Um modal
aberto intercepta todo clique, e o Playwright diz isso no log do erro
("… subtree intercepts pointer events").

### Ela roda sozinha, num fluxo próprio

`.github/workflows/varredura.yml` — **uma vez por semana** (segunda de
manhã, UTC) e **sob demanda** pelo `workflow_dispatch`, que é quando ela
paga: depois de mexer em layout.

Ela não entra no `ci.yml`, e são três motivos: o Playwright são ~200 MB e
não é dependência do app (o `npm ci` de quem só quer rodar o Estanty não
pode pagar por uma ferramenta de documentação); ela precisa de navegador
e de servidor de pré-visualização de pé; e leva ~12 minutos, que em todo
PR é caro. O fluxo instala o navegador só dentro do job dele, com
`npm i --no-save` — o `package.json` não muda.

O job fica **vermelho** se a varredura relatar qualquer caso, e publica a
saída no resumo do job e como artefato: a lista de casos pulados diz o
que ela NÃO olhou, e essa informação só existia no terminal de quem
rodava à mão.

Duas variáveis de ambiente, com o valor de hoje como padrão:
`VARREDURA_URL` (o endereço da pré-visualização) e `PLAYWRIGHT_MODULE`
(o caminho do pacote, para quando ele não estiver ao lado do harness —
a resolução de ESM parte do arquivo que importa, não de onde se roda).

## Medido a 360×800, no par de fotos

| | antes | depois |
|---|---|---|
| altura do cabeçalho | 148px | 56px |
| campos de busca na tela | 2 | 1 (a lupa abre a camada) |
| primeira obra começa em | y ≈ 545 | y ≈ 370 |
| rótulo nos destinos de baixo | não | sim |

## Os três defeitos que só a foto pegou

Nenhum dos 4.400 testes viu, porque nenhum deles mede pixel:

1. **O botão de recolher o rail nascia atrás da faixa escura.** O
   cabeçalho do PC cresceu 36px ao ganhar a linha de contexto, e o vão
   de cima do rail era `200px` escrito à mão com "187px medidos" no
   comentário ao lado. O teste exigia `> 150` e continuou verde o tempo
   todo. Hoje o vão é `calc(var(--mast-altura) + 14px)`, e o teste guarda
   o mecanismo. (Depois disso o dono mandou tirar as duas peças desta
   frase: a linha de contexto do cabeçalho e o próprio botão de recolher.
   O defeito é histórico; a lição sobre medida escrita à mão, não.)
2. **Dois campos de busca no celular.** A busca virou destino (a lupa do
   cabeçalho abre uma camada) e o campo antigo da barra ficou para trás,
   gastando 60px antes da primeira obra.
3. **As alças do Perfil apareciam decapitadas.** Um `overflow: hidden`
   posto para a régua vermelha respeitar o canto arredondado cortava o
   selo rotacionado que cada cartão pendura para fora da borda de cima.
   O raio no pseudo-elemento resolve sem cortar nada.

E um quarto, de produto: numa estante VAZIA, a barra da meta semanal
dizia "0 / 30 — faltam 30 capítulos" e a dica rotativa falava de pastas,
as duas em cima do convite para adicionar a primeira obra.

## Os percursos da descoberta

`percursos-descoberta.mjs` é o vizinho de trabalho diferente destes
arquivos: em vez de fotografar, ele PERCORRE. Encontrar, conhecer e
adicionar uma obra atravessa quatro telas, três fontes de dados e a fila
do offline, e teste de unidade não vê esse caminho inteiro — ele vê cada
peça isolada, com as outras dubladas.

Do `app-react`:

```
VITE_SUPABASE_URL=https://estanty-demo.supabase.co \
  VITE_SUPABASE_ANON_KEY=demo npx vite build
npx vite preview --port 4173 --host 127.0.0.1 &
node ../docs/telas/percursos-descoberta.mjs
```

Ele sai 0 com tudo verde e 1 na primeira falha, e escreve as fotos da
execução em `/tmp` — elas são prova de uma rodada, não arquivo do
projeto. Os dez percursos: a ficha e a adição em "Em alta"; reconhecer
nas populares uma obra que já é sua e abrir o registro certo; levar o
termo da busca da estante ao catálogo, filtrar e adicionar; trocar termo
e tipo rápido e receber a resposta do último; não achar nada e cair no
cadastro com o termo preservado; o "Para você" com justificativa,
dispensar e desfazer; uma seção falhando sem levar as outras; adicionar
offline e sincronizar sem duplicar; sair e trocar de conta; e teclado,
foco, fechamento e rolagem nas três larguras e nos dois temas.

Mais seis conferências de integração que o enunciado da descoberta pede
por nome: consulta repetida ao trocar de aba, detalhe carregado à toa,
teto de paginação da busca, unidade certa por tipo, a mediana da
comunidade não virando total oficial da obra, e o resto do app (cadastro,
progresso, navegação) de pé.

**O que ele pegou**, e nenhum dos 4.800 testes de unidade pegava: com a
ficha aberta pelo teclado, o foco continuava no botão que a abriu —
atrás de um `aria-modal="true"`. Só o primeiro Tab entrava no diálogo.
Corrigido no `useFocoPreso`, que agora leva o foco para a caixa ao abrir
(a caixa, e não o primeiro botão: a ficha abre com Enter, e pousar numa
ação faria o segundo Enter executá-la).

---

## A personalização da estante — `aparencia-*.jpg`

Harness próprio: `capturar-aparencia.mjs`, ao lado. Ele existe separado
do `capturar.mjs` porque a pergunta é outra. Aquele fotografa o app de
UMA conta em várias larguras; este fotografa a MESMA pessoa vista de
vários lugares, e a pergunta que as fotos respondem é uma só:

> A cor que Ana escolheu vale no app inteiro dela e no de quem a visita —
> e sai quando se sai do perfil dela?

As 24 fotos são `aparencia-<tema>-<onde>-<tamanho>.jpg`, nos dois temas e
em 360×800 e 1440×900.

| onde | o que a foto mostra |
|---|---|
| `dono` | o Perfil de quem escolheu, que é onde ele confere como os outros o veem |
| `amigo` | o mesmo perfil aberto por OUTRA conta, pela navegação da interface |
| `voltou` | a mesma conta DEPOIS do "← Voltar" — a única foto que mostra a cor saindo |
| `estante` | a estante do dia a dia, onde `--acento` e `--red` aparecem lado a lado |
| `publica` | a estante aberta por link, sem conta nenhuma |
| `config` | Configurações › Aparência, onde a escolha é feita |
| `lendo` | o módulo "Lendo agora" (Etapa 5), que fica longe do topo e precisa de rolagem |
| `davez` | a "Obra da vez" (Etapa 6), com a nota grande e a citação da resenha |
| `vitrines` | a "Maior maratona" e a "Lista em destaque", no fim do acervo |
| `ordem` | "Arrumar o perfil" (Etapa 8), aberto — subir, descer e mostrar |
| `mini` | o mini-perfil (Etapa 9), aberto do cartão de sugestões |
| `depoimentos` | os depoimentos (Etapa 10) no perfil de Ana, vistos por quem é amigo: um aprovado e o do próprio visitante pendente |
| `moderar` | o mesmo bloco no perfil do dono, na aba Pendentes — Aprovar, Recusar e Denunciar |
| `retrospectiva` | a retrospectiva do ano (Etapa 11), na abertura: a faixa, o avatar e o ano, todos no acento da pessoa |
| `retrospectiva-numeros` | a segunda tela dela — o desenho que se repete: número grande no acento, legenda e os dois botões |
| `social` | a Trilha — a única seção fotografada que **não** carrega o `perfil.css` |

Ana escolheu **ameixa** de propósito: é a cor mais distante do vermelho
do app, então qualquer lugar que mude de cor sem dever denuncia na foto.
E a moldura dela é o **anel duplo**, também escolhido a dedo: é a que
mais depende de acertar o VÃO entre os dois anéis, que usa `--surface`.
Sobre um cartão colorido, um vão transparente deixaria a cor do cartão
vazar entre os anéis e o par leria como um anel grosso sujo.

**A 320px não sai foto para olhar: sai MEDIDA.** Ela entrou na lista de
larguras porque é onde um pixel a mais de conteúdo vira barra de rolagem
horizontal — e porque uma foto nunca mostraria esse defeito por conta
própria: ela é tirada com a página no começo da rolagem, então o vão que
se sente arrastando de lado fica fora do quadro. Antes de cada captura o
harness pergunta `scrollWidth - clientWidth` e, quando sobra alguma
coisa, nomeia os elementos que passam da borda.

**E foi a medição a 320px que pegou o defeito da Etapa 4.** O harness
fotografa a 360 e a 1440, e a 360 o status cabia; a 320 ele empurrava
**55px de rolagem horizontal** — a coluna de texto do Hero é item de
flex e nasce com `min-width: auto`, e a `.nome-com-selo.empilhado` é
`inline-flex`, que se dimensiona pelo conteúdo. Com uma frase lá dentro,
as duas juntas recusavam encolher. Confirmado tirando o status da
semente: sem ele, zero de rolagem. A correção é um par — `min-width: 0`
na coluna e `display: flex` no empilhado —, e uma sem a outra não
resolve.

**E o `mini` pegou dois defeitos de layout, um atrás do outro.** A margem
negativa que levantava o avatar sobre a faixa levantava a LINHA inteira, e
o nome terminava dentro da faixa colorida, ilegível sobre ela; trocar o
tamanho do avatar de 32 para 52px deixou a inicial fora da caixa, porque
o `perfil-avatar-sm` centra a letra com medidas do tamanho dele. Nenhum
teste de unidade repara em nenhuma das duas — as duas são "a tela está
torta", e isso só se vê olhando.

Ele entra pelo **cartão de sugestões**, e não pelo feed que a
especificação pedia: o Feed está desligado por segurança desde antes
desta fase (ver `uiSlice.js`), então o FeedCard não é desenhado em lugar
nenhum. Fotografar uma porta fechada não prova nada.

**E foi a captura do `ordem` que pegou o chip sem estado.** Os catorze
alternadores "Mostrar" tinham `aria-pressed` e mais nada — certo para
quem ouve a tela, idêntico para quem a vê. Ligado e desligado desenhavam
igual, e nenhum teste de unidade repara nisso, porque o `aria-pressed`
estava lá e era o que eles perguntavam. A classe `on` entrou junto, e o
teste passou a cobrar as duas.

**E foi o alvo `social` que pegou o defeito das molduras.** Ele foi o
décimo a entrar, e entrou por um motivo que não é fotográfico: a regra
`.moldura-arte` — a que faz a arte ficar **em volta** do avatar em vez de
dentro dele — morava no `features/perfil/perfil.css`, que o Vite entrega
como pedaço adiado e que só **duas** portas pedem (`Perfil.jsx` e
`PerfilAmigo.jsx`). Mas a moldura é desenhada em todo avatar do app: o
feed, as sugestões e a lista de conversas pedem a mesma arte. Nessas
telas o `<svg>` ficava `static`, entrando no fluxo por cima da foto — e
os nove alvos anteriores eram todos do perfil, então nenhum deles
carregava a folha errada para descobrir.

A conferência dele usa um avatar **postiço** de propósito: monta um
`<span>` com as mesmas classes que o `Avatar.jsx` produz e exige que a
arte saia `absolute`. Um avatar de verdade dependeria de a semente
resolver o perfil do amigo, e conferência que depende de dado de semente
cala quando a semente muda — que é exatamente como esta regra escapou por
duas entregas.

**E foi a foto do `amigo` que pegou o primeiro defeito da Etapa 2.** O
anel de acento da Fase 1 (`.tem-acento .perfil-avatar`) tem
especificidade 0,2,0 contra os 0,1,0 de `.moldura-*`, e desde que o
`#app-view` inteiro carrega `tem-acento` ele casa com TODO avatar da
tela. Resultado: moldura escolhida, anel simples desenhado. As três
regras de anel da Fase 1 agora cedem com `:not([class*="moldura-"])` —
elas viraram o padrão de quem escolheu cor e não escolheu moldura.

**O par que prova a regra são `amigo` e `voltou`**, e só ele. Na semente,
Ana escolheu ameixa e quem visita não escolheu nada — então o `amigo` sai
com o cabeçalho, o rail e a barra de baixo em ROXO, que é a cor dela
dentro do app dele, e o `voltou`, tirado logo depois do "← Voltar", sai
com os mesmos elementos no vermelho de sempre. Uma cor que "colasse"
apareceria aí. O alvo `voltou` não confia só no olho: ele lê o `--acento`
resolvido no `#app-view` e falha se o valor não for um dos dois vermelhos
do tema.

**E o `estante` é onde se vê a fronteira.** A barra de progresso, a
sequência e o "+ Nova obra" seguem a cor escolhida; o chip "Lendo", a
faixa do card e o "Faltam 326" continuam vermelhos, porque são STATUS e o
par deles é o verde do "Finalizado". Se alguém apagar essa fronteira, a
fileira de chips fica toda da mesma cor e a foto mostra.

**O que as fotos pegaram, e nenhum dos testes pegava:**

- `.tem-acento .perfil-avatar-circle` era largo demais: o cartão "Quem
  você acompanha" desenha um avatar por AMIGO, e todos ficavam com a cor
  do dono da página. É a mesma regra de "cada card é de uma pessoa" que
  vale no feed, e ela estava furada dentro do perfil. Corrigido, e agora
  preso por teste (`perfil-sem-personalizacao.test.jsx`).
- a vitrine de destaques, sem teto de largura, virava quatro pôsteres de
  250px na estante pública a 1440 — lá o cartão atravessa a página
  inteira, e no Perfil ele mora numa coluna estreita.
- o selo do título cortava sem precisar: `max-width: 12ch` são ~60px,
  porque `ch` é relativo aos 10px do próprio selo. "Maratonista" saía
  "MARAT…" com meia linha sobrando ao lado.

**E um quarto, que só uma foto de uso real mostrou.** Com o selo ao LADO
do nome, um nome de duas palavras num telefone estreito fazia os dois
perderem: o nome quebrava em duas linhas e o selo cortava mesmo assim
("APAIXON…"). Estas capturas não pegavam porque o harness usava um nome
de uma palavra e um título curto.

Hoje o harness usa "Ana Carolina" e "Rato de biblioteca" — o nome mais
longo e o título mais longo que a paleta de conquistas tem — e o selo
desce para a PRÓPRIA LINHA no cabeçalho do perfil (`.empilhado`), onde
cabe inteiro. Na aba Social ele continua ao lado do nome, que é onde ele
é um detalhe num nome curto. E ganhou o desenho da `.perfil-handle` — a
etiqueta pendurada no mesmo cartão — em vez da pílula fina, que no meio
de uma tela onde tudo tem contorno lia como resto de outra tela.

E dois defeitos do próprio harness, que valem ficar escritos porque são
a forma de um harness mentir em verde: o dublê devolvia dois perfis em
toda consulta, e o `.maybeSingle()` da leitura de aparência recusa
resposta com duas linhas — a vitrine sumia e parecia defeito do app; e o
toast do app cobria o "Ver perfil", então o clique morria em silêncio e
a foto do amigo saía do perfil do próprio visitante. A conferência agora
exige o "← Voltar", que só existe no perfil de outra pessoa.

O `para-jpeg.mjs` converte os PNG para o JPEG de 720px que este
diretório guarda — usando o Chromium que já tirou a foto, para o
repositório não ganhar uma biblioteca de imagem.


### E o painel de escolha, que entrou depois

O alvo `config` veio de uma segunda foto de uso real, e mostrou dois
defeitos do mesmo tipo dos outros — coisas que só aparecem quando a tela
tem dado de gente dentro:

- **a prévia não tinha a forma do que ela prevê.** As capas iam para a
  direita com `margin-left: auto`, e quem tivesse escolhido dois
  destaques via metade da largura vazia no meio da caixa. Duas coisas
  soltas num retângulo, e não um perfil em miniatura. Agora ela repete a
  arrumação do perfil de verdade: quem em cima, vitrine embaixo, tudo à
  esquerda. E as capas subiram de 26 para 38px, porque em 26 não dava
  para reconhecer a obra — que é a única coisa que alguém quer conferir
  ali.
- **a prévia era tracejada.** No painel de Configurações o tracejado
  SEPARA grupos (o `.divider` entre Tema e Anotações), então uma caixa
  tracejada competia com os separadores; e fora dela, cartão neste app é
  borda sólida com sombra dura. Ela lia como rascunho no meio de uma
  tela acabada.

E um terceiro, menor: as doze cores mais o "Sem cor" são treze, e em
fileira livre o décimo terceiro sobrava sozinho encostado à esquerda,
lendo como botão esquecido. Viraram uma grade de três com o "Sem cor"
atravessando — o mesmo idioma que o `.chips.grade-2` já tinha
estabelecido para a escolha de visibilidade, comentário e tudo.
