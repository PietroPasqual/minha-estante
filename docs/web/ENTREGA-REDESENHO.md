# Entrega — redesenho responsivo do Estanty

Branch `claude/redesign-estanty-responsivo-ays76s`, sobre `fab0b7a`.
Trinta e sete commits: a auditoria, os itens D1 a D13, este documento (D14),
a passagem de captura de tela (D15) — que consertou quatro defeitos que
só a foto pegava —, o D16, que fecha a única entrega que tinha ficado
reduzida, o D17, que mede a faixa do meio no navegador em vez de prever,
o D18, que conserta o transbordo horizontal que uma foto do telefone
encontrou, o D19, que devolve a camada à janela depois de uma segunda
foto, o D20, que atende quatro pedidos do dono olhando o monitor, o D21,
que tira a linha de contexto e o recolher do rail, o D22, que fotografa
as telas que faltavam e conserta o que elas mostraram, o D23, que fecha
as pendências que sobravam, o D24, que conserta a árvore de títulos, o D25, que deixa a varredura
repetível, o D26, que leva a varredura às bordas e conserta os três
defeitos que elas mostraram, o D27, que fecha o degrau da grade entre
559 e 560px, o D28, que faz a varredura rodar sozinha num fluxo próprio,
o D29, que troca a marca — ícone e cabeçalho passam a ser o mesmo objeto
—, um commit só de formatação, e cinco atualizações deste documento.

---

## 1. Resumo do que mudou, e por quê

O Estanty tinha uma composição só, esticada e espremida em treze
breakpoints. Ela funcionava, e é justamente por isso que os defeitos eram
difíceis de ver: nada estava quebrado, tudo estava um pouco errado no
lugar errado.

O que este trabalho fez, em uma frase por item:

| | O que mudou | Por quê |
|---|---|---|
| **D1** | Tokens de layout, superfície, tipografia e movimento | Sete durações escritas à mão e quarenta tamanhos de fonte sem relação declarada |
| **D2** | Cinco primitivas + a armadilha de foco saindo do `Modal` | A mesma escolha aparecia de três formas em três lugares |
| **D3** | Cabeçalho do celular de 148px para 56; a busca vira destino | 17,5% da tela ocupados por algo que não diz onde a pessoa está |
| **D4** | A escada de larguras vira curva; o cabeçalho do PC vira contexto | A 1199px a coluna era 820 e a 1200px virava 1080 — 260px num pixel |
| **D5** | A faixa de 560–1199 ganha navegação com peso | Ali a navegação inteira eram quatro botões de 12px |
| **D6** | Capa protagonista na grade; todos os filtros numa camada | O modo que existe para mostrar capa mostrava a menor delas |
| **D7** | Uma barra de trabalho; a seleção deixa de cobrir a última obra | Duas fileiras soltas liam como duas barras |
| **D8** | O Perfil ganha três famílias de peso | Nove blocos de naturezas diferentes, desenhados como gêmeos |
| **D9** | O campo de escrever sai de baixo da navegação | Regressão criada pelo D3, e o teste que a pega |
| **D10** | O painel da sessão para de cobrir o `+` e o rail | A reserva limpava a navegação, não o botão |
| **D11** | A marca volta a ser marca na entrada; um momento de movimento | Regressão criada pelo D3: a faixa alcançava a tela de login |
| **D12** | Sessenta e cinco durações viram duas | O teto de 120–280ms passa a ser verificável |
| **D13** | Os quatro estados, com botão no vazio e esqueleto do tamanho certo | O vazio mandava tocar no `+`, que no PC não existe |
| **D15** | As telas fotografadas, e quatro defeitos consertados | Nenhum dos 4.462 testes mede pixel |
| **D16** | Os módulos do Perfil recolhem um a um | Era a única entrega reduzida do trabalho |

**Quatro dos quinze itens consertam defeitos que este próprio trabalho
criou** (D9, D11, metade do D10 e o D15 inteiro). Isso não é ruído: é o
efeito de mexer em medidas que são lidas de muitos lugares. A altura da
navegação de baixo é lida de SEIS, em quatro formas (soma, subtração,
duas folhas, e um em JavaScript); a altura do cabeçalho do PC, de TRÊS. O
conserto que interessa nunca foi o número — foi passar a derivá-lo: os
seis conferidos contra a altura lida do CSS, e o vão do rail somando as
duas partes do cabeçalho que já eram variáveis.

E vale dizer de onde veio o quarto: **três dos quatro defeitos do D15
passaram por toda a suíte sem uma falha**, porque 4.462 testes de texto e
de DOM não medem pixel. O que os pegou foi a primeira captura de tela.

---

## 2. Celular, faixa do meio e PC

### Compacto (≤559px)

- **Cabeçalho**: faixa de 56px com marca, chama da sequência, Guia e
  lupa. Era um bloco de marca de 148px medido a 390px — 92px devolvidos
  ao conteúdo, quase uma fileira de card na primeira dobra.
- **Busca**: destino, não campo. Uma `Camada` com o campo no TOPO da
  folha (o teclado sobe por cima dela; com o campo no rodapé, digitar
  empurra para fora da tela o que se está escrevendo). Os atalhos são as
  seis tags mais usadas da pessoa — dado real, e a busca já entende
  `#tag`. Não há tela "Descobrir": o app não guarda histórico de busca.
- **Navegação de baixo**: rótulo visível de volta (a conta não fechava —
  a 320px cada item tem 78px e o rótulo mais largo mede 44), `aria-current`,
  alvo de 52px e a marca de posição deslizando com `layoutId`.
- **Grade**: duas colunas. A capa passou de 90px de largura para 148.
- **Filtros**: todos numa camada — tipo, ordenação, tags, modo E/OU e
  nota mínima, que moravam em três lugares e duas gramáticas.
- **Filtros ativos**: chip removível para cada um, inclusive o tipo, a
  nota e a busca, que ficavam invisíveis dentro de `<select>` fechados.
- **`+`**: continua sendo da estante, e não é desenhado nas outras seções.

### Médio (560–1199px)

- Era a sobra do app: a `.bottom-nav` para em 559, o rail só começa em
  1200, e no meio a navegação inteira eram quatro `.logout-btn` de 12px
  numa linha de cabeçalho, do mesmo peso do "Guia" ao lado deles.
- Agora a mesma navegação tem linha própria, alvo de 44px e o "Guia"
  empurrado para a ponta — a fileira lê "quatro caminhos, e depois uma
  ajuda".
- **Nada depende de hover**: o bloco que escondia as ferramentas do card
  começava em 560px, e ali estão os tablets — um tablet com trackpad
  responde `hover: hover`. O piso passou a ser 1200.
- Grade de capas em 3 colunas a 560 e 4 a 768/900.
- Telefone deitado (844×390) cai nesta faixa: o cabeçalho compacta de
  138px para 92, e o alvo para em 38px e não desce mais.

### Ferramenta / largo (≥1200px)

- O `RailNav` continua sendo a navegação, evoluído e não refeito.
- O cabeçalho deixou de ser só marca: a faixa presa carrega "Estante · 32
  obras" — o que a barra da estante dizia 200px abaixo e sumia ao rolar —
  e a paleta (⌘K) ganhou uma porta visível com a tecla escrita ao lado.
- **Coluna de contexto a partir de 1600px**, e a conta está no
  componente: com 280px de coluna e 24 de vão, o card em lista fica com
  708px a 1720 (passa) e 388px a 1440 (não passa, o piso é ~460). Ela é
  montada por `useTelaLarga(1600)`, não escondida por CSS. Sem obra em
  andamento ela não é desenhada.
- Barra de trabalho: as duas fileiras da estante viram uma faixa só a
  partir de 900px.
- A conversa já era de dois painéis, e continua.

---

## 3. Tokens e primitivas

### Tokens novos (`index.css`, no `:root`)

| Token | Valor | Papel |
|---|---|---|
| `--gutter` | `clamp(10px, 3vw, 24px)` | respiro fluido |
| `--max-conteudo` | `clamp(680px, 52vw + 400px, 1320px)` | o teto da coluna, sem degraus |
| `--max-texto` | `68ch` | o teto da LINHA, que é outra medida |
| `--surface-1` / `--surface-2` | `var(--surface)` / `#F4EFE4` / `#302A22` | duas elevações |
| `--linha` | `color-mix(...)` com fallback `rgba` | a linha fina informativa |
| `--overlay-img` | degradê de 4 paradas | texto sobre capa, declarado uma vez |
| `--sobre-imagem` | `#FFFFFF` | a tinta que vai em cima dele |
| `--txt-display` | `clamp(1.9rem, 1.1rem + 4vw, 3.4rem)` | título de impacto |
| `--txt-secao` | `clamp(1.05rem, 0.95rem + 0.5vw, 1.35rem)` | cabeçalho de bloco |
| `--txt-corpo` | `clamp(0.875rem, 0.84rem + 0.18vw, 0.95rem)` | texto que se lê |
| `--txt-meta` | `clamp(0.72rem, 0.7rem + 0.1vw, 0.8rem)` | dado secundário |
| `--dur-curta` | `140ms` | resposta ao toque |
| `--dur-media` | `220ms` | mudança de estado que o olho acompanha |

### Primitivas novas (`src/components/`)

| Peça | O que substitui |
|---|---|
| `CabecalhoSecao` | título + controle do bloco + recolher, na mesma linha |
| `Segmentado` | dois `<select>`, um botão que ciclava e pares de botão soltos |
| `CardEditorial` | o vazio como convite, com a rampa do token |
| `Vazio` | o `.perfil-empty` promovido a peça do app, com a voz (kaomoji) |
| `Camada` | folha no celular, popover ancorado no PC, mesma API |
| `useFocoPreso` | a armadilha de foco que era escrita dentro do `Modal` |

E três peças de feature, todas adiadas: `BuscaCamada`, `FiltrosCamada`,
`ColunaContexto`.

---

## 4. Arquivos alterados

**153 arquivos, +9.026 / −1.735**, contando as vinte e nove etapas — do
D1 à varredura, mais a documentação e o commit de formatação. Os que
mais mudaram:

```
 app-react/src/styles/index.css                          1657 +-
 app-react/src/styles/__tests__/rail-no-pc.test.js        374 -
 app-react/src/features/estante/estante.css               352 +-
 app-react/src/features/estante/Toolbar.jsx               301 +-
 app-react/src/styles/__tests__/faixa-do-meio.test.js     268 +
 app-react/src/components/__tests__/rail-nav.test.jsx     260 +-
 app-react/src/components/__tests__/primitivas.test.jsx   258 +
 app-react/src/styles/__tests__/casca-do-celular.test.js  229 +
 app-react/src/styles/__tests__/tokens-de-fundacao.test.js 217 +
 app-react/src/styles/__tests__/movimento-com-limite.test.js 196 +
 app-react/src/features/estante/FiltrosCamada.jsx         181 +
 app-react/src/features/estante/__tests__/quatro-estados.test.jsx 163 +
 app-react/src/components/__tests__/camada-conhece-a-janela.test.jsx 152 +
 app-react/src/components/Tagbar.jsx                      146 +-
```

Duas entradas dessa lista são **remoções**, e valem por si: o
`rail-no-pc.test.js` perdeu 374 linhas e o `rail-nav.test.jsx` mudou 260
porque o recolher do rail deixou de existir (D21) — código, CSS, estado,
tradução e os testes que o prendiam saíram juntos.

Arquivos novos de produção: `CabecalhoSecao`, `Segmentado`,
`CardEditorial`, `Vazio`, `Camada`, `BuscaCamada`, `ColunaContexto`,
`useFocoPreso`, `FiltrosCamada`, `Modulo`. Nenhum arquivo de produção
removido.

Fora do `app-react/`: `docs/web/AUDITORIA-REDESENHO.md`, este documento,
`docs/web/telas/` (23 imagens, três harness e um README) e um passo novo no
`.github/workflows/ci.yml`.

**As quatro linhas que não se cruzou:** `legacy/` intocado, nenhum
arquivo de `supabase/` alterado, nenhuma dependência acrescentada ao
`package.json`, e o `FeedCard` continua desligado. Conferido por
`git diff` no fim, não de memória.

---

## 5. Antes e depois, nos viewports principais

**As capturas existem, e estão em `docs/web/telas/`.** O "antes" é o commit
`fab0b7a` construído e fotografado com os mesmos dados, num worktree —
não é reconstrução de memória. O app roda de verdade: sessão semeada no
`localStorage`, chamadas ao Supabase interceptadas, e a navegação feita
pelos botões da própria interface. O harness é o `docs/web/telas/capturar.mjs`
e não entra no `package.json`.

Seis pares (celular, tablet e PC × dois temas) mais quatro telas que só
existem depois: o Perfil no celular e no PC, a estante nunca usada com o
convite, e a grade de duas colunas a 320px.

### O que a foto mede, a 360×800

| | antes | depois |
|---|---|---|
| altura do cabeçalho | 148px | 56px |
| campos de busca na tela | 2 | 1 |
| primeira obra começa em | y ≈ 545 | y ≈ 370 |
| rótulo nos destinos de baixo | não | sim |

### E os quatro defeitos que só ela pegou

Nenhum dos 4.462 testes via nenhum deles, porque nenhum mede pixel. Os
quatro estão consertados, com teste onde dava para ter teste:

1. o botão de recolher o rail nascia 23px atrás da faixa escura — o
   cabeçalho cresceu 36px e o vão era um número escrito à mão (as duas
   peças desta frase saíram depois, no D21: o dono mandou tirar o
   recolher e a linha de contexto do cabeçalho; a lição sobre medida
   escrita à mão continua de pé);
2. o celular ficou com DOIS campos de busca, gastando 60px antes da
   primeira obra;
3. as alças do Perfil ("LEITOR", "TÍTULO", "NO AR") apareciam
   decapitadas por um `overflow: hidden`;
4. a estante vazia mostrava a meta "0 / 30" e uma dica sobre pastas em
   cima do convite para adicionar a primeira obra.

### As outras medidas

Todas estão nos comentários do código, que é como este repositório
registra decisão de layout:

| Medida | Antes | Depois | Onde |
|---|---|---|---|
| Cabeçalho a 390×844 | 148px (17,5% da tela) | 56px | `index.css`, bloco de celular |
| Cabeçalho a 844×390 (deitado) | 138px (35%) | 92px | idem |
| Cabeçalho do PC a 1440px | 187px | 223px | medido no navegador |
| Capa na grade a 360px | 90px de largura | 148px | `estante.css`, `.grade` |
| Coluna a 900px | 820px | 868px | `--max-conteudo` |
| Coluna a 1440px | 1080px | 1149px | idem |
| Salto de coluna em 1199→1200px | 260px | 0 | idem |
| Fileira da navegação de baixo | 52px, sem rótulo | 64px, com rótulo | `.bnav-item` |
| Esqueleto vs. card (lista) | 128 vs 200px (216px de CLS) | 200 vs 200 | `Skeleton.jsx` |
| Durações de transição distintas | 8 | 2 + 2 exceções nomeadas | todas as folhas |
| Breakpoints de largura em uso | 13 | 5 + 1 exceção justificada | todas as folhas |
| Larguras sem navegação completa | 0 (mas uma faixa com navegação de 12px) | 0, verificado de 20 em 20px | `faixa-do-meio.test.js` |

Os dois temas foram tratados por token, não por regra: todo token novo
com valor próprio por tema (`--surface-2`) existe nos três blocos, e o
`tokens-de-fundacao.test.js` confere que os dois blocos escuros combinam
e que a tinta passa em cima dele nos dois (15.98 no claro, 11.86 no
escuro, calculado).

## 6. Os seis comandos

```
npm test            4464 passed | 2 skipped (4466)   — 346 arquivos
npm run build       ok
npm run typecheck   ok, sem saída
npm run lint        0 erros, 7 avisos
npm run format:check  50 arquivos com estilo divergente
npm run orcamento   301,7 kB gzip; teto 317,4 kB; sobram 15,7 kB
```

### O orçamento, em detalhe

| | bytes gzip -9 | |
|---|---|---|
| Antes (medido no início) | 301.158 | teto era 310.000 |
| Depois | 308.916 | teto agora 325.000 |
| **Crescimento** | **+7.758 (+2,6%)** | |

O teto subiu de 310.000 para 325.000 no commit do D6, com a conta inteira
escrita no `orcamento.json`. Três coisas sobre isso:

1. **O `medido_gzip_bytes` do arquivo estava desatualizado** — dizia
   282.136, de 16/08, e a medição real antes deste trabalho era 301.158.
   A folga não era de 27 kB: era de 8.842 bytes. Corrigir essa medição é
   metade do motivo do commit que subiu o teto.
2. **A subida é de 4,8%, uma vez só.** Teto que sobe duas vezes deixa de
   ser teto, então o número foi escolhido para cobrir os itens que
   faltavam sem uma segunda subida — e não houve.
3. **Nada foi desligado para caber.** Nenhum code splitting saiu, nenhuma
   folha de feature migrou para o global, nenhuma dependência entrou. As
   três apareceriam como queda de peso aqui e como regressão em outro
   lugar.

### Os avisos que já existiam

- **`npm run lint`**: os 7 avisos são todos `react-hooks/set-state-in-effect`
  e todos são pré-existentes (`RailNav`, `Conversa`, `RoletaModal`,
  `ConfiguracoesTab`, `EstanteAmigo`, `PerfilAmigo`, `useSugestoes`).
  Este trabalho criou um oitavo, na `Camada`, e o eliminou no mesmo
  commit lendo a posição da âncora no primeiro desenho em vez de num
  efeito. **Zero erros.**
- **`npm run format:check`**: já reprovava **54 arquivos** antes do
  primeiro commit deste trabalho. Hoje são 50 — quatro a menos, porque os
  arquivos que este trabalho tocou passaram pelo prettier. Nenhum arquivo
  novo entra nessa lista. É dívida anterior, e consertá-la seria um diff
  de formatação em cima de um diff de redesenho.

---

## 7. Testes de CSS que mudaram, e por quê

Cinco mudaram; nenhum afrouxou. Cada um carrega a justificativa no
próprio arquivo, e não só aqui.

| Teste | O que ele guardava | O que guarda agora |
|---|---|---|
| `coluna-unica.test.js` | os QUATRO NÚMEROS da escada de largura (760/820/1080/1320) | o MECANISMO: os dois leem a mesma variável, ela é definida num lugar só, e nenhum dos dois ganha largura em pixel dentro de `@media`. **Mais forte**: proíbe qualquer largura própria em vez de exigir quatro valores |
| `alvo-de-toque.test.js` | um remendo — o rótulo "Ordenar:" saindo da tela sem sumir do leitor de tela | a regra que estava por trás dele: nenhum rótulo de controle pode ser escondido com `display: none`. O remendo saiu porque a causa saiu (a ordenação foi para a camada, onde o nome é visível em qualquer largura) |
| `estante-grande.test.js` | a altura estimada do tile em 208px | 319px, com a derivação escrita. Os 208 eram de um tile de TRÊS colunas; a grade do celular passou a ter duas |
| `perfil-painel.test.js` | a grade de duas colunas do PC | isso, mais as três famílias de peso: que existem, que a identidade é mais pesada que o acervo, que a manutenção não tem sombra, e que a régua vermelha é de uma família só |
| `bottom-nav.test.jsx` | que os rótulos eram `sr-only` | o contrário, com a conta refeita (78px de item contra 44 do rótulo mais largo), mais `aria-current`, marca única e o `+` que é da estante |

E `masthead-nav-pc.test.jsx` teve as consultas trocadas de `getByText`
para `getByRole("button")`: o cabeçalho ganhou a linha de contexto, e
"Estante" passou a ser o nome do botão E o nome da seção — de propósito,
os mesmos quatro nomes das três navegações. O que estava frouxo era a
consulta. (A linha de contexto saiu no D21, mas a troca ficou: uma
consulta que procura o BOTÃO continua sendo a certa mesmo sem o texto
concorrente.)

### Testes novos

`tokens-de-fundacao`, `casca-do-celular`, `faixa-do-meio`,
`estante-no-pc`, `movimento-com-limite`, `primitivas`, `busca-camada`,
`coluna-contexto`, `quatro-estados` — 1.555 linhas, +137 asserções.

O mais útil dos nove é o `faixa-do-meio`: ele varre 320 → 2560px de 20 em
20 e exige exatamente UMA navegação completa em cada largura, lendo do
CSS a condição em que cada uma aparece em vez de guardar os números. É a
varredura que o pedido descreve, e ela pega tanto a faixa órfã quanto o
defeito oposto — duas navegações ao mesmo tempo — que é o mais fácil de
criar consertando o primeiro.

---

## 8. Pendências e riscos

### Trocado, e dito no commit

1. ~~**Módulos recolhíveis no Perfil.**~~ **Entregue no D16.** Ela era a
   única entrega reduzida do trabalho. A justificativa registrada estava
   certa sobre o problema (dois títulos por módulo) e errada sobre a
   saída: o que não dava para reaproveitar era o CABEÇALHO, não o BOTÃO.
   Os cinco módulos do acervo passaram por um `Modulo` que carrega a
   anatomia que estava repetida em quatro arquivos, cada um com o próprio
   recolher e a própria memória. O recolher da zona saiu junto — com os
   módulos recolhendo sozinhos, ele oferecia quase a mesma coisa a 40px
   de distância.
2. **`TabsSocial` não virou `Segmentado` (D9).** Ela tem regra de
   contraste própria por aba, com teste nomeando cada uma; trocar a peça
   por baixo custaria essa garantia em troca de uniformidade visual.
   Continua de pé.

### O defeito que a foto encontrou (D18)

Uma foto do app instalado no telefone mostrou a faixa do topo, as abas e
a barra de contagem terminando a ~55% da largura, com a grade e a barra
de baixo indo até a borda. Não era a faixa encolhendo: era a **página
inteira ficando mais larga que a janela**, e tudo que obedece à largura
da janela ficando do tamanho certo dentro de um documento errado.

A causa foi minha, do D6: ao trocar as três colunas fluidas por duas
fixas, a declaração passou de `minmax(100px, 1fr)` para `1fr`. `1fr` é
atalho de `minmax(auto, 1fr)`, e esse `auto` de mínimo vale o min-content
da coluna — que, numa coluna com `<img>`, é a **largura intrínseca da
imagem**. Capa real tem 1200px de largura, e `width: 100%` no `<img>` não
muda min-content nenhum.

Medido no navegador, com capas de 1200×1800:

| largura | transbordo | | largura | transbordo |
| --- | --- | --- | --- | --- |
| 320px | +369px | | 412px | +280px |
| 360px | +329px | | 430px | +262px |
| 390px | +302px | | 480px | +212px |
| | | | 540px | +152px |

**A primeira varredura de transbordo não viu nada** porque as capas dela
tinham 200 e 400px — pequenas demais para estourar duas colunas. É o
mesmo tipo de erro dos outros quatro defeitos que a etapa de fotos
pegou: o teste media a coisa certa com um dado que não era o real.

Modo Lista e modo Compacto nunca estouraram (lá a capa tem largura fixa,
64px, então o min-content dela é conhecido). Corrigido com
`repeat(2, minmax(0, 1fr))`, que devolve o piso explícito que o D6 tirou.
Nova varredura: zero transbordo nos três modos × dez larguras (320 a
1440).

O teste novo (`capa-nao-arrasta-a-pagina.test.js`) não conta pixel —
nenhum teste de CSS daqui enxerga layout. Ele guarda a **condição**: uma
capa em porcentagem dentro de uma coluna sem piso. E tem uma terceira
asserção que impede a próxima capa em porcentagem de entrar sem passar
pela mesma conferência.

### A camada que não sabia onde a janela acabava (D19)

Segunda foto do telefone: tocar na lupa desenhava a folha da busca
**espremida numa tira no alto da tela**, cortada ao meio, com a página
inteira visível e sem escurecer por baixo.

`position: fixed` **não é sempre relativo à janela**. Qualquer ancestral
com `transform`, `filter`, `perspective`, `contain: paint` ou
`will-change: transform` vira o bloco de contenção dele. A `BuscaCamada`
é escrita dentro do `<header class="masthead">` — é a lupa de lá que a
abre — e o cabeçalho do celular tem `will-change: transform` para a
animação de recolher. Medido a 412×900:

| | esperado | medido |
| --- | --- | --- |
| `.camada-fundo` | 412×900 em (0, 0) | **412×63 em (0, −32)** |
| `.camada` | topo em 739 | **topo em −130**, cortada pelo `overflow: hidden` |

A saída é `createPortal` para o `<body>`: é o que faz `inset: 0` querer
dizer "a janela" de novo, para **qualquer** lugar de onde a camada seja
chamada. Tirar o `will-change` do cabeçalho não resolveria — com ele
recolhido, o `transform: translateY(-100%)` cria o mesmo bloco de
contenção sozinho.

**E um segundo defeito, achado ao conferir o primeiro.** Medindo o
popover do PC no mesmo passo: a 1440×900 ele nascia em x=1272 com 360px
de largura, terminando em **1632 — 192px além da borda da janela**.
"ATRASADOS", "Mangá/Manhwa" e o botão de aplicar ficavam cortados, sem
como rolar até eles (o popover é `fixed`). Confirmei que era anterior ao
portal, medindo os dois builds: mesma posição, só o pai mudou.

A correção não adivinha a largura antes de desenhar — ancora pela borda
que está do lado de dentro. Botão na metade direita da janela → alinha a
direita dele; na metade esquerda → alinha a esquerda. Na vertical, o
`max-height: 70vh` do CSS tinha o mesmo buraco (630px a partir de y=357
termina em 987), então a altura passou a ser o que sobra de verdade
abaixo do botão, com piso de 220px.

Medido depois, nos três casos:

| caso | fundo | camada |
| --- | --- | --- |
| busca, 412×900 | 412×900 em (0, 0) | 739 → 900 |
| filtros, 412×900 | 412×900 em (0, 0) | 382 → 900 |
| filtros, 1440×900 | 1440×900 em (0, 0) | x 982 → 1362, y 357 → 865 |

Dois testes de `render.test.jsx` procuravam a camada dentro do nó
devolvido pelo `render`, que deixou de ser ancestral dela. As asserções
continuam iguais, letra por letra — só a busca passou a ser no
documento, e o porquê está escrito no arquivo.

### Quatro coisas que o dono viu na tela (D20)

Três fotos do monitor, e uma leitura do que estava escrito ali.

**1. O nome da seção saiu do cabeçalho.** Ele dizia "ESTANTE" em caixa
alta, e a 20px dali o rail marcava um item "Estante" com tinta
invertida — a mesma informação duas vezes, e a segunda ocupando uma
linha inteira da faixa. Em toda largura em que essa linha aparece já
existe uma navegação que marca o destino aberto com a palavra escrita: o
rail acima de 1200px, os botões do cabeçalho entre 560 e 1200. Ficou a
contagem ("39 obras"), que é a metade que a navegação não diz — e só na
estante, que é a única seção em que "quantos itens" tem resposta.

**2. Os atalhos do rail só existem na estante.** Estatísticas, Sortear,
Ver arquivadas e Selecionar operam sobre a estante: as estatísticas são
das obras, o sorteio tira uma obra da fila, o arquivo é uma vista da
estante, a seleção marca cards que só a estante desenha. Em Social, Em
alta e Perfil eles ficavam acesos sem nada para fazer — e "Selecionar"
trocava de seção por baixo do dedo. Montagem condicional, não
`display: none`: um botão escondido por CSS continua no DOM, continua
alcançável por Tab e continua sendo lido em voz alta.

**3. A pasta dentro do monitor grande estava quebrada.** Acima de 1600px
o `.estante-com-contexto` é uma grade de duas colunas. Dentro de uma
pasta a `Estante` devolve **três irmãos** num fragmento (cabeçalho da
pasta, painel de quem vê a lista, cards) — e num fragmento eles viram
três **itens** da grade, que os espalha pelas colunas que tem. Na tela: o
painel "Quem vê esta lista" ia parar na coluna da direita, no lugar do
contexto, e os cards começavam uma fileira abaixo dele, com um vão preto
de ~250px entre o cabeçalho da pasta e a primeira obra.

Um invólucro (`.estante-coluna`) faz a estante ser um item só, seja ela
um elemento ou dez, e some do layout abaixo de 1600px pelo mesmo
`display: contents` do pai. Medido a 1920×1000, depois: cabeçalho da
pasta em y=600, painel em 643, cards em 697 — os três na coluna da
esquerda, sem vão. A 1440 (sem coluna de contexto) nada muda.

**4. O "Continuar" ficou mais descolado da meta semanal.** `margin-top:
22px` na coluna de contexto: sem ele o título nascia colado na barra que
atravessa a largura toda logo acima, e nada dizia que um bloco não era
continuação do outro.

**Uma varredura de fundo, junto.** Todos os `position: fixed` do app, em
cinco larguras e em cada tela e camada que o harness consegue abrir,
conferidos contra a armadilha do D19 (ancestral com `transform`,
`filter`, `perspective`, `contain: paint` ou `will-change`): **nenhum
preso, nenhum transbordo horizontal**. O único elemento fora da janela é
o `.pular-conteudo`, que fica fora dela de propósito até receber foco.

### Duas remoções (D21)

**A linha de contexto do cabeçalho saiu inteira.** No D20 ela tinha
perdido o nome da seção e ficado só com a contagem. Uma foto do monitor
mostrou por que a contagem também sobrava: **"40 obras" aparecia três
vezes na mesma tela** — no cabeçalho, na barra de trabalho logo abaixo do
campo de busca, e na aba "TODOS 40". As duas de baixo ficam ao lado do
que contam; a de cima ficava numa faixa à parte, longe da lista, e era a
única das três que ninguém tinha pedido. O `.mast-contexto` e as regras
dele saíram junto.

**O rail não recolhe mais.** Havia um botão que o encolhia para uma tira
de 64px, só ícones, com o rótulo de cada item fora da tela e um `title`
entrando no lugar. Saiu a pedido: *"somente deixar normal"*.

Não bastava esconder o botão. O estado era gravado em `localStorage`
(`estante:rail-recolhido`), então quem tivesse recolhido uma vez ficaria
preso na tira de ícones **para sempre, sem porta para voltar**. Foram
embora, juntos:

| o quê | onde |
| --- | --- |
| o botão e os dois ícones de chevron | `RailNav.jsx` |
| o `title` condicional de cada item e atalho | `RailNav.jsx` |
| o campo `railRecolhido` e a ação `alternarRail` | `uiSlice.js` |
| a classe `rail-recolhido` no `#app-view` | `HomePage.jsx` |
| ~30 regras de CSS que dependiam da classe | `index.css` |
| as chaves "Expandir menu" / "Recolher menu" | `i18n.js` |

**Trinta e um testes caíram, e foi o esperado** — eles guardavam
exatamente o que foi removido. Onze blocos saíram dos três arquivos, cada
um com a nota do porquê no lugar. Dois viraram outra pergunta: "com o
rótulo à vista, ninguém precisa de balão" e "o rodapé não é escondido em
estado nenhum". E o `masthead-contexto.test.jsx`, que nasceu no D20
guardando a versão com a contagem, passou a guardar a **ausência** da
linha — é o que impede ela de voltar por engano.

Bundle: 301,3 kB, 0,6 kB a menos que antes das remoções.

### As telas que faltavam, e o que elas mostraram (D22)

A entrega declarava como pendência: *"continuam sem foto o social e o
chat, a sessão de leitura, a tela de entrada e a faixa de paisagem
baixa — o harness cobre as quatro sem mudança estrutural, só faltou
rodar"*. E a coluna de contexto, que nunca tinha sido vista.

Rodou. Duas portas do harness estavam erradas, não o app: o `⋯` do card
vive numa `.card-tools` com `pointer-events: none` até o ponteiro entrar
no card (faltava o `hover`), e a porta do chat é o balão da `AmigosBar`,
que não tem texto — só `title`. Corrigidas as duas, as onze telas saíram.

**O defeito que elas mostraram:** na aba Social **ativa**, o aviso
vermelho de convite parado e mensagem nova ficava invisível. O
`.con-badge` é `background: var(--red)` em qualquer lugar, e o fundo da
aba ativa também é `var(--red)`.

| | antes | depois |
| --- | --- | --- |
| pílula do aviso vs. aba (escuro) | **1.00** | 5.94 |
| pílula do aviso vs. aba (claro) | **1.00** | 4.53 |

Não era contraste fraco: a pílula deixava de existir. Sobrava um número
solto ao lado do `.count`, e o par lia-se como "2 1". E é o pior lugar
possível — o badge conta exatamente as duas coisas que levam alguém à
aba Social.

Os testes de contraste não pegavam porque medem o par **texto/fundo** do
token, e o texto do badge continuava legível (5.94). O que estava errado
era a pílula contra o que está **atrás** dela.

Inverter só o aviso não bastava: invertido, ele fica idêntico ao
`.count` ao lado, que já é fundo claro com texto vermelho — dois números
gêmeos, e o que pede atenção é um só. Então os dois trocam de peso na aba
ativa: a contagem vira contorno, o aviso fica sólido.

**O que foi olhado e estava certo:** os cards da tela de entrada são
`Card` de verdade e são inertes mesmo (`pointer-events: none` +
`aria-hidden`) — conferido no navegador, não no comentário; o campo de
escrever do chat fica acima da barra de baixo; o Modo Foco tem as duas
saídas no rodapé; o cabeçalho deitado cabe numa linha de 58px; a coluna
"Continuar" aparece a 1920 e a pasta na mesma largura já não quebra.

Sete telas entraram em `docs/web/telas/`, e o harness delas
(`capturar-extras.mjs`) foi junto.

### As pendências que sobravam, e duas coisas vistas na tela (D23)

**O vão entre o cabeçalho e o conteúdo.** O dono viu no telefone: *"ta
muito colado a aba ao header"*. Medido, ele nem existia — e nunca tinha
tido dono. Quem o produzia era a margem de cima do primeiro bloco de cada
seção, e cada seção começa com um elemento diferente:

| | estante | social |
| --- | --- | --- |
| 390px | 14px | **0px** |
| 768px | 18px | 18px |
| 1440px | 18px | 8px |

Zero no telefone é o que a foto mostra. Três valores para a mesma
distância, nenhum escrito de propósito.

Agora a medida é uma só (`--vao-topo: 18px`), no `.container`, e é
**margem** e não `padding` — de propósito. Com `padding` ela somaria com
a margem do primeiro bloco, e essa margem nem sempre é dele: a
`.barra-trabalho` do celular não tem borda nem respiro, então a margem da
`.toolbar` de dentro atravessa duas caixas por colapso de margens. Zerar
filho e neto ainda deixava um bisneto passar — 32px onde a conta pedia
18. Com `margem`, o colapso trabalha a favor: o vão é o maior entre os
dois, nunca a soma. **Uma linha, e as três seções nas três larguras dão
18px.**

**A contagem das abas sociais voltou a ser a da estante.** O D22 tinha
deixado o `.count` em contorno para ele não virar gêmeo do aviso. O dono
comparou as duas fileiras lado a lado e preferiu a da estante:
*"deixar os botões trilha e amigos como esse de lendo"*. São agora os
mesmos dois valores, e o teste guarda essa igualdade em vez de guardar
uma forma que eu tinha escolhido. O aviso continua diferente pelo
numeral vermelho — a única cor que a contagem nunca usa (contraste
mantido: 5,94 no escuro, 4,53 no claro).

Um detalhe que virou comentário no CSS: a regra do `.count` da aba
aberta **precisa** existir mesmo repetindo os valores da estante, porque
`.tab.tab-social .count` (a da aba fechada) tem a mesma especificidade e
vem depois no arquivo. Sem ela, a aba aberta herdava a pílula da fechada.

**Os dois temas escuros agora são provadamente gêmeos.** A duplicação é
obrigatória — CSS não junta `@media (prefers-color-scheme: dark)` com
`:root[data-theme="dark"]` numa lista de seletores. O que era perigoso
não era a cópia, era ela deixar de ser cópia em silêncio: só os cinco
acentos e o `--surface-2` estavam presos, e sobravam ~37 tokens livres
para divergir. O teste novo compara os dois blocos **token por token** —
mesmo conjunto, mesmos valores. Conferido: ele acusa uma divergência de
um caractere e diz qual token é.

(A saída moderna, `light-dark()`, declararia cada token uma vez só e
deixaria o `color-scheme` decidir. Troca a paleta inteira de forma e mexe
nos testes que leem estes blocos — fica anotada como próximo passo, não
de carona.)

**O `format:check` está verde**, e passa a ser verificado. Os 49 arquivos
que faltavam foram formatados num commit só de estilo, com testes, lint,
typecheck, build e orçamento verdes por cima. E o passo entrou no CI: um
verificador que ninguém roda é um verificador que apodrece — foi assim
que ele chegou a 54.

### A árvore de títulos tinha dois buracos (D24)

Quem usa leitor de tela navega por **cabeçalho**: uma tecla salta de
título em título, e os níveis dizem o que está dentro do quê. Medida no
navegador, a árvore do app era:

| seção | árvore | |
| --- | --- | --- |
| estante | `h1 "Estanty"` → `h3` (cada card) | um nível pulado |
| social | `h1 "Estanty"` → `h4 "Amigos"` | **dois** níveis pulados |
| perfil | `h1` → `h2` → `h3` | correta |

E na Social o bloco "Convites recebidos" **nem era título**: era um `<p>`
com cara de título. Para quem navega por cabeçalho, ele não existia.

Nenhum dos 4.400 testes via, porque nível de cabeçalho não muda
comportamento nenhum: a tela desenha igual, os cliques funcionam, e o
defeito só aparece para quem não olha a tela.

**O conserto:**

- `Conversas.jsx`: os `h4` viraram `h2` — são blocos irmãos sob o `h1` do
  cabeçalho. E o estilo passou a vir de **classe** e não da tag: o nível
  de um título é semântica, o tamanho é desenho, e amarrar os dois foi
  justamente o que fez a correção do nível esbarrar em quatro seletores
  de CSS.
- `Amigos.jsx`: os dois `<p class="con-sec">` viraram `<h2>`.
- `HomePage.jsx`: a estante ganhou um `h2` **`sr-only`**. O nome da seção
  saiu da tela a pedido do dono porque o rail e a barra de baixo já
  marcam o destino aberto — mas esse argumento é sobre o **olho**. Para
  quem navega por títulos, a marca do rail não é ponto de parada nenhum.
  Os dois públicos recebem o que serve a cada um, e este custa zero
  pixel.

Depois: as três seções dão `h1 → h2 → h3`, sem degrau pulado.

**O teste mede o degrau, não os níveis exatos** — exigir "o segundo
título é h2" engessaria a estrutura de cada seção; o que não pode é
pular. E ele renderiza o `Conversas` de verdade, não um dublê: um dublê
com títulos escritos à mão provaria só que eu sei escrever `h2`.
Conferido revertendo cada uma das duas correções.

### A varredura, agora repetível (D25)

Três fotos encontraram três defeitos que 4.400 testes não viam. **Dois
deles tinham causa procurável**, e procurar é barato — o que faltava era
alguém rodar. Agora roda: `docs/web/telas/varredura.mjs` abre o app de
verdade e faz duas perguntas que nenhum teste de unidade alcança.

| | o que procura | veio de |
| --- | --- | --- |
| 1 | `position: fixed` preso num ancestral com `transform`, `filter`, `perspective`, `contain: paint` ou `will-change` | D19 |
| 2 | página mais larga que a janela, com capas de **1200×1800** | D18 |

**Resultado: 60 casos, 5 larguras, nada a relatar.** Cinco casos foram
pulados, e os cinco são portas que aquela largura não tem — a lupa do
celular no PC, o `⋯ Mais` acima de 1200px, a paleta ⌘K abaixo dela.

Fechar a cobertura levou três rodadas, e as duas primeiras falharam pelo
mesmo motivo: **o harness procurava do jeito errado**.

- Os três destinos moram em peças diferentes conforme a largura — barra
  de baixo no celular, botões do cabeçalho entre 560 e 1200, rail acima
  disso. Um seletor de classe cobria duas das três, e a do meio é a que
  menos gente olha. Passou a ser por **nome**.
- "Sortear" e "Estatísticas" são botões do rail acima de 1200px e itens
  do `⋯ Mais` abaixo. E os itens do menu são `role="menuitem"`, não
  `button` — `getByRole("button")` não os acha. Duas rodadas puladas por
  causa disso.

Os três harness de `docs/web/telas/` também deixaram de depender desta
máquina: o caminho absoluto do Playwright e o do Chromium viraram
tentativa-com-recuo, então eles rodam em qualquer lugar que tenha o
pacote — antes, só aqui.

### As bordas da varredura, e o que elas trouxeram (D26)

A lista de larguras tinha cinco medidas confortáveis. Os defeitos que as
fotos acharam moravam nas **bordas** — o transbordo da grade era pior a
320px (+369), e a coluna de contexto só existe a partir de 1600. Entraram
320×568, 1920×1000 e o telefone deitado (844×390), mais dois estados que
mudam o layout: o arquivo e o modo de seleção.

**112 casos. Dois achados, os dois reais.**

**1. O Perfil não cabia em 320px** (+31px de transbordo). Medido:

| | |
| --- | --- |
| `← Estante` | 108px |
| `Perfil` | 73px |
| `Configurações` | 145px |
| dois vãos | 16px |
| **total** | **342px** para 300 úteis |

E não adiantava encolher: `.perfil-tab` é `flex: 1`, mas item de flex não
passa abaixo do próprio min-content — "Configurações" em caixa alta mede
145 e ponto. É a armadilha do `1fr` sem piso (D18) na versão flex.

Três saídas foram descartadas com número ao lado: encolher a fonte
sobrava 10px; virar o "← Estante" em seta tira a palavra de um caminho
de volta; abreviar para "Config." muda o texto do produto por 40px. A
fileira quebra: a volta fica sozinha em cima, as duas abas dividem os
300px embaixo.

**2. O popover vazava no telefone deitado.** O piso de altura que o D19
introduziu (`Math.max(220, o que sobra)`) existia para um popover aberto
quase no rodapé não nascer com altura zero — e fazia o oposto numa janela
baixa. A 844×390: sobravam 196px abaixo do botão, o piso mandava 220, e a
camada terminava em y=402 numa janela de 390.

O piso não sumiu, mudou de significado: ele não estica mais a caixa além
do espaço, ele **escolhe o lado**. Não cabendo embaixo, abre para cima;
não cabendo dos dois, deixa de ser ancorado e usa a janela menos a
margem.

**E um terceiro, achado por um teste novo.** A correção do Perfil nasceu
morta: o bloco `@media` foi escrito acima do `.perfil-tabs { flex: 1 }`,
e `@media` não acrescenta especificidade — `flex: 1` é atalho de
`flex: 1 1 0%` e reescrevia o `flex-basis` sem nomeá-lo. O transbordo
continuou exatamente 31px.

Como este projeto já tinha pisado nisso duas vezes (as duas com a lupa do
cabeçalho), o caso virou teste: `regra-de-media-morta.test.js` varre
**todas** as folhas atrás de regra dentro de `@media` apagada por uma
regra de mesma força escrita depois, e conhece os atalhos que matam sem
nomear (`flex`, `margin`, `padding`, `background`, `border`, `font`,
`inset`, `gap`, `overflow`, `grid-template`).

Ele achou um caso anterior a este trabalho, no `.btn-more:hover`: um
`border-color` dentro de `@media (hover: hover)` que a linha seguinte
sobrescrevia. Removido — a tela não muda, porque ele nunca chegou nela.

### O degrau da grade, e a varredura sem depender de memória (D27–D28)

**D27 — o piso do `auto-fill` nunca tinha sido olhado na entrada da
faixa.** Ele era 160px, escolhido em 1024/1440/1920. Medido no Chromium,
com container e capas reais, a largura da **capa**:

| janela | col | capa | | janela | col | capa |
| --- | --- | --- | --- | --- | --- | --- |
| 320 | 2 | 130 | | 768 | 4 | 156 |
| 412 | 2 | 173 | | 1024 | 5 | 151 |
| **559** | 2 | **247** | | 1440 | 6 | 156 |
| **560** | 3 | **149** | | 1920 | 8 | **143** |

A janela cresce um pixel e a capa cai 40%. E, por baixo disso, uma coisa
que ninguém tinha visto: **a 1920 a capa é menor que num telefone de
360** — o comentário do arquivo prometia o contrário.

**O critério "a capa nunca diminui" é inalcançável**, e a medição prova:
toda troca de n para n+1 colunas divide a largura por (n+1)/n. Com o piso
em 160 são **cinco** quedas, não uma. Escolhido **piso 220**: a queda de
559→560 vira −3% e a menor capa da faixa sobe de 143 para 214px. A outra
saída do pedido (duas colunas até 639) foi medida e é *estritamente
pior* — mantém as cinco quedas e acrescenta uma sexta.

O custo é declarado: 1440 vai de 6 para 4 colunas e 1920 de 8 para 5. É
forçado — duas colunas a 560 exigem piso ≥ 167, oito colunas a 1920
exigem piso ≤ 160.

**D28 — a varredura roda sozinha.** `.github/workflows/varredura.yml`,
separado do `ci.yml`: semanal e sob demanda, com o Playwright instalado
só dentro do job (`npm i --no-save`). O `ci.yml` não mudou e o `npm ci`
do app não baixa navegador nenhum. O job fica vermelho se a varredura
relatar caso, e publica achados e casos pulados no resumo e como
artefato.

Três ajustes mínimos no harness: `VARREDURA_URL` e `PLAYWRIGHT_MODULE`
configuráveis (com o valor de hoje como padrão), e **código de saída 1
quando há achado** — sem ele um fluxo de CI passaria verde relatando
defeito, que é o pior dos dois mundos.

### A marca: um ícone e um cabeçalho que eram duas marcas (D29)

Não faz parte do redesenho responsivo — é escolha do dono, feita sobre
uma prancha com quatro ícones e vinte assinaturas. Fica registrado aqui
porque mexe em arquivos que os itens acima também tocam.

**O que havia.** Duas marcas para o mesmo app, uma ao lado da outra na
aba do navegador. O ícone era um "E" de retângulos (que existe desde que
o emoji de livros foi tirado dali, pelo motivo escrito em `icone.svg`), e
o cabeçalho era o nome com uma régua vermelha de 108px embaixo. Nada no
repositório dizia que as duas tinham parentesco, e nenhuma delas dizia do
que o app trata: "E" é a inicial do nome, e a régua era do tamanho que
era.

**O que passou a haver.** As duas desenham a mesma pilha de três livros
deitados, com o do meio mais curto e vermelho:

| | ícone (`icone.svg`) | cabeçalho (`.masthead h1`) |
|---|---|---|
| barra 1 | cheia, creme | a lombada, com o nome dentro |
| barra 2 | curta, vermelha | `.bar-meio`, 88%, recuo 0,09em |
| barra 3 | cheia, creme | `.bar-fim`, 70%, recuo 0,22em |

O que passa de um para o outro é a **contagem** e a **ordem das cores**,
não as larguras. No ícone as três começam na mesma vertical; no
cabeçalho elas **afunilam** — cada livro mais estreito e mais recuado que
o de cima.

Isso foi decidido duas vezes. Na primeira versão as três estavam
alinhadas pela esquerda, copiando o ícone; olhando na tela, o dono pediu
o funil, que é a forma da assinatura original da prancha. Alinhado lia
como três réguas empilhadas, e não como pilha de mesa — livro deitado
sobre livro deitado nunca fica reto. O recuo é muito menor que metade do
que se perde de largura (0,09em contra os ~0,35em que centralizariam a
primeira), então o funil escorre quase todo pela direita e fica ancorado
na esquerda, em vez de virar uma seta. Os recuos começaram no dobro
disto e liam centralizados demais; o que sobrou é o mínimo para o
desenho não virar uma escada.

A regra do `#auth-view` que dava margem automática à régua **saiu** nas
duas versões, por motivos que se somam: hoje ela centralizaria as barras
e apagaria o funil; na versão alinhada ela fazia pior — margem automática
no eixo cruzado de um `stretch` cancela o esticão, e a barra colapsaria
para largura zero sem erro nenhum no console.

**A terceira passada, também pedida na tela.** A caixa do nome nasceu
colada no texto em cima e embaixo, e apertada na altura ela lê como
etiqueta, não como lombada: o respiro vertical foi de 0,06/0,1em para
0,16/0,2em, e o de baixo é maior que o de cima porque a Anton tem quase
toda a mancha acima da linha de base — é o mesmo motivo de a sombra da
marca cair para baixo. Os cantos passaram por duas rodadas: 0,1em →
0,22em (redondo demais) → 0,13em; e as pontas das barras foram de canto
seco a pastilha (`999px`, que fazia a pilha ler como três comprimidos) e
pararam em 0,09em — um terço da altura, que tira a quina sem arredondar
a forma. As tarjas subiram de 0,4em para 0,52em pelo
efeito colateral: numa caixa mais alta, a marca de 0,4em virava um
pontinho perdido no vão.

**A quarta passada: dentro do app, só a lombada.** Uma foto do monitor
(o site em produção, logado) mostrou o que faltava enxergar: as duas
barras já sumiam no celular e no telefone deitado por caberem mal numa
faixa de 56px, mas o problema não era de largura. Com a caixa mais alta,
a pilha inteira custa três objetos de altura no cabeçalho de uma tela que
se abre todo dia, e empurra a primeira obra da estante para fora da
primeira dobra — em qualquer largura.

Então a regra deixou de ser de breakpoint e passou a ser de **contexto**,
escrita uma vez só e fora de qualquer `@media`: no `#app-view`, lombada;
na entrada e na apresentação, a pilha inteira, que é onde o título é o
assunto da tela e há espaço de sobra. Medido: o `h1` do PC vai de 135px
para 88px de altura, e a entrada segue com as três formas (316 e 251px).

Duas asserções novas guardam isso, e a segunda é a que importa: a regra
existe **uma vez só** (três cópias em três breakpoints foi como ela
divergiu da primeira vez) e **não mora dentro de nenhum `@media`** —
conferido por profundidade de chaves, com os comentários removidos antes
da contagem, porque este CSS tem chaves dentro de comentário e sem tirá-las
a conta erra.

O `marca-e-icone.test.js` mudou junto com a decisão, no mesmo commit:
saiu a asserção de proporção fixa (78%) e entraram as duas monotonias —
mais estreita e mais recuada a cada linha — além das cores e da ausência
da margem automática. Não é asserção afrouxada para aceitar regressão: é
teste novo para desenho novo. O que não dá para conferir só a partir do
CSS ficou de fora e virou comentário: o quanto o funil pende para a
esquerda depende da largura da lombada, que só existe em tempo de
desenho.

**A marca escrita virou componente.** Ela aparecia em cinco telas
(cabeçalho, entrada, apresentação e as duas páginas públicas) como cinco
cópias do mesmo `<h1>`. Agora é `components/Marca.jsx`, pelo mesmo motivo
que `nomeDeExibicao` virou helper: cinco cópias de uma marca divergem na
primeira vez que alguém mexer em quatro delas.

**Medido, não estimado.** O ícone foi renderizado a 16, 20, 32 e 48px:
as três barras continuam separadas a 16px, com o vão de 0,64px virando
uma fileira mais escura em vez de sumir. É o limite — abaixo disso a
saída é um segundo arquivo com duas barras, não apertar estas. No
cabeçalho, medido no `vite preview`: 359px de largura no PC com a curta
em 280 (78,0%), e no celular e no telefone deitado as duas barras somem
(a regra que já existia para a régua), sobrando a lombada com o nome —
que continua sendo o desenho inteiro, e não um pedaço dele.

Os quatro PNG (192, 512, maskable e o apple-touch de 180) saíram do mesmo
SVG. O maskable continua sendo o único diferente: fundo sangrando até a
borda e conteúdo a 80%, dentro da zona segura que o launcher do Android
corta.

### O cabeçalho preso, e dois números que descreviam outro elemento (D30)

O dono viu, numa foto do monitor, que ao rolar a página **sobrava um
pedaço do título** no alto. Medido: 8px da caixa da marca, a 800, 1200,
1440 e 1920px.

**A causa.** O `.masthead` do app é `sticky` com `top` negativo: parte
sobe e sai, parte fica. Duas medidas de CSS descreviam esse arranjo, e as
duas descreviam a **altura de outro elemento** — a receita de envelhecer
calado que este documento já registrou três vezes. As duas envelheceram:

| | dizia | media | desde quando |
|---|---|---|---|
| `--mast-acima` (o que sai) | 110px | precisava de 120 | a marca virou a lombada |
| `--mast-faixa` (o que fica) | 113px | 76px | o D21 tirou a linha de contexto |

O segundo é o mais grave e não tinha sido notado por ninguém: o vão de
cima do rail, que soma as duas, reservava **247px para um cabeçalho de
197**.

**O conserto.** `--mast-acima` deixa de ser escrito à mão e passa a ser
derivado: o respiro de cima do cabeçalho, mais a altura da marca, mais
2px. A altura da marca é o tamanho da fonte dela vezes `1.42`, que é a
soma do que a própria `.masthead h1` declara (`line-height` 0.92 +
respiros 0.16 e 0.20 + bordas 0.07×2). Em `em` não dava: fora do `h1`,
`em` resolveria contra a fonte do `:root`. Então é multiplicador, e um
teste refaz a soma a partir do CSS e compara — mexer numa das quatro
declarações sem refazer a conta derruba o teste. Conferido: trocando
1.42 por 1.30, ele cai.

`--mast-faixa` continua um número por contexto (76 no PC, 151 na faixa do
meio), mas agora **medido**, e com um vigia que não depende de ninguém
lembrar.

**O vigia.** A varredura ganhou a pergunta 4, que é a primeira dela a
rolar a página: com a estante rolada, nada da marca pode sobrar na tela,
e a faixa presa tem de medir o que `--mast-faixa` promete. Nenhum teste
de CSS pegou nenhum dos dois defeitos, e não podia — eles conferem o que
o arquivo **diz**, e o arquivo dizia um número errado com todas as
letras. Só medindo o elemento desenhado a conta fecha. Conferido nos dois
sentidos: com os valores antigos injetados, a pergunta 4 acusa as duas
coisas.

**E ela achou um terceiro, no primeiro dia.** No telefone **deitado** o
cabeçalho herdava o corte da faixa do meio — 120px para um cabeçalho de
58 —, então ao rolar ele saía **por completo** da tela, e o aparelho
ficava sem navegação nenhuma presa no alto, ao contrário do telefone em
pé. Era antigo e não tinha relação com a marca nova: com o corte anterior
de 110px o resultado era o mesmo. Deitado agora não sobe nada
(`--mast-acima: 0`), como em pé, e a faixa presa é a altura real da
barra (58px).

O `faixa-do-meio.test.js` mudou junto, e estava certo em cair: o filtro
dele para "a definição do PC" era "toda regra fora de um `max-width`", o
que passou a pegar duas quando entrou um terceiro contexto (o deitado, que
é `max-height`). O conserto foi dizer melhor qual é a do PC, não afrouxar
a contagem — e o teste ganhou os dois casos novos.

### O cabeçalho devolve dois cards de tela (D31)

Depois de uma olhada nas telas reais, o achado que valia mais: no monitor
do dono (1920x1080, com barra de abas e de favoritos), o cabeçalho de
197px deixava **dois cards inteiros** acima da dobra.

Duas linhas: o respiro de cima vai de 30 para 16px, e o teto do tamanho
da marca de 3,9 para 3rem. Medido no `vite preview`, a 1920x1080 com 40
obras: **162px de cabeçalho e quatro cards** acima da dobra. A faixa
presa fica intacta nos mesmos 76px, com BUSCAR e GUIA inteiros.

**Duas propostas foram descartadas por renderização, antes de virar
código:**

*Juntar a marca e a linha do usuário numa linha só.* Cabeçalho de 92px —
mas ao rolar **nada fica preso** (a faixa vai a −28px). É a estrutura de
duas linhas que permite a marca subir e sumir enquanto BUSCAR e GUIA
ficam. Não dá para ter as duas coisas.

*Apertar tudo, inclusive o respiro de baixo e a margem da linha do
usuário.* Cabeçalho de 152px, mas a faixa presa cai para 32px e **os
botões ficam cortados ao meio**. Só se pode encolher o que fica ACIMA do
corte.

**E uma lição sobre o próprio mecanismo.** Ao montar a variante, mudei o
`font-size` do `.masthead h1` direto em vez do token `--txt-marca`: a
faixa presa caiu de 76 para 42px, porque o corte é derivado do token e
continuou achando que a marca tinha 88px. A derivação do D30 funciona,
mas só se a mudança passar pelo token — e isso agora está escrito no
comentário, no lugar onde alguém vai procurar.

O custo aceito: a marca também encolhe na entrada e na apresentação (62 →
48px), onde ela é o assunto da tela. É o preço de haver uma definição só
do tamanho — e é essa definição única que impede o corte de desandar.

### Riscos conhecidos

3. ~~**O que foi visto, e o que não foi.**~~ **Fechada no D22.** As
   quatro telas que faltavam foram fotografadas e olhadas, e uma delas
   trouxe um defeito de contraste que nenhum teste pegava.
4. ~~**A coluna de contexto nunca foi vista.**~~ **Fechada no D22**, a
   1920×1000, com e sem pasta aberta.
5. **A reserva do painel da sessão é 164px** no celular, o que o mantém
   66px mais alto também no Perfil e no Social, onde o `+` não existe.
   Revisto no D23 e **mantido**: a alternativa registrada no
   `PainelFlutuante.jsx` — a reserva depender da seção aberta — faz a
   área útil mudar ao trocar de tela, e um painel que a pessoa arrastou
   para baixo saltaria 66px sozinho ao voltar para a estante. É decisão,
   não pendência.
6. ~~**Dois blocos de tema escuro duplicados.**~~ **Fechada no D23.** A
   duplicação continua (CSS não junta `@media` com seletor de atributo),
   mas agora um teste compara os dois blocos token por token — os ~37
   que podiam divergir em silêncio não podem mais.
7. ~~**`format:check` vermelho.**~~ **Fechada no D23**, e o passo entrou
   no CI para não apodrecer de novo.

---

## 9. SQL

**Não há SQL a executar.** Nenhum arquivo de `supabase/` foi alterado,
nenhuma migração foi criada, e nada em RLS, auth ou schema foi tocado.
`git diff --stat fab0b7a..HEAD -- supabase/` devolve vazio.

---

## 10. Branch e PR

Branch: `claude/redesign-estanty-responsivo-ays76s`, empurrada para
`origin`. **Mesclada na `main` a pedido**, por fast-forward: a `main`
estava exatamente na base do ramo, então os commits entraram como estão,
um por item.

Isso diverge do costume do repositório, que tem 249 PRs em squash (um
commit por PR, com `(#NNN)` no fim). A escolha foi preservar os
trinta e um: cada um é uma decisão com a medição ao lado, e cada um teve
`npm test` verde por si — o que dá `git bisect` item a item. Se preferir
a convenção, dá para refazer como um commit só; a branch continua
apontando para o mesmo lugar.

**Nenhum pull request foi aberto.**

Trinta e um commits — um por item, mais as atualizações deste
documento —, com `npm test` verde em cada um.
