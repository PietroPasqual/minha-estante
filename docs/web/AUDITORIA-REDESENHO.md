# Auditoria do redesenho responsivo — Estanty

> Entregue **antes** de qualquer edição de arquivo de produção, como pede o Bloco 0.8
> do documento de trabalho. Escrita na branch `claude/redesign-estanty-responsivo-ays76s`,
> em cima do commit `fab0b7a`.

## 0. Como esta auditoria foi feita — e o que ela não é

Não há navegador com sessão nem banco populado neste ambiente: o app pede
`VITE_SUPABASE_URL` e cai no `AvisoConfig` sem ele, e as telas que interessam
(estante cheia, perfil com dados, chat com conversa) só existem depois de login.
Então **o inventário abaixo é derivado do CSS e do JSX, não de capturas novas**.

Isso é menos ruim do que parece neste repositório em particular: o `index.css`
tem 5.485 linhas e quase toda decisão de layout vem acompanhada da medição que a
motivou, feita no Chromium, com largura e tema anotados (o piso de 460px do card
em lista, os 186px de altura do masthead, os 122px que sobem e saem, os 310px de
papel vazio a 1600px na apresentação, a tira morta ao lado do rail em cinco
larguras). O que segue cruza essas medições com a cascata real do arquivo.

**Suposição registrada:** não há ninguém para aprovar esta auditoria no meio do
caminho, então ela vale como decisão tomada e a implementação segue a direção do
documento de trabalho. Onde o documento descreve o código de um jeito que o
código não é, isto está anotado na seção 7 — e a divergência é resolvida a favor
do código.

Baseline medido agora, para comparação no D14:

```
npm test        340 arquivos, 4321 testes verdes, 2 pulados
npm run build   ok em 682ms
npm run orcamento   294,1 kB gzip -9 · teto 302,7 kB · sobram 8,6 kB
```

> Atenção: o documento de trabalho diz "medição atual 282.136" contra um teto de
> 310.000 bytes. O `orcamento.json` do repositório concorda com o teto (310.000
> bytes = 302,7 kB) mas o número medido hoje é **301.158 bytes**, não 282.136.
> A folga real é de **8,6 kB**, não de 27 kB. Todo o redesenho tem que caber
> nisso — ou o teto sobe com justificativa no commit, como o próprio
> `orcamento.json` prevê.

---

## 1. Inventário por viewport

Legenda das composições que o CSS produz hoje:

| Faixa | Navegação | Coluna | Cabeçalho |
|---|---|---|---|
| ≤379 | BottomNav (4 ícones) + FAB | 680px (nunca alcançado) | sticky, recolhe ao rolar |
| 380–559 | BottomNav + FAB | idem | idem |
| 560–699 | **só o masthead** (`.logout-btn.desktop-only`) | 680 | sticky pela faixa de baixo |
| 700–899 | só o masthead | 760 | idem |
| 900–1199 | só o masthead | 820 | idem |
| 1200–1599 | RailNav (fixo) + masthead sem destinos | 1080 | idem |
| ≥1600 | RailNav | 1720, encostado no rail | idem |

### 320×568 (iPhone SE 1ª geração, retrato)
- Cai em `≤379`: `--pad-lat: 10px`, capa 50×72, `--alt-controle: 38px`, `.cap-label` some abaixo de 380.
- `.masthead h1` em `clamp(1.6rem, 8.5vw, 2.1rem)` → 27px. Cabe.
- **Problema:** `.tabs` são seis abas roláveis com contagem; a três abas visíveis por vez, o filtro ativo depende do `scrollIntoView` do `Tabs.jsx` para aparecer. Funciona, mas é o único sinal de estado.
- **Problema:** a `.subbar` empilha contagem + fila + botão de visualização + `⋯ Mais` + dois `<select>`. Em 320px isso são 3–4 linhas de controle antes da primeira obra.

### 360×800 / 412×915 (Android comum)
- Faixa `≤559`. Cards com capa 62×88, `.cards` em coluna única, `padding-bottom: 76px` para o FAB.
- BottomNav com quatro ícones **sem rótulo visível** (`.sr-only`), indicador ativo é um `::before` de 26×3px que não desliza — troca de posição em um quadro.
- Masthead ocupa ~120px em repouso: `eyebrow` + `h1` gigante + `.bar` + `.user-row` com selo rotacionado. Recolhe por `translateY(-100%)`.
- **Problema real e medido pelo próprio CSS:** o masthead do celular é *marca*, não *contexto*. Ele não diz onde a pessoa está nem quantas obras existem — isso está na `.subbar`, 200px abaixo.

### 768×1024 (tablet retrato)
- Faixa `560–899`, coluna de 760px. **Sem BottomNav e sem rail**: a navegação inteira do app são três `.logout-btn.desktop-only` numa linha do masthead, com 13px de fonte.
- `@media (hover: hover) and (min-width: 560px)` esconde `.card-tools` até o hover. Num tablet, `hover: hover` é falso, então as ferramentas ficam visíveis — correto por acidente feliz, mas frágil: qualquer tablet que reporte `hover: hover` (Surface, iPad com trackpad) perde as ferramentas do card sem outro caminho além do `MenuAcoes`.
- **Problema:** é a faixa órfã do app. Tem espaço de sobra (760px) e usa a composição de celular esticada, sem grade de capas nem navegação persistente.

### 1024×768 (tablet paisagem / notebook antigo)
- Faixa `900–1199`, coluna 820px. Ainda sem rail (o piso é 1200).
- 204px de papel vazio de cada lado. `.cards` continua em coluna única — a segunda coluna só chega a 1200px.
- **Problema:** é a pior largura do app hoje. Espaço para duas colunas, composição de uma.

### 1366×768 (notebook mais comum do mundo)
- Faixa `1200–1599`. Rail aparece, `.cards` vira duas colunas, container 1080px.
- Altura de 768px com masthead de 186px: sobram 582px de conteúdo, e a faixa presa come mais 64px ao rolar.
- **Problema:** o rail reserva 200px e o container 1080; 1366 − 200 − 1080 = 86px, repartidos em 43px de cada lado. Aceitável, mas o `min-width: 1600px` que encosta o conteúdo no rail não vale aqui, então a tira vazia de 43px existe.

### 1440×900
- Igual à anterior, com 80px de tira morta à esquerda do conteúdo (medido e anotado no próprio CSS: "1440px faixa 80", abaixo do piso de 1600).

### 1920×1080
- Faixa `≥1600`: container vai a 1720px, `margin-left: 0`, folga zerada dos dois lados (a conta é a tela do dono: 1920 − 200 = 1720).
- **Problema declarado no próprio comentário:** na vista de lista o card passa a ocupar 1720/2 = ~850px, e "card largo demais" já foi reprovado na apresentação pelo mesmo motivo. O CSS registra o custo e o aceita.

### 2560 (não pedido, mas o CSS fala dele)
- 640px de folga à direita. Sem coluna de contexto, é papel vazio com nome.

### Paisagem baixa (`max-height: 480px`)
- Bloco único de seis regras: masthead menor, `.tabs` estático, modais a 96vh, FAB menor. Não cobre o painel da sessão nem o chat.

### Temas
- Os dois blocos escuros (`prefers-color-scheme` e `[data-theme="dark"]`) são cópias literais um do outro, com 50 linhas duplicadas. O `contraste-acento.test.js` já obriga os dois a combinarem nos acentos, mas não nos outros ~20 tokens: `--skel-a`, `--tip-bg`, `--msg-mine-bg` e companhia podem divergir sem nada acusar.

---

## 2. Problemas por prioridade

### Celular (≤559)

| # | Problema | Onde |
|---|---|---|
| C1 | Masthead é marca, não contexto: não diz seção nem contagem, e ocupa ~120px | `index.css` `.masthead`, `Masthead.jsx` |
| C2 | BottomNav sem rótulo visível e com indicador que salta | `BottomNav.jsx`, `.bnav-item.ativo::before` |
| C3 | `.subbar` com 6 controles empilhados antes da primeira obra | `Toolbar.jsx` |
| C4 | Estado do filtro invisível: escolher tipo/ordem não deixa marca removível | `Toolbar.jsx` |
| C5 | Busca é um `<input>` no meio da barra, não um destino | `Toolbar.jsx` |
| C6 | Grade sempre em coluna única até 559; capa nunca é protagonista | `.cards` |
| C7 | Seleção múltipla nasce de pressionar-e-segurar, anunciada só dentro do `⋯ Mais` | `Toolbar.jsx`, `Card.jsx` |
| C8 | Não há tratamento único de vazio/erro/offline: cada seção inventa o seu | vários |

### Faixa do meio (560–1199)

| # | Problema | Onde |
|---|---|---|
| M1 | **Nenhuma navegação persistente**: BottomNav some em 560, rail só entra em 1200 | `.bottom-nav`, `.rail` |
| M2 | Navegação vira três botões de 13px numa linha de cabeçalho | `Masthead.jsx` |
| M3 | 900–1199 tem largura para duas colunas e desenha uma | `.cards` |
| M4 | 560–899 é composição de celular esticada, sem grade de capas | `.cards`, `.grade` |
| M5 | `hover: hover` esconde `.card-tools` a partir de 560 — num tablet com trackpad, ação por hover | `@media (hover:hover) and (min-width:560px)` |
| M6 | Paisagem baixa não cobre painel de sessão nem chat | `max-height: 480px` |

### PC (≥1200)

| # | Problema | Onde |
|---|---|---|
| P1 | Perfil é pilha de cartões de peso idêntico (`.perfil-card` para tudo) | `perfil.css`, `Perfil.jsx` |
| P2 | Barra de trabalho da estante é uma fileira de controles heterogêneos (input, botão-glifo, menu, dois selects) sem linha de base comum | `.subbar` |
| P3 | Vista de lista a 1720px dá card de ~850px — largo demais, custo já registrado | `@media (min-width:1600px)` |
| P4 | Chat volta e vai como no celular: `Conversas` e `Conversa` não coexistem | `Chat.jsx` |
| P5 | Coluna de contexto à direita não existe: acima de 1600 sobra papel | — |
| P6 | Masthead ainda carrega marca gigante (186px) onde deveria carregar contexto | `.masthead` |
| P7 | Modo de visualização é um botão que CICLA (`ciclarView`), não uma escolha: não dá para ir direto de lista a compacto | `Toolbar.jsx` |

### Transversal

| # | Problema |
|---|---|
| T1 | 13 breakpoints de largura, três deles (`640`, `720`, `1000`) atendendo a um componente só |
| T2 | Dois blocos de tema escuro duplicados linha a linha |
| T3 | Sem escala tipográfica: 40+ `font-size` literais entre 9px e 3.9rem |
| T4 | Sem token de elevação nem de degradê sobre imagem: cada uso escreve o seu `rgba()` |
| T5 | Sem token de duração: 0.1s, 0.12s, 0.14s, 0.15s, 0.18s, 0.2s, 0.28s espalhados |

---

## 3. O que já está bom e será preservado

Isto **não** é lista de cortesia — é o que a implementação está proibida de
desmanchar.

- **`src/styles/index.css` (tokens de cor).** As duas paletas de `--marco-1..8`
  foram calculadas por contraste e distância percebida, não escolhidas a olho.
  `--sobre-acento` resolve texto sobre cor cheia nos dois temas com um token só.
  `--sobre-gold` existe porque o dourado é claro nos dois temas. Nada disso muda.
- **`src/components/RailNav.jsx` + o bloco de 1200px.** O rail recolhido mantém o
  rótulo fora da tela em vez de `display:none` (leitor de tela), separa o badge
  numérico da bolinha em eixos diferentes por falta de espaço horizontal medido,
  e a faixa `::before` do item ativo não entra na conta da caixa. Evoluir, nunca
  refazer.
- **`--rail-reserva` vs `--rail-largura`.** A reserva é constante e a tira é que
  encolhe; é o que mantém a página parada ao recolher. `rail-parado.test.js`
  guarda isso e continua guardando.
- **`src/hooks/useTelaLarga.js`.** `useSyncExternalStore` sem fresta entre o
  primeiro desenho e a assinatura. Continua sendo a única porta para decidir
  *montagem* por largura.
- **`src/pages/HomePage.jsx` — o code splitting.** Social, Em alta, Perfil,
  EstanteAmigo e PerfilAmigo adiados; a Estante não, porque é a entrada. O CSS de
  feature viaja no chunk da feature. Mover regra de feature para o global é
  regressão medida.
- **`src/components/Tabs.jsx` — o esmaecido da ponta.** `ResizeObserver` +
  `document.fonts.ready`, porque a fonte troca depois da primeira medição.
- **`.masthead-inner` compartilhando a escada do `.container`.** O título nasce na
  mesma vertical da primeira coluna de cards. `coluna-unica.test.js` guarda.
- **`content-visibility: auto` + `contain-intrinsic-size` nos três modos** da
  estante, com as alturas medidas (200/208/32px). `estante-grande.test.js` guarda.
- **A gramática visual:** borda de 2–2,5px de tinta, sombra sólida deslocada,
  afundar 2px no `:active`, inversão tinta/papel para "ativo", selos com rotação
  leve. É o que faz o app parecer um app só.
- **`.modal-alca`** e o sheet do celular, com `touch-action` já resolvido.
- **`ConfiguracoesTab`** já separa manutenção de vitrine — metade do D8 já existe.

---

## 4. Mapa de breakpoints: atual → proposto

### Atual (13 de largura + 5 de capacidade)

| Consulta | Usos | O que significa hoje |
|---|---|---|
| `max-width: 379` | 3 | telefone pequeno |
| `max-width: 380` | 1 | **só** `.cap-label` — off-by-one com o de cima |
| `max-width: 559` | 14 | celular |
| `min-width: 560` | 5 | "não é celular" |
| `min-width: 640` | 1 | **só** a grade do `perfil.css` |
| `min-width: 700` | 3 | coluna 760 + destaques da apresentação |
| `min-width: 720` | 1 | **só** `.apresenta-exemplo` em 2 colunas |
| `min-width: 900` | 8 | coluna 820 + 3 colunas de destaque |
| `min-width: 1000` | 2 | **só** a apresentação em duas regiões (e o piso do `useTelaLarga`) |
| `min-width: 1200` | 12 | rail, 2 colunas de card, alvo de mouse |
| `min-width: 1400` | 1 | **só** a apresentação esticada |
| `min-width: 1600` | 2 | container 1720 encostado no rail |
| `hover:hover` / `hover:none` / `pointer:coarse` | 20 | capacidade de entrada |
| `max-height:480 landscape` | 1 | celular deitado |
| `prefers-*` | 3 | tema e movimento |

### Proposto: quatro degraus de largura, nomeados

| Nome | Consulta | Significado declarado |
|---|---|---|
| **compacto** | `max-width: 559px` | uma mão, BottomNav, coluna única, tudo em camada |
| **médio** | `min-width: 560px` | duas mãos ou tablet: navegação superior persistente, capas em grade, nada dependendo de hover |
| **amplo** | `min-width: 900px` | notebook: barra de trabalho numa linha, duas colunas de conteúdo |
| **ferramenta** | `min-width: 1200px` | rail fixo, densidade de PC, coluna de contexto quando couber |
| **largo** | `min-width: 1600px` | o extra vira coluna ou margem editorial — nunca texto esticado |

Os cinco absorvem os treze assim:

- `380` → apagado, vira `379` (é o mesmo telefone; o off-by-one nunca teve motivo).
- `640` (perfil) → `560`. A grade do perfil passa a nascer no mesmo degrau que a
  grade de capas da estante — é a mesma pergunta ("cabe mais de uma coluna?").
- `700` → `560`. A escada de largura do container deixa de ter degrau próprio:
  `--max-conteudo` passa a ser fluido com `clamp()`, e o degrau some junto.
- `720` (apresentação em 2 colunas) → `560`.
- `1000` → `900` para o CSS. O piso do `useTelaLarga` **continua 1000** por padrão:
  ele decide montagem de ⌘K, não composição, e mudá-lo é outra conversa.
- `1400` (apresentação) → mantido como caso nomeado dentro de **largo**, porque
  ele existe por um motivo real e medido: escala de 125% do Windows faz um
  monitor de 1920 reportar 1536px. Fica documentado como exceção, não some.

Ou seja: **cinco degraus declarados + uma exceção justificada**, contra treze
degraus dos quais quatro serviam a um componente cada.

Regra que passa a valer: nenhum breakpoint novo entra sem que o que ele substitui
saia no mesmo commit.

---

## 5. Riscos de regressão, por teste

| Teste | Risco | Como fica |
|---|---|---|
| `contraste-acento.test.js` | tokens novos entrando no `:root` | verde sem mudança; os tokens novos são de layout e superfície, e os de cor passam pelo mesmo cálculo |
| `declaracao-morta.test.js` | **alto.** Consolidar breakpoints move regras de lugar, e ele pega `@media` morta contra base escrita depois, e `@media` coberta por `@media` de faixa maior | é o teste mais valioso da suíte para este trabalho. Nenhuma linha dele afrouxa |
| `css-valido.test.js` | recortes de folha deixam `}` órfã | roda a cada commit |
| `coluna-unica.test.js` | **alto.** Ele exige literalmente `\.container,\s*\.masthead-inner\s*\{...max-width: 760px\|820px\|1080px\|1320px` | a escada de quatro degraus vira `clamp()`. **O teste muda**, no commit do D1/D4, e passa a guardar o *mecanismo* (os dois lendo a mesma variável) em vez dos quatro números — que é o que ele já diz querer guardar no próprio comentário |
| `rail-no-pc.test.js` | 40+ asserções sobre o bloco de 1200px | o rail evolui dentro do mesmo bloco; nada renomeia `.rail-*` |
| `rail-parado.test.js` | `--rail-reserva` só no `:root` | preservado; o D1 não toca nele |
| `masthead-preso.test.js` | exige `.masthead.recolhido` no celular e `position: static` da `.tabs` no PC | o D3 mexe no masthead do celular. A regra `.recolhido` fica |
| `alvo-de-toque.test.js` | `.stats-btn` 44×44 dentro de `pointer: coarse` | o D3/D6 tiram controles da `.subbar`, mas o `.stats-btn` continua existindo |
| `estante-grande.test.js` | alturas 200/208/32px e o texto do comentário (`390×844`, `500 obras`, `mediana`, `.range()`) | **cuidado especial**: o teste lê o comentário. Se as alturas dos cards mudarem no D6/D7, remedir e atualizar teste + comentário no mesmo commit |
| `compacto-no-pc.test.js` | `.lc-head`/`.lc-row` com a mesma `grid-template-columns` numa regra só | o D7 mexe nas colunas do compacto: mantém a regra compartilhada |
| `chips-em-grade.test.js` | `.chips.grade-2` | intocado |
| `perfil-painel.test.js` | `.perfil-page` vira grade só dentro de `min-width`; hero e config atravessam | o D8 reorganiza o Perfil. **Este teste muda**, e a versão nova guarda as *três famílias* de peso em vez de duas colunas |
| `perfil.test.jsx` | ordem e presença dos cartões | idem |
| `painel-da-sessao.test.js` | `--z-painel-sessao 44` abaixo do `--z-bottomnav 45` | intocado pelo D10 |
| `apresentacao-no-pc.test.js` | teto de 1536 | o `1400` sobrevive por isso |
| `masthead-nav-pc.test.jsx` | entre 560 e 1200 os botões do cabeçalho são o único caminho | **muda no D5**: a faixa do meio ganha navegação própria. O teste passa a guardar "existe exatamente uma navegação completa em toda largura" |
| `bottom-nav.test.jsx` | quatro destinos, ordem, badges | o D3 acrescenta rótulo visível; a ordem e os badges ficam |
| `balao-tem-teto.test.js`, `aviso-da-fila-tem-linha.test.js`, `css-do-social.test.js` | D9/D13 | verdes |

Testes que **provavelmente mudam** (com justificativa no commit, nunca afrouxando):
`coluna-unica.test.js`, `perfil-painel.test.js`, `masthead-nav-pc.test.jsx`.

---

## 6. Composição proposta

### 6.1 Compacto (≤559)

```
┌──────────────────────────────┐
│ ESTANTY            🔍   👤   │  masthead baixo (56px), recolhe ao rolar
├──────────────────────────────┤
│ ‹ Lendo 12 │ Fila 4 │ Fim 88 │  chips roláveis, contagem junto
├──────────────────────────────┤
│ 32 obras  ⌗mangá ✕  A–Z ✕  ⚙ │  resumo + filtros ativos removíveis
├──────────────────────────────┤
│  ┌──────┐  ┌──────┐          │
│  │ capa │  │ capa │          │  2 colunas até 379, 2 até 559
│  │      │  │      │          │  barra fina de progresso na base
│  └──────┘  └──────┘          │
│  Título     Título           │
│  12/40      3/12             │
│                              │
│                        ( + ) │  FAB, some com seleção ativa
├──────────────────────────────┤
│  ▤        🔥      👥      👤 │  BottomNav com rótulo curto
│ Estante  Em alta Social Perfil│  indicador que desliza
└──────────────────────────────┘
```

- Masthead: marca + busca + conta. O `h1` de `clamp(1.9rem, 9vw, 2.5rem)` desce
  para a escala fluida nova; o `eyebrow` e o `.stamp` saem do celular (são
  decoração de tela larga).
- A busca abre uma **`Camada`** (bottom sheet) que reusa a busca existente, sem
  rota nova e sem destino "Descobrir" sem dados por trás.
- Ordenar, tipo de mídia e tags saem da `.subbar` para uma `Camada` de filtros
  com aplicar/limpar. O que sobra na barra é busca + botão de filtros.
- Progresso: barra fina na base do tile + número em texto no card. Nunca só cor.
- O painel da sessão continua em `--z-painel-sessao: 44`, abaixo da BottomNav
  (45) e nunca por cima do FAB.

### 6.2 Médio (560–1199)

```
┌──────────────────────────────────────────────────┐
│ ESTANTY   [▤ Estante][🔥 Em alta][👥][👤]   🔍   │  barra superior persistente
├──────────────────────────────────────────────────┤
│ [Lendo|Fila|Fim|Tudo]        tipo ▾  ordem ▾  ▤▦≣│  uma linha de trabalho
├──────────────────────────────────────────────────┤
│ ┌────┐ ┌────┐ ┌────┐ ┌────┐                      │
│ │capa│ │capa│ │capa│ │capa│   3 colunas a 560    │
│ └────┘ └────┘ └────┘ └────┘   4 colunas a 900    │
└──────────────────────────────────────────────────┘
```

- **A correção mais importante da faixa:** ela ganha navegação persistente
  própria — a barra superior. Não é o rail (que continua a partir de 1200) nem a
  BottomNav (que continua até 559). Nunca as duas ao mesmo tempo.
- Nada dependendo de `hover`: `.card-tools` deixa de sumir por hover abaixo de
  1200. O reforço por hover fica só na faixa **ferramenta**.
- 900–1199 ganha as duas colunas de card que hoje só chegam a 1200.

### 6.3 Ferramenta / largo (≥1200)

```
┌──────┬────────────────────────────────────────┬──────────────┐
│      │ Estante · 32 obras       [buscar ⌘K] 👤│              │
│  ▤   ├────────────────────────────────────────┤   contexto   │
│  🔥  │ [Lendo|Fila|Fim|Tudo] #tags  ordem ▾ ▤▦│   continuar  │
│  👥  ├────────────────────────────────────────┤   sequência  │
│  📊  │                                        │   filtros    │
│  🎲  │   grade de 12 colunas, --max-conteudo  │   salvos     │
│  👤  │                                        │              │
├──────┤                                        │              │
│  eu  │                                        │              │
└──────┴────────────────────────────────────────┴──────────────┘
```

- O `RailNav` de hoje, evoluído: recolhido continua só ícone com rótulo fora da
  tela; expandir anima a largura da variável, e a reserva não muda (é o que já
  existe e funciona).
- O masthead deixa de ser marca de 186px e vira **contexto da seção**: onde
  estou, quantos itens, busca, conta.
- **Coluna de contexto** só quando houver conteúdo real e só se o card em lista
  ficar acima do piso de 460px já medido. A conta, com container de 1720 e
  coluna de 280px: `(1720 − 280 − 24) / 2 = 708px` por card a 1920px — passa.
  A 1440px, com container de 1080: `(1080 − 280 − 24) / 2 = 388px` — **não
  passa**, então a coluna não existe abaixo de 1600. Fica registrado assim para
  a conta não ser refeita.
- Acima de 1600 o extra vira a coluna de contexto, não largura de texto.

---

## 7. Divergências entre o documento de trabalho e o código

Anotadas para não virarem bug de interpretação.

1. **`MetaBar` não é o que o documento pensa.** O documento (D3, D6) trata a
   `MetaBar` como resumo de contagem e filtros ativos. No código ela é a **barra
   da meta semanal** (`meta.lidos / meta.alvo`, prazo, progresso), com teste
   próprio (`meta-bar.test.jsx`). A contagem mora na `.subbar` do `Toolbar`.
   → O resumo de filtros vira componente novo; a `MetaBar` continua sendo a meta.
2. **O Perfil não tem 18 cartões numa pilha só.** Sete deles (`Importar`,
   `Backup`, `Avisos`, `EstantePublica`, `ListasOrfas`, `ApagarConta`, `Capas`)
   já moram na `ConfiguracoesTab`, que é uma aba separada. A pilha visível na aba
   "Perfil" tem nove blocos. → O D8 continua valendo (os nove ainda têm peso
   idêntico), mas a separação identidade/acervo/manutenção parte de meio caminho
   andado.
3. **`stats.css` existe** (95 linhas) e não está na lista de folhas do documento.
   Entra na conta.
4. **A folga do orçamento é 8,6 kB, não 27 kB.** Ver seção 0.
5. **`FeedCard` continua desligado** e este trabalho não o religa. O
   `css-do-feed.test.js` continua verde porque o CSS dele fica onde está.

---

## 8. Ordem de execução

D1 → D14, um commit por item, `npm test` verde a cada commit. Nada de migração de
banco, RLS, auth ou regra de negócio entra neste trabalho — não há SQL a executar.
