# Estanty — versão React + Vite

> 🌐 **Web — o site que está no ar em estanty.com.br.** Esta pasta é o
> *diretório raiz* do projeto no Cloudflare Pages: cada push na `main`
> constrói daqui e publica. Não renomeie nem mova a pasta sem trocar o
> campo no painel da Cloudflare no mesmo momento. O app nativo fica em
> [`../app-mobile/`](../app-mobile/README.md), o banco em
> [`../supabase/`](../supabase/README.md), e os documentos do site em
> [`../docs/web/`](../docs/README.md).

Migração do app (antes um `index.html` único) para arquitetura modular:
React + Vite + Zustand + camada de serviços + testes com Vitest.

## Rodar

```bash
npm install              # primeira vez
cp .env.example .env     # e preencha com as chaves do seu Supabase
npm run dev              # localhost:3000
npm run test             # testes
npm run build            # gera dist/ para publicar
```

Node 22 — é o que está no `.nvmrc`, e o CI lê a versão de lá. O CI roda,
nesta ordem: `npm audit --omit=dev --audit-level=high`, `npm run lint`,
`npm run format:check`, `npm run typecheck`, `npm run test:coverage`,
`npm run build` e `npm run orcamento` (ver `.github/workflows/ci.yml`).
Rodar a mesma fila na máquina antes de abrir o PR poupa uma volta.

As credenciais vêm de `.env` (que não vai para o git). Sem elas o app sobe,
mas nenhuma requisição chega ao banco — o console diz exatamente o que
falta. Os testes não dependem do `.env`: usam valores de mentira definidos
no `vite.config.js`.

Deploy no Cloudflare Pages: **diretório raiz** `app-react`, **build**
`npm run build`, **saída** `dist`, e as variáveis `VITE_SUPABASE_URL` e
`VITE_SUPABASE_ANON_KEY` em *Settings › Variables and Secrets* — em
Production **e** em Preview, que lá são ambientes separados (o
`.env.example` explica o sintoma de esquecer a segunda). O Vite
embute os valores no momento do build, então trocar uma variável exige um
novo deploy. As opcionais (`VITE_PIX_CHAVE`, `VITE_APOIO_URL`,
`VITE_AMAZON_TAG`) também estão explicadas no `.env.example`: sem elas, o
cartão "Apoiar" e o "Comprar ↗" simplesmente não aparecem.

## Status da migração

| Área | Situação |
|---|---|
| Login, cadastro, recuperar senha | ✅ migrado |
| Sessão e carregamento da estante | ✅ migrado |
| Cabeçalho, abas, busca, filtros, ordenação | ✅ migrado |
| Card completo (status, favorito, +/−, progresso, selos, tags) | ✅ migrado |
| 3 visualizações (lista, grade, compacta) | ✅ migrado |
| Nova obra / editar (com "mais detalhes") | ✅ migrado |
| Excluir com confirmação + Desfazer | ✅ migrado |
| Design completo (CSS espelhado do app atual, dark mode) | ✅ migrado |
| Ícones SVG como componentes | ✅ migrado |
| Amigos (convite por @nick, aceitar/recusar) | ✅ migrado |
| Grupos (criar, listar, sair/excluir) | ✅ migrado |
| Ver estante de amigo (leitura) | ✅ migrado |
| Trilha (comparar capítulos com amigos) | ✅ migrado |
| Chat 1-a-1 e de grupo (tempo real) | ✅ migrado |
| Perfil, @nick, senha, tema, estante pública | ✅ migrado |
| Stats + gráfico semanal | ✅ migrado |
| 44 conquistas (hoje 43 no `lib/conquistas.js`, contadas em 22/10/2026) | ✅ migrado |
| Estante Wrapped | ✅ migrado |
| Roleta (sortear o que ler) | ✅ migrado |
| Backup (exportar/importar) | ✅ migrado |
| Meta semanal | ✅ migrado |
| Busca de capítulos + capa automática | ✅ migrado |
| Fila de sincronização offline | ✅ migrado |
| Cache local das buscas no catálogo | ✅ novo |
| Cache compartilhado de buscas (`midias` + `buscas`) | ✅ novo |
| Importar lista do AniList e do MyAnimeList | ✅ novo |
| Endereço próprio para cada seção, aba e modal (`?secao=`, `?aba=`, `?modal=`) | ✅ novo |
| Atalho "pular para o conteúdo" e foco no `<main>` ao trocar de seção | ✅ novo |
| Aviso de versão nova, sem recarregar por baixo de quem está digitando | ✅ novo |
| Denunciar perfil, obra, mensagem e depoimento (banco pronto, sem painel de moderação) | ✅ novo |

## Estrutura

```
src/
├── main.jsx            entrada
├── App.jsx             decide entre login e app; monta os modais adiados
├── pages/HomePage.jsx  compõe a tela principal e escolhe a seção
├── features/
│   ├── alta/           "For you": busca no catálogo, recomendações, populares
│   ├── auth/           tela de entrada, demonstração, ajuda pública
│   ├── chat/           conversas 1-a-1 e de grupo
│   ├── estante/        lista, toolbar, formulário de obra, pastas, roleta
│   ├── guia/           Guia da Estante
│   ├── onboarding/     "Primeiros passos" da conta nova
│   ├── perfil/         perfil, configurações, depoimentos, backup
│   ├── publica/        estante e lista públicas (`?share=`, `?lista=`)
│   ├── sessao/         sessão de leitura (timer, painel flutuante)
│   ├── social/         amigos, trilha, ranking, feed, denúncia
│   └── stats/          estatísticas
├── components/         Card, Tabs, Masthead, BottomNav, RailNav, Modal, Icons…
├── services/           toda a conversa com o Supabase (`// @ts-check`, fora importers/)
├── store/              useStore.js (Zustand) + uma fatia por área (*Slice.js)
├── hooks/              useAuth, useRota, useSync, useAtualizacao…
├── lib/                lógica pura (rota, fila offline, cache, filtros…) + testes
├── tipos/tabelas.js    `@typedef` das tabelas, para o typecheck
└── styles/index.css    CSS base; quase toda feature tem folha própria

functions/              Pages Functions: _middleware.js + previa.js
plugins/                csp-por-hash.js e apresentacao-no-html.js (no build)
public/                 sw.js, manifest.json, _headers, _redirects, 404.html…
scripts/orcamento.js    a trava de tamanho (`npm run orcamento`)
```

A árvore acima foi refeita em 22/10/2026: a versão anterior ainda
mostrava `social/`, `chat/` e `perfil/` como *placeholder*, do começo da
migração.

**A navegação**, conferida no código em 22/10/2026: cinco destinos —
Estante (id `lib`), For you (id `alta`; o rótulo era "Em alta", e só o
rótulo mudou), Feed (id `feed`, de volta à navegação desde 24/09/2026,
commit d74dee9, mostrando só leituras), Social (abas `amigos`, `trilha` e
`ranking`) e Perfil. A barra de baixo (`components/BottomNav.jsx`) e o
rail do PC (`components/RailNav.jsx`) seguem a mesma ordem; o que o
endereço aceita é o `SECOES` e o `ABAS_SOCIAIS` do `lib/rota.js`.

**As Pages Functions** (`functions/`) rodam na borda da Cloudflare, antes
do HTML ser entregue. O `_middleware.js` só age quando a URL tem
`?share=`: busca o `resumo_publico` e troca as metas `og:` do
`index.html`, para o link colado no WhatsApp ou no Discord mostrar o nome
da estante em vez do cartão genérico. O texto do cartão sai do
`previa.js`, separado para poder ser testado (`lib/previa-do-link.test.js`
e `lib/previa-middleware.test.js`). Qualquer falha devolve a página
original — uma prévia bonita não vale uma estante que não abre.

## Paridade

Tudo da primeira versão (hoje em `legacy/app-atual/`) foi migrado, incluindo
estante pública por link (`?share=`),
tela de nova senha, pastas/coleções, barra de tags, curtidas, importar obra de
amigo e sincronização em tempo real entre dispositivos.

Também migrados: upload de capa por arquivo, capítulo inicial, aviso de
mensagem não lida, convite de amigos ao criar grupo, contador de visualizações
da estante, última atividade dos amigos e persistência de aba/ordem/filtro.

Conferência feita comparando **tabelas, RPCs e chaves de armazenamento** dos
dois apps: todas as tabelas e RPCs da versão antiga já são usadas aqui.

Migrados também: Guia da Estante, dicas rotativas, barra de amigos, nota por
estrelas, capítulo rápido (digitar direto no card), tiles completos na grade,
avatares dos membros nos grupos, esqueleto de carregamento e voltar ao topo.

Os modais também fecham arrastando para baixo no celular, e as anotações do
card expandem ao toque.

**Ainda não trazido:** a **extensão do Chrome**, que não está neste repositório.
O README da raiz lista o que ela usa e o que mudou (resumo: Supabase e
`localStorage` continuam iguais; o HTML da página mudou por completo).

## Velocidade de carregamento

**A tela nunca fica em branco.** O `index.html` já traz o cabeçalho e três
esqueletos de card, com o estilo mínimo embutido — aparece no primeiro
instante, antes de o JavaScript e o CSS terminarem de baixar. O React
substitui isso ao montar.

**O histórico de leituras (6 meses) saiu do caminho crítico.** Ele alimenta a
sequência 🔥 e o mapa de calor; agora vem do cache na hora e a busca real
espera a tela assentar (`requestIdleCallback`).


Três mudanças, da que mais se nota para a que menos:

**1. O app abre com os dados de antes.** Estante, social, perfil e histórico
ficam guardados no aparelho (`lib/cache.js`). Ao abrir, a tela aparece
preenchida na hora e a busca real acontece em segundo plano, atualizando
sozinha. Antes era tela vazia até a rede responder. O cache vale 7 dias, é
separado por conta e é apagado ao sair — nenhum dado de uma conta aparece
para outra.

**2. Fim da cascata de consultas.** As buscas do login eram uma fila em que
cada uma esperava a anterior:

```
antes:  sessão → obras → amizades → nomes → membros → grupos → membros → perfil
agora:  sessão → [obras | amizades + grupos | perfil]  (juntas) → nomes
```

**3. Grupos em 2 consultas em vez de 3.** As duas últimas não dependiam uma
da outra e agora vão juntas.

### A estante grande, sem virtualizar

`estanteService` traz todas as obras e o `Estante.jsx` desenha todos os
itens. O `memo` do Card protege o *re*-desenho, não a montagem inicial nem
o peso do DOM — com algumas centenas de obras, a primeira pintura no
celular sofre.

A saída foram duas propriedades de CSS em `.card`, `.tile` e `.lc-row`:
`content-visibility: auto` + `contain-intrinsic-size`. Nenhum componente
mudou, nenhuma biblioteca entrou, e o agrupamento em pastas e os três
modos continuam iguais.

Medido no Chromium a 390×844, com 500 obras, mediana de 5 carregamentos,
lendo `LayoutDuration` e `RecalcStyleDuration` do próprio navegador:

| modo | layout | estilo |
|---|---|---|
| lista | 218,4 → **28,3 ms** | 128,4 → **24,5 ms** |
| grade | 61,4 → **14,5 ms** | 18,0 → **6,4 ms** |
| compacto | 83,1 → **17,9 ms** | 24,7 → **8,1 ms** |

A lista é a mais pesada porque é o modo padrão e o card é o item mais
alto: 500 deles dão 121 mil pixels de documento. Com o corte, a conta de
layout dela cai para menos de um sétimo.

Por isso a **paginação por `.range()` não entrou**: ela é mudança de
arquitetura (o cache local, a busca e as pastas passariam a ver só um
pedaço da estante), e o passo barato já resolveu.

*Nota de 22/10/2026:* a **leitura** da estante passou a ir em páginas —
`lerPaginas` no `estanteService.js`, cursor pela chave (`id`) com
`limit(500)` e `gt`, até vir uma página vazia. Isso não contradiz o
parágrafo acima: a estante inteira continua chegando ao store, e o que se
pagina é o transporte, não a tela. O que mudou é que um cursor que não
avança agora aborta a carga ("Não foi possível avançar a leitura da
estante.") — foi isso que derrubou a varredura de layout de 19/10/2026,
cujo dublê de rede devolvia as mesmas obras na segunda página.

### O peso tem trava

`npm run orcamento` mede o gzip do build e falha se passar do teto
guardado em `orcamento.json` (até 16/09/2026 a medida era a soma de
`dist/assets/`; ver a nota no fim desta seção). O CI roda isso depois
do build, então um `npm install` distraído não engorda o app em
silêncio.

Medição de 16/08/2026: **275,5 kB** somando os 29 arquivos (gzip nível 9);
teto em 302,7 kB, o valor de hoje + 10%. O número não é o que uma pessoa
baixa — o Cloudflare comprime com os parâmetros dele, e metade dos arquivos
é pedaço adiado que só chega se alguém abrir aquela tela. Ele é uma régua
para comparar dois commits, e é só isso que precisa ser.

Subir o teto é uma linha visível no diff, e o motivo vai no commit que a
sobe.

*Nota de 22/10/2026:* desde 16/09/2026 o teto não cobra mais a soma de
`dist/assets/`, e sim a **entrada** — os `/assets/*.js` e `*.css` que o
`index.html` referencia, que é o que alguém baixa ao abrir o site. A soma
da pasta continua impressa no relatório, sem trava. O porquê está em
`scripts/orcamento.js` e no próprio `orcamento.json`, que guarda o
histórico de cada subida. Medição de 21/10/2026: **entrada em 251,5 kB**
(gzip -9), **teto de 252,0 kB** (`teto_entrada_gzip_bytes: 258000`; o
relatório divide por 1024) — **sobra 0,5 kB**. A próxima coisa que entrar
no caminho de abertura ou vai adiada, ou vem com a subida do teto
justificada no commit.

## Eficiência

Três otimizações medidas (não palpite):

**1. Bundle dividido em pedaços.** Antes o app era um arquivo de 175 kB (gzip)
que o navegador baixava inteiro antes de mostrar qualquer coisa. Agora:

| | antes | depois |
|---|---|---|
| carga inicial | 175 kB | **36 kB** |
| Supabase / React / Motion | no mesmo arquivo | chunks cacheáveis |
| modais raros (Stats, Wrapped, Guia…) | sempre baixados | só ao abrir |

Ao publicar uma atualização, o usuário rebaixa apenas os 36 kB do app — as
bibliotecas continuam em cache.

**2. Cards memoizados.** Marcar capítulo numa obra redesenhava a lista toda.
Agora cada card só redesenha quando a *própria* obra muda. Depende do store
preservar as referências das obras não alteradas, o que está coberto por
testes (`lib/referencias.test.js`) para a otimização não se perder sem aviso.

**3. Cliques no +/− agrupados.** Cada clique fazia uma requisição: avançar 10
capítulos = 10 gravações. Agora espera ~450 ms e grava uma vez com o valor
final (`lib/agrupamento.test.js` prova: 5 cliques → 1 requisição). A tela
continua respondendo na hora; só a gravação é que espera.

O agrupamento tem duas proteções, ambas testadas: a gravação é descarregada
se a página for escondida ou fechada antes do prazo (nada se perde), e
digitar o capítulo direto no card cancela a pendência em vez de ser
sobrescrito por ela.

## Testes

7.727 testes passando e 3 pulados, em 561 arquivos (contagem de
26/11/2026, Node 22; eram 3320 quando esta seção foi escrita), cobrindo
lógica pura (filtros, fila offline, conquistas, meta,
agrupamento de gravações) **e renderização de componentes** — os de render
usam `@testing-library/react` e montam os componentes de verdade, o que pegou
um erro que nenhuma verificação estática tinha achado.

Destaque: `components/__tests__/memo.test.jsx` prova que mexer numa obra não
redesenha as outras. Se alguém remover o `memo` do Card ou quebrar as
referências no store, esses testes falham — o ganho de desempenho não se
perde em silêncio.

### Verificação de tipo nos services

`npm run typecheck` roda o `tsc --noEmit` sobre o JavaScript que já
existe — sem migrar nada para TypeScript, sem o Vite compilar coisa
nenhuma. O `jsconfig.json` tem `checkJs: false` e `strict: true`: só valem
os arquivos que pedem, com `// @ts-check` no topo, e cada um entra verde.
Começou com `estanteService.js`, `perfilService.js` e `socialService.js`;
em 22/10/2026 são 30 arquivos — os 24 de `src/services/` (todos; o
`lib/ts-check-obrigatorio.test.js` impede que um serviço novo nasça sem o
pragma, e `services/importers/` fica de fora de propósito), cinco de
`src/lib/` e o `features/perfil/modulos.js` —, apoiados nos `@typedef` de
`src/tipos/tabelas.js` (uma tabela do Supabase por bloco). O CI roda o
passo depois do lint e do formatador.

**O que a verificação NÃO alcança, e o que cobre esse buraco.** O risco
que o item ataca é o nome de coluna: `.select("cover_url")` errado só
falha em produção. Dar o `Database` genérico ao `createClient` faz o `tsc`
pegar isso — foi testado, e funciona —, mas o analisador de `select()` do
supabase-js é feito de tipos de template literal e desiste por volta da
quinta coluna, passando a acusar coluna legítima. As consultas reais deste
app pedem cinco, seis e doze colunas, e a saída teria sido um `cast` em
cada uma: um buraco exatamente onde o erro se esconderia.

Então o trabalho ficou dividido. O `// @ts-check` cuida da nossa lógica
(nulo, aridade, campo que não existe no `@typedef`), e
`services/colunas-do-banco.test.js` cuida do texto que vai para o banco —
sem limite de tamanho e em **todos** os services, inclusive os que ainda
não têm `@ts-check`. Ele lê cada `from("tabela")` com o `select`/`eq`/
`order` da cadeia e confere nome por nome contra os `@typedef`.

De quebra, ele achou que o `supabase/esquema-atual.sql` estava
desatualizado — retrato de 01/08/2026, sem as colunas e tabelas criadas
depois, e ainda listando `obras.notes` e `perfis.share_id`, que saíram de
lá por vazamento de RLS.

**O retrato foi refeito em 20/08/2026, e deixou de ser escrito à mão.**
`supabase/gerar-esquema-atual.sql` é um `select` de catálogo que devolve
o arquivo inteiro numa célula de texto; a fonte passa a ser o banco, e
não a intenção de quem escreveu as migrações. Reconstruir à mão exigiria
assumir que TODAS foram aplicadas, que é justamente o palpite que o
`conferir.sql` existe para ninguém precisar dar.

Duas coisas que o retrato novo corrigiu, e que mostram o custo de um
retrato velho: o antigo afirmava "zero gatilhos — quem preenche
`obras.updated_at` é o app", e existe um gatilho `obras_updated_at`
chamando `carimbar_updated_at()`. E ele não conhecia `atividades`,
`comentarios`, `seguidores`, `metas`, `colecoes`, `buscas`, `midias`,
`obras_notas` nem `perfis_share`.

### Dependências e vulnerabilidades

O Dependabot (`.github/dependabot.yml`) olha o npm do `app-react` toda
segunda e junta as correções de patch num PR só — sem agrupar, uma semana
comum abre seis PRs de dependência de build, e o que vira ruído ninguém
olha. `minor` e `major` chegavam separados, porque são os que podem
quebrar — até 03/09/2026, quando se mediu que três PRs estavam parados
havia 18 dias porque eram metade de um par e nem instalavam (`ERESOLVE`).
Desde então os pares acoplados chegam juntos, num grupo cada: `react` +
`react-dom`, o `eslint` com os plugins, `vitest` + `@vitest/*` e `vite` +
`@vitejs/*`; o porquê, pacote por pacote, está no próprio
`dependabot.yml`.

O CI roda `npm audit --omit=dev --audit-level=high`, e ele **derruba o
build**. O `--omit=dev` não é para afrouxar: hoje a árvore de
desenvolvimento acusa uma falha do servidor de *dev* do esbuild
(GHSA-67mh-4wv8-2f99, gravidade moderada), que o npm propaga como
"critical" para o Vite e o Vitest só por dependerem dele — e cuja correção
é subir o Vite duas versões maiores. Nada disso chega a um navegador, e uma
trava que grita todo dia por algo que ninguém vai consertar hoje é uma
trava que se aprende a ignorar. O que sobra no passo é o que a pessoa
baixa: `supabase-js`, `react`, `zustand`, `motion` — **zero
vulnerabilidades** hoje, em qualquer nível.

Quando o Vite subir e a árvore de desenvolvimento ficar limpa, o
`--omit=dev` sai. Até lá é o Dependabot que empurra.

*Nota de 21/10/2026:* o Vite subiu (hoje `^8.2.2`, com Vitest `^4.1.11`),
e a árvore de desenvolvimento ainda não está limpa — por outros motivos.
`npm audit --omit=dev` dá **zero**; `npm audit` com as de desenvolvimento
dá 4 *high* e 3 *moderate*, todas de build e teste (o próprio Vite
8.2.0–8.2.2, `undici`, `brace-expansion`, `source-map-js`, `vitest` /
`@vitest/coverage-v8`). O PR #345 do Dependabot (Vite 8.2.2 → 8.3.4,
`@vitejs/plugin-react` 6.1.2) passou no CI em 19/10/2026 e ainda não foi
mergeado. O `--omit=dev` continua no `ci.yml`, e o comentário de lá
ainda fala do esbuild.

### Cobertura

`npm run test:coverage` mede e falha se cair abaixo do piso. Medição de
16/08/2026, com 3320 testes: **91,06% de linhas e instruções, 88,28% de
ramos, 80,34% de funções.** Os pisos no `vite.config.js` são esses números
arredondados para baixo — catraca contra regressão, não meta. Subir é
bem-vindo, e é uma linha visível no diff.

*Nota de 22/10/2026:* os números acima são da régua do Vitest 2. Na
subida para o Vitest 4 o provider v8 passou a contar por AST, que é outra
unidade, e os pisos foram medidos de novo em 03/09/2026: hoje são **87%
de linhas, 86% de instruções, 83% de funções e 81% de ramos**. O
comentário do `vite.config.js` traz a tabela das duas réguas sobre o
mesmo código, e o `lib/catraca-da-cobertura.test.js` quebra se alguém
trocar a major do Vitest sem refazer a medição (`CALIBRADO_PARA_VITEST`).
Parte do que a lista abaixo chama de tarefa futura andou depois: o
`App.jsx` é montado por `App-conta.test.jsx`, `App-form-adiado.test.jsx` e
`App-form-erro.test.jsx`, a `EstantePublica.jsx` ganhou testes em
`features/publica/__tests__/`, e há um E2E de verdade para a fila offline
(`.github/workflows/e2e-fila.yml`, com `docs/web/telas/e2e-fila.mjs`).

`src/tipos/tabelas.js` ficou de fora da conta, junto com o `main.jsx`. São
230 linhas de `@typedef` e **uma** de código (`export {}`) — o cabeçalho dele
já dizia "ele não roda". O v8 contava as 230 como não executadas, e elas
sozinhas derrubavam o total de 90,98% para 89,99%, com o CI vermelho por um
arquivo que não tem o que testar. Nenhum teste consertaria isso: importar o
arquivo cobre a linha do `export` e deixa as outras 230 exatamente como
estão. Quem guarda esse arquivo é o `npm run typecheck`, e os nomes de coluna
que ele declara são guardados pelo `colunas-do-banco.test.js`.

A primeira surpresa foi ao contrário do esperado: os dois maiores arquivos
do app, `store/estanteSlice.js` e `features/estante/ObraForm.jsx`, estão em
91,6% e 93,8%. O vazio não está no que é grande — está no que ninguém monta.

As três áreas mais descobertas, e o que fazer com cada uma:

1. **`services/socialService.js` — 52,3% (134 linhas sem cobrir).** É o maior
   buraco isolado do app, e o pior lugar para ter um: nome de coluna errado
   num `.select()` só falha em produção. **Tarefa futura**, e é exatamente o
   que o M2 (`// @ts-check` nos services) e o M4 (um E2E de verdade) existem
   para atacar.
2. **Os modais que nenhum teste monta — 339 linhas juntas.**
   `AvatarCropModal.jsx` (2,5%), `EstantePublica.jsx` (0%), `RoletaModal.jsx`
   (0%) e `RecomendarModal.jsx` (0%). É também o que puxa a linha de
   *funções* para baixo das outras três: um componente que ninguém monta
   conta zero função e uma linha só de import. O corte é por custo: o do
   avatar depende de `<canvas>` e de gesto de arrastar, que o jsdom não tem.
   Os outros três são **tarefa futura** e baratos — montar e conferir o que
   aparece.
3. **`App.jsx` — 0% (115 linhas).** Nada renderiza a raiz: ela é a ligação
   dos hooks com os modais adiados, e testá-la com dublê provaria pouco.
   **Dívida aceita** até o M4 — é justamente o que um E2E cobre de graça,
   porque ele abre o app de verdade.

### O `index.css` foi quebrado por feature

Mesmo padrão do `perfil.css`, uma folha por commit, medindo cada uma no
`npm run build`:

| passo | folha | CSS inicial | pedaço próprio |
|---|---|---|---|
| — | *(ponto de partida)* | 107,58 kB (20,62 gzip) | — |
| 1 | `features/social/social.css` | 99,11 kB (19,30 gzip) | 8,51 kB (2,08) |
| 2 | `features/estante/estante.css` | **99,44 kB (19,36 gzip)** | — |
| 3 | `features/stats/stats.css` | 98,01 kB (19,12 gzip) | 1,46 kB (0,58) |
| 3 | `features/estante/roleta.css` | 97,40 kB (19,02 gzip) | 0,61 kB (0,35) |
| 3 | `features/estante/historico.css` | **96,03 kB (18,79 gzip)** | 1,38 kB (0,53) |

De 107,58 para 96,03 kB, e de 20,62 para 18,79 comprimido: **8,9% do CSS que
todo mundo baixava saiu do caminho crítico.**

**O social é o maior desconto porque não é uma tela, são oito portas
adiadas** — a seção social, a estante e o perfil de um amigo, e os modais de
comentários, novo post, repostar, recomendar e ranking. Quem nunca abre
nenhuma delas nunca baixa nada disso.

**O passo 2 é o único que subiu, e era o esperado.** A estante é a seção de
entrada e não é adiada: a folha viaja no mesmo pedaço, ninguém baixa um byte
a menos, e os 0,33 kB a mais são do minificador, que deixou de juntar regras
vizinhas onde o corte passou. O que se ganha ali é achar as 158 regras da
estante em 767 linhas em vez de no meio de seis mil. O número está no
cabeçalho da folha, para quem um dia quiser desfazer.

**O guia e a legenda não ganharam folha**, e não é esquecimento: nenhum dos
dois tem regra exclusiva — desenham com classes do app inteiro (`.modal`,
`.chip`, os selos de status). Folha própria para eles seria arquivo vazio
com cabeçalho.

Em todas as folhas foram só as regras cujas classes não aparecem em nenhum
componente de fora. As que dividem seletor com outra feature (`.card`,
`.chip`, `.avatar`…) ficaram no `index.css`: movê-las deixaria a estante sem
estilo até alguém abrir o social. `styles/__tests__/css-do-social.test.js`,
`css-da-estante.test.js` e `css-dos-modais.test.js` guardam a fronteira nos
dois sentidos.

#### A ordem das folhas, que estava invertida

`import` é avaliado na ordem em que aparece, e o Rollup emite o CSS de um
pedaço nessa mesma ordem. Com o `import "./styles/index.css"` embaixo do
`import App`, a `estante.css` era escrita **antes** da folha base — medido no
build: `.sugestoes` na posição 0, `:root` na 14922. Em empate de
especificidade quem vem depois vence, então o `index.css` passava a ganhar de
uma regra de feature que deveria ganhar dele.

As folhas adiadas nunca tiveram esse problema: chegam ao `<head>` quando o
pedaço carrega, sempre depois. A linha subiu para o topo do `main.jsx`, e a
folha ansiosa ganhou a mesma ordem.

#### Como o recorte foi conferido

Um recorte automático anterior comeu caracteres das regras vizinhas
(`.rank-medalha.pos-1` virou `ank-medalha.pos-1`): o CSS continuava válido,
a suíte passava, o build não reclamava, e o defeito só apareceria na tela.
Por isso cada passo só escreveu depois de provar três coisas — e as três
abortaram o recorte de verdade durante o trabalho:

1. o conjunto de regras (seletor + corpo, comentários fora) das duas folhas é
   idêntico ao da folha original;
2. nenhum recorte encosta em outro;
3. nenhuma regra que ficou disputa propriedade, com especificidade igual ou
   maior, com uma regra que migrou.

Duas conferências independentes fecharam a conta: o diff do `index.css` no
passo 2 é 765 linhas removidas e **nenhuma alterada**, e as declarações
`(contexto, seletor, propriedade, valor)` do CSS que o build **entrega**
somam 5189 antes e 5189 depois — zero perdidas, zero novas.

## Refino do CSS

O CSS foi espelhado do app antigo e ganhou regras avulsas conforme os
componentes React nasceram. Nesta passada:

- **Conflito de animação nos modais (corrigido):** o CSS animava `.overlay` e
  `.modal` (inclusive o "subir de baixo" no celular) *e* o Motion animava os
  mesmos elementos. As duas competiam pelo `transform`, causando salto na
  abertura. Agora o Motion é o único responsável pela animação dos modais.
- **Bordas que nunca apareciam (corrigido):** `.tagchip` define `border: none`,
  então `border-style: dashed` nos chips de filtro não renderizava nada. Os
  três chips afetados agora declaram a largura da borda.
- **Regras fora de ordem (corrigido):** as adições estavam *depois* das media
  queries, onde nenhum override de celular as alcançaria. Movidas para as
  seções corretas.
- **`.wrapped-modal` sem estilo (adicionado):** a retrospectiva rola na
  horizontal e agora tem largura própria, maior que o modal padrão.

Os chips de filtro derivam dos tokens existentes (`--social` para o
alternador ⋂/⋃, `--red` para limpar), em vez de valores avulsos.

**Não removido de propósito:** há ~40 classes órfãs de recursos que ficaram no
app antigo (sidebar social de desktop, tooltips ⓘ). Somam 3% do arquivo — não
compensa o risco de apagar.

## Denúncias

O que existe hoje: um "⋯" no perfil do amigo, em cada card da estante dele
e em cada mensagem que não é sua. O modal pede um dos oito motivos,
detalhes opcionais, e pronto — não há painel de moderação, de propósito.
A fila se lê pelo editor SQL do painel, e o `supabase/denuncias.sql` traz
as consultas prontas no rodapé.

**Toda escrita passa por função do banco.** A tabela não tem política de
INSERT: um insert direto teria de confiar no `denunciante_id` que o
navegador mandasse, e a chave `anon` é pública por natureza. Com a
escrita só pela `denunciar()`, o autor é o `auth.uid()` do token, e não
existe caminho em que o cliente escolha quem denunciou. O
`denunciaService` tem um teste que falha se alguém acrescentar o campo
"por conveniência".

**A visibilidade é reimplementada dentro da função, e é de propósito.**
Ela roda como dono, então a RLS do chamador não vale lá dentro — um
`select from obras` enxerga tudo. Cada tipo tem a condição escrita à mão,
espelhando a política daquela tabela; onde difere, é a mais estreita.
Regra estreita demais deixa alguém sem conseguir denunciar o que vê;
larga demais transforma a função num oráculo de existência ("mande ids ao
acaso e veja quais são aceitos"). Pelo mesmo motivo, "não existe" e
"existe mas você não vê" devolvem a MESMA mensagem.

**O denunciado não descobre nada.** Não há política de SELECT que alcance
o alvo: quem lê uma denúncia é quem a fez e o editor SQL do painel. Não
há consulta que diga que ela existe, nem quantas são.

**O que se copia do alvo:** o dono e um rótulo curto (nome do perfil,
título da obra, nome do grupo), para a denúncia sobreviver ao conteúdo
apagado. O texto do alvo **não** é copiado, e a diferença importa mais no
chat — levar a mensagem para uma tabela que o dono da conversa não
controla seria vazamento. Para analisar, o id basta.

**Três alvos e não seis.** O brief pedia perfil, publicação, comentário,
resenha, obra compartilhada e mensagem. Publicação e comentário vivem no
Feed, que está **desligado** (ver o `uiSlice`); e a resenha só aparece
dentro do `FeedCard` e do próprio Histórico — ou seja, no Feed ou no seu
próprio conteúdo. Os três que sobram são os que alguém consegue alcançar
hoje. O banco já aceita `publicacao` e `comentario` no `check`, então o
dia em que o Feed voltar é a lista do app que cresce, sem migração.

*Nota de 22/10/2026:* o Feed voltou à navegação em 24/09/2026 (commit
d74dee9), mas só com leituras — `iniciou`, `releu` e `finalizou`
(`TIPOS_DO_FEED` no `lib/feed.js`); post livre, repost e resenha não
aparecem nele. Curtir e comentar ficaram, e o comentário tem tela de novo
(`ComentariosModal`), mas `comentario` ainda não é denunciável. A lista do
app (`TIPOS` no `lib/denuncias.js`) é `perfil`, `obra`, `mensagem`,
`mensagem_grupo` e `depoimento` — este último entrou com os depoimentos,
com botão ao lado de cada um no perfil. O comentário em cima dessa lista
ainda diz que o Feed está desligado.

**Provado num PostgreSQL 16**, com o esquema real carregado e um
`auth.uid()` de mentira igual ao do Supabase: 31 casos, entre eles
denunciar o próprio conteúdo, alvo de estranho, mensagem de conversa
alheia, mensagem de grupo sem ser membro, duplicada pendente, o limite de
dez por hora, o visitante sem alcançar a função, e cancelar a denúncia de
outra pessoa. O arquivo é idempotente — rodar de novo não perde linha.

## Correções recentes

- **Publicar com a aba aberta quebrava os modais adiados:** era o defeito
  que acontecia **a cada deploy**, e o mais difícil de relatar — quem
  passava por ele via um modal que simplesmente não abria.

  Quase tudo aqui é adiado: treze pedaços no `App.jsx` e quatro na
  `HomePage.jsx`. O nome do arquivo de cada pedaço é decidido no build que
  gerou o `index.html` **daquela aba**. Depois de um deploy, esse nome já
  não existe: a hospedagem devolve o `index.html` no lugar (a regra `/*
  /index.html 200`, que está certa), o `import()` recebe HTML em vez de
  JavaScript e rejeita. O `ErrorBoundary` segurava a tela, o modal não
  abria, e nada explicava. Recarregar resolvia, e não havia como
  adivinhar isso.

  O salva-vidas do `index.html` não alcançava este caso: ele escuta o
  `error` do `<script type="module">` principal, que é o caminho de quem
  **chega** com a página velha. Aqui a página montou, funcionou, e só
  falhou ao pedir um pedaço — depois de aquele ouvinte ter deixado de
  importar.

  `lib/adiado.js` envolve o `import()`: falhou, espera 400 ms e tenta de
  novo; falhou de novo, recarrega. São duas tentativas porque a primeira
  falha não distingue "o arquivo sumiu" de "a rede piscou", e as curas
  são opostas — rede pede paciência, arquivo sumido pede recarga. A
  recarga é uma por sessão, pela mesma razão do `primeiraVezQue()` do
  `index.html`: se a causa for outra, viraria laço de recarga na cara de
  quem já está sem conseguir abrir a tela.

  Junto veio o caso silencioso, que é o mais comum: a versão nova baixa
  em segundo plano e a aba continua na velha, sem nada dizer.
  `hooks/useAtualizacao.js` avisa com um toast que **não some sozinho** e
  oferece o botão — recarregar por baixo de quem está no meio de uma
  resenha perderia o texto. O `skipWaiting()` do `sw.js` ficou, e o
  motivo está escrito lá.

  *Nota de 22/10/2026:* os pedaços adiados cresceram — são 21 `lazy()` no
  `App.jsx` e 7 na `HomePage.jsx`. E a hospedagem não devolve mais o
  `index.html` para um arquivo sumido: a linha `/assets/*  /404.html  404`
  do `public/_redirects` responde 404 de verdade. Medido em 21–22/10/2026,
  a Cloudflare Pages também ignora o curinga `/* /index.html 200` quando
  existe `404.html` — `/lib`, `/perfil` e qualquer caminho que não seja
  arquivo dão 404. Não afeta ninguém, porque o app só usa query string em
  `/` (`?secao=`, `?share=`, `?lista=`). (*Nota de 05/12/2026:* passou a
  afetar com o perfil pelo endereço, `estanty.com.br/<nick>`, que abriu
  "Não encontrado" no ar. O curinga agora mora na `rotaDoApp` do
  `functions/_middleware.js`, que troca esse 404 pelo `index.html`;
  `/assets/` que sumiu continua 404.) O `lib/adiado.js` continua
  valendo: o `import()` falha do mesmo jeito, só que com 404 em vez de
  HTML.

- **Reabrir o app com sessão de leitura avisava que a obra tinha sumido:**
  a sessão é restaurada no import do módulo; a estante chega depois, por
  efeito (`obras: []`, `carregando: true`). Entre os dois instantes o
  componente não achava a obra, e "não achei" tinha um significado só:
  apagada. O resultado aparecia em **toda** reabertura — *"A obra desta
  sessão não está mais na estante"*, com "Encerrar sessão" como ação
  principal. O aviso agora espera a estante responder.

  O teste do caso aprovava o defeito: ele fazia `setState({ obras: [] })`
  sem nunca setar `carregando`, ou seja, num estado indistinguível do da
  abertura do app. Passou a dizer o que queria dizer, e ganhou o par que
  faltava.

  Junto, a guarda que impede a sessão de uma conta aparecer para outra
  ganhou teste (não tinha nenhum) e fechou um furo: ela exigia
  `usuarioId` verdadeiro, então sessão gravada sem dono atravessava a
  troca de conta inteira. A chave da sessão é `estante:sessao-leitura:v1`
  e o `logout()` não a alcança — ele limpa o prefixo `cache:` e as
  chaves de progresso.

- **O seletor PT/EN prometia inglês e entregava meio app:** `lib/i18n.js`
  cobre só a navegação global — nove rótulos. Quem escolhia inglês (ou só
  tinha o navegador em inglês, que era o caso comum, porque ninguém
  precisava pedir) via o menu em inglês e a estante, o perfil, o social, os
  avisos, o guia e as conquistas em português. Isso é pior que não ter
  tradução: uma tela só em português é coerente, uma tela meio traduzida
  parece quebrada.

  O botão saiu do cabeçalho e o idioma deixou de sair do navegador. O
  dicionário, o `traduzir()` e as chamadas das três barras continuam onde
  estavam — o que saiu foi o **caminho**, como no Feed e no Quadro, e
  religar é devolver o botão. Falta, para isso valer a pena: interpolação
  ("faltam 12 capítulos" não cabe num dicionário de texto fixo), plural, e
  uma passada por cada string visível — vários dias, e é a parte que não dá
  para fazer pela metade.

  Junto, e isso vale sozinho: o `<html lang>` passa a **acompanhar** o
  idioma. Ele era `pt-BR` fixo, então quem punha a navegação em inglês
  ouvia "Shelf", "Profile" e "Guide" com fonética portuguesa — justamente
  para quem o atributo existe.

  *Nota de 22/10/2026:* dos dois exemplos, o Feed voltou à navegação em
  24/09/2026; o Quadro continua fora, e o `Kanban.jsx` nem está mais em
  `src/`. O seletor de idioma segue desligado (`IDIOMA_PADRAO = "pt"` no
  `lib/i18n.js`), e o dicionário tem hoje 18 entradas.

- **O Voltar do Android fechava o app em vez de fechar o modal:** seção, aba
  social e todas as camadas por cima viviam só no Zustand, e não havia um
  `pushState` no projeto inteiro — então, no PWA instalado, o botão que o
  sistema todo ensinou a apertar tirava a pessoa de onde ela estava. Agora
  abrir uma camada empilha uma entrada e o Voltar a fecha; fechar pelo X
  desempilha, para o histórico não crescer de um lado só. Junto vieram duas
  consequências: recarregar volta para onde se estava (e não sempre para a
  estante), e "a trilha" ou "as estatísticas" passam a ter link.

  Sem roteador: são duas funções puras em `lib/rota.js` (a gramática do
  endereço) e um hook em `hooks/useRota.js` (a ponte com o `history`), que
  assina a loja em vez de espalhar `pushState` pelas trinta ações que mexem
  na tela. `?share=` e `?lista=` continuam intocados — enquanto um deles
  está na URL, a camada inteira fica desligada.

- **Busca de capítulos errava a obra em mangás ainda lançando:** a escolha
  entre os resultados priorizava quem tivesse `lastChapter` preenchido — mas
  obras em lançamento nunca têm esse campo, então o app pulava a obra certa
  (a mais relevante, na posição 0) e pegava outra qualquer que por acaso já
  estivesse completa. Agora usa sempre o resultado mais relevante, que é
  como a própria API já ordena.
- **Botão de status selecionado ficava invisível:** o chip de status
  (Lendo/Começar/Finalizado) não recebia a classe `c-lendo`/`c-comecar`/
  `c-finalizado` que o CSS precisa para colorir o fundo — o selecionado
  ficava com texto branco sobre fundo claro, ilegível.

- **Trocar de conta mostrava a estante da conta anterior:** ao sair e entrar
  com outro login, as obras, amigos, grupos e perfil de quem saiu ficavam na
  tela até a rede responder pela conta nova. Quem pegasse o aparelho veria
  dados alheios por alguns instantes. Agora a troca de usuário limpa o estado
  na hora — e só quando o `id` realmente muda, para a renovação de token não
  apagar nada.
- **A fila offline sobrevivia ao logout:** alterações pendentes de uma conta
  podiam ser enviadas na conta seguinte. Sair agora envia a fila antes; se
  estiver sem internet, avisa e não deixa sair, em vez de descartar o que
  você fez. Depois a fila passou a ser **de uma conta**, e não do
  aparelho (`sync:fila:<id>`, ver `lib/fila.js`): sessão expirada, token
  que não renova e login de outra aba não passam pelo "Sair", e por ali o
  que a conta A escreveu sem rede ainda saía com as credenciais de B
  (`lib/fila-por-conta.test.js` guarda isso).

- **Renovação de token recarregava o app inteiro:** o Supabase renova a sessão
  de hora em hora e entrega um objeto `user` novo a cada evento. Como os
  efeitos dependiam do objeto (e não do `id`), a cada renovação a estante era
  recarregada e os canais de tempo real eram derrubados e recriados — sem
  nada ter mudado. Agora tudo depende do `user?.id`; trocar de conta continua
  recarregando, como deve.

- **Importar backup ia obra por obra:** um arquivo com 100 obras eram 100
  inserções em fila. Agora vai em blocos de 10, e uma que falhe não derruba
  a importação inteira.

### Uma otimização que foi desfeita

Cheguei a agrupar as gravações do cache (esperar 400 ms e gravar uma vez).
Depois medi: com 12 obras o custo é **0,04 ms por clique**; com 200, 0,2 ms.
O agrupamento resolvia um problema inexistente e, em troca, criava um risco
real — a última alteração podia se perder ao fechar o app. Foi revertido, e o
`lib/cache.js` voltou a ter 54 linhas.

- **Quatro caminhos escapavam do cache:** sincronizar a fila offline, importar
  obra de amigo, desfazer uma exclusão e mudanças vindas de outro aparelho
  atualizavam a tela mas não o cache — o app reabriria com dados velhos. O
  mais grave era a sincronização: os ids temporários viravam reais sem que o
  cache soubesse. Tudo passa por `definirObras` agora.
- **Gravações em lote iam em fila:** marcar 10 obras eram 10 esperas seguidas.
  Agora vão juntas — medido, 10× mais rápido. Vale para ação em lote,
  arquivar em lote e a atualização após conferir novidades.
- **Esqueleto podia ficar girando para sempre:** se o JavaScript não
  carregasse (rede ruim, bloqueador), a pessoa ficava olhando os blocos
  animados sem resposta. Após 12 s aparece um aviso com botão de recarregar.
  (Hoje a rede de segurança espera 20 s: o evento `error` do script cobre
  o caso rápido, e o prazo não pode disparar em cima de conexão lenta —
  ver o `index.html`.)

- **O cache ficava parado no momento do carregamento:** marcar capítulos e
  reabrir o app mostrava os números antigos até a rede responder. Agora toda
  mudança na estante atualiza o cache junto (`definirObras`).
- **Obras criadas offline não podem entrar no cache:** elas ainda têm id
  temporário e apareceriam duplicadas depois de sincronizar — uma com o id
  temporário, outra com o id real. O cache filtra essas.

- **Amigos só carregavam ao abrir a aba Social:** até você entrar lá, o app
  se comportava como se não houvesse nenhum — o botão Recomendar recusava,
  o ranking vinha vazio e os contadores mostravam 0. O social passou a ser
  carregado junto com a estante, no login (com uma janela de 30 s para não
  repetir a busca quando a aba abre em seguida).
- **Densidade no celular:** cada card ocupava quase uma tela inteira. Card,
  capa, selos e botões de ação ficaram mais compactos, e o menu `⋯` virou
  uma linha de chips em vez de blocos empilhados — cabe bem mais obra por tela
  sem apertar os alvos de toque.
- **Botão + cobria o último item da lista:** as listas ganharam espaço no fim.
- **Chips da barra de amigos com espaço vazio:** o ícone de chat não tinha
  tamanho definido dentro do chip.

Uma varredura procurando os **mesmos padrões** dos bugs relatados no celular
(API do navegador sem proteção; controles demais numa linha) encontrou:

- **Copiar o link da estante mentia:** `navigator.clipboard.writeText` rejeita
  quando o navegador nega, mas o app avisava "Link copiado!" de qualquer jeito
  e deixava a promessa solta. Agora tenta um caminho alternativo e só confirma
  se copiou de verdade.
- **Exportar backup podia falhar em silêncio:** o download não tinha proteção
  nem aviso. Agora avisa se o navegador bloquear.
- **Barra de ferramentas com 8 controles:** virava três linhas embaralhadas no
  celular. Ficaram à mão visualização, novidades, tipo e ordenação; o resto foi
  para um menu `⋯ Mais`.
- **Nomes longos estouravam o layout:** sete elementos que exibem texto seu
  (obra, grupo, pessoa) não tinham proteção contra palavras grandes.
- **Menu na camada errada:** aparecia junto dos modais em vez de acima da
  barra.

As APIs de navegador ficaram centralizadas em `lib/navegador.js`, que nunca
lança — foi a origem da tela preta no chat.

- **Tela preta ao abrir o chat (crítico):** rolar até a última mensagem
  chamava `scrollIntoView` sem proteção; quando falhava, o erro derrubava o
  app inteiro e sobrava uma tela vazia sem saída. A rolagem virou opcional
  **e** o app ganhou `ErrorBoundary`: agora um erro fica contido no
  componente, com botão de voltar, em vez de apagar tudo.
- **Botão + do capítulo sumia no celular:** eram 5 ícones e 2 steppers numa
  linha só, e o `+` era empurrado para fora da tela. O card ficou com os
  controles essenciais; histórico, recomendar e arquivar foram para um
  menu `⋯`.
- **Barra de seleção cobria os cards e o botão +:** no celular ela agora fica
  fixa acima da navegação, e o `+` some enquanto há obras marcadas.
- **Arquivo vazio dizia "Estante vazia":** a mensagem sugeria adicionar obras
  quando você estava olhando o arquivo. Agora tem texto próprio.
- **Barra de ferramentas da estante aparecia na aba Social:** ficava poluído e
  sem função ali. Passa a aparecer só na estante.

- **Segurar o botão + selecionava a obra:** o gesto de segurar valia em
  qualquer ponto do card, então um clique demorado num controle interno
  entrava em modo de seleção. Agora o gesto ignora botões, links e campos.
- **O gesto de segurar se anulava sozinho:** ao soltar o dedo, o clique que
  o navegador dispara em seguida desmarcava o que o próprio gesto tinha
  acabado de marcar — resultado prático: nada acontecia.
- **Controles ativos durante a seleção:** com obras marcadas, tocar num card
  podia alterar capítulo ou favoritar sem querer. No modo de seleção o clique
  é interceptado e vira apenas marcar/desmarcar.

- **Seleção múltipla estava inacessível:** o card só entrava em modo de
  seleção se já houvesse algo selecionado — não havia como marcar o primeiro.
  Agora entra segurando o card (celular) ou pelo botão ☑️ Selecionar.
- **Arquivar não valia fora da estante:** a obra sumia da lista, mas continuava
  aparecendo no Kanban, na roleta, nas estatísticas, no Wrapped e na trilha.
  Resolvido com o hook `useObrasAtivas`, usado por todas essas telas.
- **Regressão de desempenho evitada:** a primeira versão do filtro de
  arquivadas criava um array novo a cada renderização, o que invalidaria os
  `useMemo` e desligaria a memoização dos cards. Virou hook memoizado, com
  teste de estabilidade de referência.
- **Nome duplicado no store:** `alternarArquivo` era ao mesmo tempo a ação do
  store e a função importada da lib. Funcionava por escopo, mas quebraria
  em qualquer refatoração — o import agora é `calcularTagsArquivo`.

- **`matchMedia` podia derrubar um modal:** as três consultas de mídia
  (celular, menos movimento, tema escuro) chamavam `window.matchMedia`
  diretamente, e o `Modal` faz isso durante a renderização — um ambiente sem
  essa API impedia o modal de abrir. Centralizadas em `lib/media.js`, que
  nunca lança e cai no padrão.

- **Teste de filtros era instável:** as obras de exemplo usavam `new Date()`,
  então caíam em milissegundos diferentes e a ordem por "recentes" variava
  entre execuções — a suíte falhava de forma intermitente sem que houvesse
  bug no app. Fixture agora usa datas fixas e distintas.
- **Gravação de capítulo desperdiçada ao excluir:** clicar no `+` e excluir a
  obra em seguida ainda gastava uma requisição atualizando algo que seria
  apagado. A exclusão agora descarta a pendência.

- **Faltava o redirect de SPA (`public/_redirects`):** sem ele, abrir
  um link `?share=` direto ou recarregar a página daria 404 em produção — logo,
  a estante pública não abriria para quem recebesse o link. Corrigido.
  (*Nota de 22/10/2026:* medido em produção, a Cloudflare Pages ignora
  esse curinga porque existe `404.html`; e o `?share=` nunca dependeu
  dele, já que é query string em `/`. Ver a nota do item "Publicar com a
  aba aberta", no começo de "Correções recentes". O comentário do
  `_redirects` que fala em `/lista/...` não corresponde ao que acontece.)
- **Service worker podia falhar em vez de degradar:** ao ficar offline sem o
  recurso em cache, retornava `undefined` (erro de rede). Agora sempre devolve
  uma resposta válida, com fallback para a raiz em navegação. Versão do cache
  subiu para `v2` (limpa o antigo no deploy). Em 22/10/2026 ela está em
  `estanty-v5`.
- **Estante pública podia atualizar após sair da tela:** o carregamento por
  link agora aborta se você fechar ou trocar de `?share=` no meio (flag `vivo`
  no efeito), evitando erro de estado no React.
- **Botão "Confirmar?" de exclusão ficava preso ao navegar:** pedir a exclusão,
  trocar de aba e voltar deixava a obra marcada. Agora troca de aba/seção/pasta
  ou abrir estante de amigo cancela a confirmação pendente.
- **Chat de grupo duplicava a própria mensagem:** a mensagem enviada voltava
  pelo realtime com o id do banco e não batia com a versão otimista (id
  temporário), aparecendo duas vezes. Agora a lógica de reconciliação
  (`lib/chatMsgs.js`, com testes) troca a otimista pela oficial.

## Além do app atual

**Histórico por obra.** O botão 🕐 no card abre a linha do tempo daquela obra:
capítulos por mês, períodos de leitura, seu ritmo e a previsão de quando você
alcança o último capítulo. Vem da tabela `leituras`, que guardava esses dados
desde sempre sem que nada os mostrasse.

**Sugestões ao criar obra.** Digitando 3 letras, o formulário busca opções com
capa, ano e total de capítulos — escolher preenche tudo de uma vez.

**Seleção múltipla e arquivo.** Marcar várias obras e mudar status, favoritar
ou arquivar em lote. Arquivar usa uma tag reservada (`_arquivada`), escondida
da interface, então **não precisou de coluna nova no banco**.

**Ranking entre amigos.** Comparação por capítulos acumulados nas estantes.
Usa as estantes (legíveis entre amigos) e não a tabela de leituras, que é
privada de cada pessoa.

**Avisos de capítulo novo.** Ative no Perfil. O app confere uma vez por dia
enquanto aberto e mostra a notificação do sistema. Para receber com o app
**fechado**, veja `supabase/README-push.md` — em 21–22/10/2026 a Edge
Function `avisar-capitulos` está no repositório, mas **não** publicada no
projeto do Supabase, então esse caminho ainda não está no ar.


**Aviso de capítulo novo.** O botão 🔎 Novidades confere nas APIs se saíram
capítulos dos mangás em leitura e marca as obras com 🆕. Guarda o total
conhecido de cada obra, então "3 novos" quer dizer *desde a última conferida*,
não "faltam 3 para você". Ler a obra limpa o aviso.

**Sequência de leitura 🔥 e mapa de calor.** Dias seguidos lendo, com recorde,
e um mapa dos últimos 6 meses nas estatísticas. Calculados a partir da tabela
`leituras` que já existia — nenhuma coluna nova no banco.

**Quadro Kanban.** Quarta visualização: colunas Começar / Lendo / Finalizado
com cartões arrastáveis (arrastar entre colunas muda o status). No celular as
colunas rolam na horizontal. *Saiu depois:* hoje são três modos (`VIEWS`
no `uiSlice.js`: lista, grade e compacto), e quem tinha "kanban" guardado
no aparelho cai na lista; o porquê está no comentário de `VIEWS`.

**Recomendar obra no chat.** Botão no card envia a obra — com sua nota e o
link — direto na conversa com o amigo escolhido.

**Roleta inteligente.** O sorteio agora tem peso: favoritas, nota alta, obras
atrasadas e paradas há tempo aparecem mais; obras em hiato aparecem menos. O
modal explica por que aquela obra foi escolhida.

**Conquistas com progresso.** As bloqueadas mostram barra e "37/50". O alvo
era lido do próprio código do teste da conquista — e isso quebrou em
produção: o build minifica o texto da função, a leitura parou de bater e a
barra sumiu de todas as conquistas, enquanto o `npm run dev` e os testes
seguiam funcionando. Hoje o campo e o alvo são anotados à mão ao lado de
cada `test` (`progressoCampo` e `progressoAlvo` no `lib/conquistas.js`).


**Animações (biblioteca Motion).** Os modais entram e saem com transição
(no celular, sobem de baixo como bottom sheet e fecham ao arrastar), e os
cards deslizam para a nova posição quando você filtra ou reordena. Respeita
quem pediu menos animação no sistema. Todos os modais usam um componente
único (`components/Modal.jsx`), em vez de repetir a lógica de ESC/clique
fora/arraste em cada um.

Este app também tem uma funcionalidade que a versão antiga não tinha:
**filtros combinados** — várias tags ao mesmo tempo (modo "todas" ⋂ ou
"qualquer uma" ⋃), cruzando com tipo de mídia, aba e nota mínima.
A lógica fica em `lib/filtros.js` como função pura, coberta por 12 testes
(15 em 22/10/2026).

### Como a paridade foi conferida

Quatro comparações automáticas entre os dois apps:
1. tabelas e RPCs do Supabase usados;
2. chaves de `localStorage`;
3. classes de CSS presentes na interface;
4. ações (`data-action`) e eventos globais.



### Os cabeçalhos de segurança, e a CSP sem `'unsafe-inline'`

`public/_headers` é lido pela Cloudflare na borda e vale para todo arquivo
servido. Quem protege os DADOS é a RLS do banco — o que estes cabeçalhos
limitam é o ESTRAGO de um problema no navegador.

O `script-src` carregava `'unsafe-inline'`, e com ele a CSP deixava de ser
barreira contra script injetado, que é o principal motivo de ela existir.
A causa eram os três blocos embutidos do `index.html` que precisam rodar
antes do bundle: o do tema salvo (senão a tela pisca no tema errado), o
que segura a falha de carregar o módulo, e o do registro do service
worker.

As duas saídas óbvias continuam descartadas: mover para arquivo próprio
muda o MOMENTO em que rodam, e hash escrito à mão quebra o site em
silêncio na primeira edição do HTML. A saída foi a terceira —
`plugins/csp-por-hash.js` lê o `index.html` **gerado** no fim do build,
calcula o sha256 de cada bloco embutido e reescreve o `script-src` do
`dist/_headers`. O hash é **derivado**, como a apresentação é derivada do
`guia.js`: editar um script embutido recalcula sozinho, e a armadilha do
hash desatualizado deixa de existir porque não há hash escrito em lugar
nenhum.

Para ver o que foi publicado, olhe o `dist/_headers` — o `public/_headers`
guarda o valor de partida, e o build falha de propósito se não achar o
`'unsafe-inline'` que ele troca.

**O que isso cobrou em troca:** hash não alcança atributo de evento. Sem
`'unsafe-inline'`, todo `onclick=` do documento passa a ser bloqueado. O
`index.html` tinha um — no botão "Recarregar" da tela de erro, que é o
último recurso de quem já não conseguiu abrir o app — e ele virou
`addEventListener`. Um `onclick=` novo vai nascer inerte, sem aviso no
lugar onde foi escrito; `csp-por-hash.test.js` varre o HTML atrás disso, e
`recuperacao.test.js` clica no botão para provar que ele ainda recarrega.

Conferido no Chromium, servindo o `dist` com o cabeçalho gerado aplicado:
zero violação de CSP. E a checagem foi provada capaz de falhar — servindo
a mesma página com `script-src 'self'`, sem os hashes, o navegador recusa
os três blocos.

Um `index.html` velho guardado pelo service worker não corre risco de
receber os hashes novos: o cabeçalho viaja na `Response`, e o `sw.js`
devolve a resposta guardada com os cabeçalhos dela — HTML velho anda junto
da CSP velha. A navegação é rede-primeiro; o cache só entra offline.

*Nota de 22/10/2026:* o plugin dá hash a **todo** `<script>` sem `src`,
inclusive o JSON-LD que o `plugins/apresentacao-no-html.js` injeta — no
build de 21/10/2026 são quatro hashes no `dist/_headers`. E há um script
que não passa pelo build: a Cloudflare Pages injeta no HTML servido o
beacon do Web Analytics (`static.cloudflareinsights.com/beacon.min.js`).
Sem hash e fora do `script-src`, a CSP o recusa — dois "Refused to load
the script" no console em **toda** visita, e o Analytics não registra
nada. Medido em produção em 21–22/10/2026; ninguém mexeu ainda. A decisão
é do dono, e são duas saídas: desligar o Web Analytics no painel da
Cloudflare, ou acrescentar `https://static.cloudflareinsights.com` ao
`script-src` e `https://cloudflareinsights.com` ao `connect-src` do
`public/_headers`. Os cabeçalhos do arquivo foram conferidos ao vivo na
mesma data (CSP por hash, `X-Frame-Options`, `nosniff`,
`Referrer-Policy`, `Permissions-Policy`), e dois chegam de fora dele: o
`Strict-Transport-Security: max-age=2592000` (30 dias, sem
`includeSubDomains` nem `preload`), que não está no `_headers`, e o
`access-control-allow-origin: *` que a Cloudflare acrescenta.

### O deploy

Já é este app que está no ar. No Cloudflare Pages: *diretório raiz*
`app-react`, build `npm run build`, saída `dist`, mais as Pages Functions
de `functions/` (ver "Estrutura").

*Conferido em 21–22/10/2026:* o endereço é **https://estanty.com.br**;
`https://estanty.com`, `https://www.estanty.com.br` e
`http://estanty.com.br` respondem 301 para ele. O que está no ar é o
`main` do merge do PR #349 (`cfdfc25`) — o CSS publicado é byte a byte o
do build local desse commit. `robots.txt`, `sitemap.xml`, `manifest.json`
e `sw.js` respondem 200, o `security.txt` vale até 2027-08-01, e a
prévia de um `?share=` com uuid inexistente cai na genérica, como deve.

A versão antiga foi para `legacy/app-atual/` e está congelada — nada ali é
usado pelo site, e não deve receber correção nem funcionalidade nova.
