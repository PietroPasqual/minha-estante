# Estanty 📚

> O app se chamava **Minha Estante** e o repositório guardou o nome antigo.
> O produto, os domínios (`estanty.com.br` e `estanty.com`) e tudo que
> aparece na tela são Estanty.

Sua estante pessoal para acompanhar mangás, manhwas, séries, animes, doramas,
filmes e livros — com capítulos, notas, tags, favoritos, amigos, grupos e chat
em tempo real. E, hoje, também descoberta de obras novas, sessão de leitura
com cronômetro, diário, conquistas e a estante aberta por link para quem
você quiser.

Site no ar em **https://estanty.com.br**.

## Mapa do repositório

O repositório guarda **três apps**, a extensão do navegador e o banco que dois dos apps dividem. Cada
um mora na própria pasta, com README próprio, e nenhum importa código do
outro.

| | pasta | o que é | como chega às pessoas |
|---|---|---|---|
| 🌐 **Web** | [`app-react/`](app-react/README.md) | o site — React + Vite. **É o que está no ar** | Cloudflare Pages publica a `main` sozinho, construindo esta pasta |
| 📱 **Mobile** | [`app-mobile/`](app-mobile/README.md) | o app nativo iOS/Android — Expo + TypeScript | ainda não publicado; APK de teste sob pedido no Actions |
| 🧩 **Extensão** | [`extensao/`](extensao/README.md) | o botão "marcar capítulo" do Chrome, Edge e Firefox — só abre o site com o título da aba | ainda não publicada nas lojas |
| 🗄️ **Banco** | [`supabase/`](supabase/README.md) | SQL, Storage e Edge Functions — o **mesmo banco serve web e mobile** | `.sql` colado à mão no painel; funções pelo botão do Actions |
| 🧊 **Legado** | [`legacy/`](legacy/README.md) | a primeira versão (HTML + CSS + JS puro), congelada | não é publicada nem usada |

E o que é de todos:

```
docs/             documentos por área (o índice está em docs/README.md)
├── web/          redesenho, entrada, bugs visuais, capturas de tela (telas/) e marca
├── seguranca/    checklist de produção, auditorias e revisões de código
└── legal/        rascunhos de privacidade e termos de uso
.github/          os fluxos do Actions e o Dependabot — qual cuida de quê
                  está em .github/FLUXOS.md
PENDENTE.md       o que está parado e esperando o quê (segredo, deploy, decisão)
CONTRIBUTING.md   como trabalhar aqui: branches, PRs, commits e a faxina
SECURITY.md       como avisar de uma falha, e o que nunca entra no repositório
```

Os documentos do app nativo ficam junto dele, em `app-mobile/docs/`
(as decisões numeradas e o roteiro de validação).

> **Por que a pasta do site se chama `app-react` e não `web`.** O nome
> está gravado no painel da Cloudflare como *diretório raiz* do projeto
> no Pages. Renomear a pasta sem trocar o painel no mesmo minuto deixa o
> deploy automático sem nada para construir. Pelo mesmo motivo de
> estabilidade, `app-mobile/` e `supabase/` também mantêm o nome: os
> fluxos do Actions e os testes os leem pelo caminho.

### Onde mexer para…

| quero… | vá em |
|---|---|
| mudar uma tela do site | `app-react/src/` (estrutura no [README do site](app-react/README.md)) |
| mudar uma tela do app | `app-mobile/app/` e `app-mobile/src/` (ver o [README do app](app-mobile/README.md)) |
| mudar o banco | um `.sql` novo em `supabase/` — ver [o índice do banco](supabase/README.md#arquivo-novo) |
| publicar uma Edge Function | Actions → "Publicar Edge Function" |
| entender por que o CI ficou vermelho | [`.github/FLUXOS.md`](.github/FLUXOS.md) |
| ver o que está parado esperando alguém | [`PENDENTE.md`](PENDENTE.md) |

O **`estanty.com`** também é do Estanty, mas não serve mais o app: ele
responde **301** para `https://estanty.com.br/` — e o mesmo fazem
`www.estanty.com.br`, `www.estanty.com` e o `http://` sem cadeado (medido
em 21–22/10/2026). O redirecionamento leva o caminho e a query junto: um
`https://estanty.com/?share=<id>` antigo chega em
`https://estanty.com.br/?share=<id>` e continua abrindo a estante. A regra
não está em arquivo nenhum deste repositório (o `_redirects` só tem as
duas regras de caminho, ver "Como o site é construído" abaixo); ela mora
no painel da Cloudflare — em qual tela, não conferido em 22/10/2026.

**O que não atravessa de um endereço para o outro é o que o navegador guarda
por domínio.** `localStorage` é por origem, e é lá que moram a sessão
(`sb-<ref>-auth-token`), o tema, as preferências (`estante:tab`,
`estante:view`, `meta:alvo`…), a fila de escrita offline (`sync:fila`) e a
cópia local da estante (`cache:obras:<user_id>`). Enquanto os dois
endereços serviam o mesmo app, quem estava logado no `.com.br` e abria o
`.com` caía na tela de entrada: não era conta diferente, era depósito
diferente. O 301 acaba com isso na prática — quem entra pelo `.com` já
chega no `.com.br` e encontra a sessão e as preferências de lá. O que ele
não faz é mudar o que ficou para trás: quem usou o app pelo `.com` antes
do redirecionamento deixou naquela origem a sessão, as preferências e, se
marcou algo sem rede, uma `sync:fila` que não chegou a subir. O 301 leva
a pessoa, não o depósito. (Desde quando o 301 está ligado: não conferido
em 22/10/2026.)

O **`.com.br` é o endereço canônico**, e isso não está numa configuração do
painel: está em três arquivos versionados, que são os que precisam falar de
UM endereço só.

| Arquivo | O que aponta para o canônico |
|---|---|
| `app-react/index.html` | `og:url` e `og:image` — o cartão que o WhatsApp e o Discord mostram |
| `app-react/public/robots.txt` | a linha `Sitemap:` |
| `app-react/public/.well-known/security.txt` | o campo `Canonical:` |

Se um dia o canônico mudar de lado, são esses três lugares — mais o
`app-react/public/sitemap.xml` e o 301 do painel — que mudam junto. Deixar
os dois endereços servindo o mesmo conteúdo sem um canônico é o que faz o
buscador tratar o site como duas cópias e dividir o que ele aprendeu entre
as duas. Com o 301 o buscador nem chega a ver a segunda cópia, e os
arquivos da tabela continuam valendo assim mesmo: eles não dependem do
painel, e se o redirecionamento um dia sair, o canônico continua escrito
no repositório.

---

## O que o app faz hoje

Cinco seções, que são os cinco botões da navegação, nesta ordem:
**Estante**, **For you**, **Feed**, **Social** e **Perfil** (`lib`, `alta`,
`feed`, `social`, `perfil` no endereço — ver `app-react/src/lib/rota.js` e
`components/BottomNav.jsx`). A seção de descoberta se chamava **Em alta** e
virou **For you** a pedido do dono; só o rótulo mudou, e o id continua
`alta` porque é endereço — trocá-lo quebraria todo `?secao=alta` já colado
em algum lugar.

**Estante.** Seis tipos de obra — mangá/manhwa, série, anime, dorama, filme
e livro —, cada um com a sua unidade de progresso: capítulo, episódio,
minuto ou página. A coluna do banco é a mesma (`chapter`) nos seis; quem diz
o que ela significa é o mapa `TIPOS` em `lib/helpers.js`. Cinco status
(Lendo, Fila, Em pausa, Dropado, Finalizado — a Fila é `comecar` no
banco; só o rótulo mudou), favoritos, tags, nota, sinopse,
capa, pastas (obras com a mesma série), três visualizações (lista, grade,
compacta), busca, filtros e ordenação. Por obra: histórico, anotação
privada, resenha, releituras e a data em que você terminou cada leitura.

**Sessão de leitura.** Um cronômetro que existe de dois jeitos — o **Modo
Foco**, que esconde o resto do app, e o painel flutuante, que convive com a
navegação. E a **janelinha**: Picture-in-Picture, o mesmo do vídeo, com um
`<canvas>` desenhando obra, capítulo e cronômetro — é o que permite sair do
site no celular e continuar vendo o tempo correr por cima do outro app. A
explicação inteira, inclusive o que a web não deixa fazer, está no cabeçalho
de `lib/janelinha.js`.

**For you (descoberta).** Três listas, e cada nome descreve o número que
está embaixo dele: a da semana (quantas PESSOAS distintas mexeram na obra
em sete dias — não "mais lidas", porque o app não conta capítulo por obra),
*Populares de sempre* (quantas pessoas têm a obra na estante — não "mais
vistas", porque o app não conta visualização) e *Recomendadas*, que lê a
sua estante e escreve no card a regra que trouxe cada sugestão. Esta
última se chamava *Para você*, e mudou para não repetir, em português, o
nome da seção. Por cima das três, a busca no catálogo (AniList, MangaDex,
TMDB e Open Library), com a ficha da obra e o botão de adicionar.

**Feed.** O que você, seus amigos e quem você segue começaram, releram e
terminaram — e só isso: a lista fechada é o `TIPOS_DO_FEED` em
`lib/feed.js`, com o porquê de cada exclusão. Duas abas, *Tudo* e
*Seguindo*, e curtir e comentar. Não tem post de texto livre nem repost:
o `NovoPostModal` e o `RepostarModal` continuam no repositório, sem porta
que leve até eles.

> O **Feed** esteve desligado: a atividade de todo perfil `publico` era
> legível por qualquer pessoa logada, e desligar a tela não fechava a
> leitura no banco — quem fecha é o `supabase/feed-desligado.sql`. Com ele
> rodado, o Feed voltou à navegação em 24/09/2026 (commit `d74dee9`),
> agora só com leituras. Conferido em 22/10/2026: a política "atividade
> publica e publica" não existe mais em produção.

**Social.** Três abas — Amigos, Trilha e Ranking (`?aba=amigos`, `trilha`,
`ranking`) — e, dentro delas: amigos por @nick, grupos, chat de um para um
e de grupo em tempo real, **Trilha** (comparar capítulo a capítulo com quem
lê o mesmo), ranking entre amigos (geral ou só de mangás/manhwas),
sugestões de gente por gosto em comum, seguir, bloquear, e denunciar
perfil, obra ou mensagem.

**Perfil.** Foto e bio, título escolhido entre as conquistas desbloqueadas,
43 conquistas, estatísticas (gráfico semanal, gêneros, anos, notas, tempo),
sequência de leitura com marcos, meta semanal, diário de leitura (o que você
começou, recomeçou e terminou, mês a mês), roleta para sortear o que ler,
backup para exportar e importar, importação do AniList e do MyAnimeList,
cartão de apoio e apagar a conta. A página do perfil é uma pilha de
módulos que você reordena e esconde, e um deles são os **depoimentos** que
os amigos escrevem para você — nada aparece sem o seu "sim".

**Compartilhar.** A estante inteira por link (`?share=`) ou uma pasta só
(`?lista=`), sempre desligado por padrão. Quem lê o link vê a prévia certa —
"A estante do Fulano — 39 obras" — porque uma Function da borda troca as
metas de Open Graph antes de o HTML sair.

**No celular.** É um PWA: dá para instalar, abre offline, e o que você
marcou sem rede entra numa fila que sobe sozinha quando ela volta. Aviso
de capítulo novo, para quem autorizar — pela metade: o aviso LOCAL
(quando o app, aberto, confere e acha novidade) funciona; o push com o
app fechado depende da Edge Function `avisar-capitulos`, que em 22/10/2026
não está publicada nem agendada. Ver o item 3 do `PENDENTE.md`.

## Rodar na sua máquina

```bash
cd app-react
npm install
cp .env.example .env     # e preencha com as chaves do seu projeto Supabase
npm run dev              # abre em localhost:3000
```

Sem o `.env` o app sobe, mas nenhuma requisição chega ao banco — o console
diz o que falta. As chaves ficam em `app-react/.env`, que **não vai para o
git**; o `.env.example`, versionado, mostra os nomes sem os valores.

## Testes

```bash
cd app-react
npm test             # roda uma vez e sai
npm run test:watch   # fica observando os arquivos
```

Eram **7.727 testes em 561 arquivos** em 26/11/2026 (mais 3 pulados), em
Vitest, cobrindo a lógica pura (`lib/`), a camada de dados (`services/`),
o estado global (`store/`), as telas críticas e a lógica das Edge
Functions (os `.test.ts` de `supabase/functions/`, que o
`vite.config.js` inclui). O número sobe a cada semana; para o de hoje,
rode `npm test` — o resumo no fim da saída é ele.

Os outros comandos, todos rodando de `app-react/`:

```bash
npm run lint          # ESLint (src, scripts, plugins, functions)
npm run format:check  # Prettier, só conferindo
npm run typecheck     # tsc --noEmit sobre o JSDoc (jsconfig.json)
npm run test:coverage # os testes com relatório de cobertura
npm run build         # gera dist/
npm run orcamento     # o peso da ENTRADA contra o teto de orcamento.json
```

O **`npm run orcamento`** é uma trava, não um relatório: `orcamento.json`
guarda o teto em bytes gzipados e o que foi medido da última vez, e subir o
teto exige escrever no próprio arquivo por que ele subiu. Num app que abre
no celular, o peso é o número que escorrega em silêncio se ninguém o
segurar.

O que ele cobra é a **entrada** — os `/assets/*.js` e `*.css` que o
`index.html` referencia, ou seja, o que o navegador baixa ao ABRIR. Até
16/09/2026 ele cobrava a soma de `dist/assets` inteira, e isso premiava o
contrário do que se quer: adiar uma tela com `lazy()` não movia o número.
A soma da pasta continua impressa ao lado do veredito, porque "quanto
código existe" não deixou de importar — ver o item 28 do `PENDENTE.md`.

**Onde ele está agora (21/10/2026, no main):** entrada em 251,5 kB com
teto de 252,0 kB — sobra 0,5 kB. É pouco: quando o teto subiu para
258.000 bytes (medição de 24/09/2026 no `orcamento.json`), a folga era de
5.536, e a próxima subida pede o motivo escrito lá. E o número depende
de o build ter as `VITE_SUPABASE_*`: sem elas — um clone sem `.env` — a
mesma árvore mede 252,1 kB e a trava acusa estouro de 0,1 kB (medido em
22/10/2026). O CI constrói com valores de mentira (`https://ci.invalid`),
e o número que vale é o dele; para reproduzi-lo, rode o build com as duas
variáveis preenchidas.

O GitHub Actions (`.github/workflows/ci.yml`) roda a cada push na `main` e a
cada PR que sai do rascunho, com jobs em paralelo que dizem pelo nome o que
quebrou:

- **Validações do repositório** — marcador de conflito esquecido, segredo
  commitado, `.env` versionado, arquivo grande, nomes que colidem no
  Windows, Edge Function fora do botão de publicar e o `actionlint` nos
  próprios workflows. Dá para rodar antes do push:
  `bash .github/scripts/higiene-do-repositorio.sh`.
- **Lint, tipos e build** — `npm audit --omit=dev --audit-level=high`, lint,
  formatação, tipos, build e orçamento.
- **Testes (fatia 1/3, 2/3, 3/3)** e **Testes e cobertura** — a suíte
  dividida em três runners e juntada no fim; os pisos de cobertura valem
  sobre o total.
- **Tipos das Edge Functions** (`deno check` nos `.ts` de
  `supabase/functions/`) e **Sonda de RLS** (o `supabase/sondar-rls.mjs`,
  descrito em "Banco de dados"). A sonda sai verde sem sondar nada quando
  faltam os segredos dela — e faltavam os seis na última execução do main
  (14/10/2026, PR #349). Ver o item 13 do `PENDENTE.md`.

PR em rascunho recebe o evento e **não** aluga runner: o CI se paga quando o
conjunto está pronto.

Há mais dois fluxos que abrem o app num navegador de verdade (Playwright).
Os dois moram fora do `ci.yml` porque o Playwright são ~200 MB que
ninguém que só quer rodar o Estanty deveria baixar:

- **`varredura.yml`** procura duas coisas que teste de unidade não
  alcança: `position: fixed` preso num ancestral transformado, e página
  mais larga que a janela, em oito larguras. Roda toda segunda às 06:00
  UTC e sob demanda. A execução agendada de 19/10/2026 no main **falhou, e
  não por layout**: a estante passou a carregar em páginas, o dublê de
  rede da varredura devolvia as mesmas obras para a segunda página, o app
  abortava a carga e o onboarding de estante vazia cobria a tela. O
  conserto (commit `50c5d98`, branch `ccr-012c5581-1xv2p3`) mede 120 casos
  sem nada a relatar, e em 22/10/2026 ainda não está no main.
- **`e2e-fila.yml`** marca sem rede, religa e confere que a fila offline
  subiu. Leva ~14 segundos, e por isso roda em todo push na `main` e em
  todo PR fora do rascunho, em vez de esperar a segunda-feira.

## Publicar

**Cloudflare Pages**, a partir deste repositório. O app sobe por aqui e é
servido em `estanty.com.br`; o `estanty.com` só redireciona para ele (ver
o topo deste arquivo e "Os dois endereços", abaixo). Em 21–22/10/2026 o
que está no ar é o main (`cfdfc25`, PR #349): o CSS publicado é byte a
byte o do build local do main.

> O Netlify também publicava, e saiu. O `netlify.toml` foi junto: ele
> descrevia o build de um provedor que não existe mais, e o redirect de
> página única — a única coisa dele que valia para os dois — já mora em
> `app-react/public/_redirects`, que é o formato que o Pages lê.

### Como o site é construído

Ao conectar o repositório, os campos do painel são estes. **Esta tabela é
o registro** — não há arquivo de configuração de build versionado:

| Campo | Valor |
|---|---|
| Diretório raiz | `app-react` |
| Comando de build | `npm run build` |
| Diretório de saída | `dist` |

O redirect de página única não precisa de campo nenhum:
**`app-react/public/_redirects`** é versionado e o Vite o copia para o
`dist/` a cada build. Ele tem duas regras, e a ordem importa — o
comentário no topo do arquivo explica por que `/assets/*` precisa de
linha própria (resumo: arquivo de deploy antigo tem de dar 404 de
verdade, senão o navegador recebe HTML no lugar de JavaScript e o app
não monta, sem deixar rastro no log de rede).

> **Medido em 21–22/10/2026: o curinga não é obedecido.** Com um
> `404.html` na raiz, a Cloudflare Pages ignora o `/* /index.html 200`, e
> `/lib`, `/perfil` ou qualquer caminho que não seja arquivo respondem 404
> (a página `404.html`). Não afeta ninguém, porque o app só usa query
> string em `/` (`?secao=`, `?share=`, `?lista=`) — mas o comentário do
> `_redirects` que fala em `/lista/...` não corresponde ao que acontece.

> **E a Cloudflare acrescenta um script que a CSP recusa.** O Web
> Analytics do Pages injeta no HTML o `beacon.min.js` de
> `static.cloudflareinsights.com`; a CSP que sai do build (com `script-src`
> por hash, sem `'unsafe-inline'`) não o permite. Resultado, medido em
> 21–22/10/2026: dois erros "Refused to load the script" no console em
> TODA visita, e o Analytics não registra nada. Decisão do dono, em
> aberto: desligar o Web Analytics no painel da Cloudflare, ou acrescentar
> `https://static.cloudflareinsights.com` ao `script-src` e
> `https://cloudflareinsights.com` ao `connect-src` do
> `app-react/public/_headers`. Ninguém mexeu ainda. É ferramenta de
> medição presente em produção, e entra no inventário que o
> `docs/legal/PRIVACIDADE-RASCUNHO.md` pede.

### A Function da borda

**`app-react/functions/_middleware.js`** também não precisa de campo nenhum: o
Pages procura um diretório `functions/` na raiz do projeto (que é
`app-react/`, a mesma da tabela acima) e o publica sozinho.

Ela existe para uma coisa só: quando o endereço tem `?share=`, trocar as metas
de Open Graph pelo cartão da estante daquela pessoa. Quem lê essas metas é o
servidor do WhatsApp ou do Discord, que **não executa JavaScript** — então
esse cartão não tem como sair do React. Sem `?share=` ela só deixa passar,
sem tocar em nada nem consultar o banco.

Ela usa as mesmas `VITE_SUPABASE_*` da seção abaixo: o Pages entrega as
variáveis do projeto às Functions também, então não há nada a mais para
configurar. Se elas faltarem, ou se o banco não responder, a prévia volta a
ser a genérica — nenhuma falha ali derruba a página.

### Variáveis de ambiente

Não vão para o git. Em *Settings › Environment variables* do projeto no
Pages:

| Variável | Onde achar |
|---|---|
| `VITE_SUPABASE_URL` | Supabase › Project Settings › API › Project URL |
| `VITE_SUPABASE_ANON_KEY` | mesma tela › anon public |
| `VITE_PIX_CHAVE` | opcional — a chave Pix do cartão "Apoiar", no Perfil |
| `VITE_APOIO_URL` | opcional — link externo de apoio (Ko-fi, Apoia.se); precisa ser `https://` |
| `VITE_AMAZON_TAG` | opcional — etiqueta do Amazon Associados; sem ela o "Comprar ↗" não aparece |
| `VITE_VAPID_PUBLIC_KEY` | opcional — a chave pública do push com o app fechado; sem ela fica só o aviso local. Ver `supabase/README-push.md` |

A `VITE_PIX_CHAVE` e a `VITE_APOIO_URL` são opcionais e **o cartão de
apoio some quando as duas faltam** — que é o estado de quem clonar este
repositório. Elas ficam aqui, e não numa constante no código, porque a
chave Pix costuma ser o CPF, o telefone ou o e-mail de quem recebe:
escrita num arquivo ela iria para o
GitHub e ficaria no histórico para sempre, mesmo depois de trocada. No
bundle ela é pública de qualquer forma — e precisa ser, é para as pessoas
copiarem.

O Vite as embute no JavaScript **no momento do build**, então mudar uma
delas exige um deploy novo — salvar no painel não basta.

> Sem as duas `VITE_SUPABASE_*`, o build vai ao ar apontando para um
> endereço que não existe e o login falha com "Failed to fetch". O app mostra um aviso vermelho no topo
> explicando exatamente isso (`components/AvisoConfig.jsx`) — se ele aparecer,
> é isso.

### Os dois endereços

Os domínios já estão registrados na mesma conta Cloudflare: depois que o
Pages publicar pelo menos uma vez, *Custom domains* no projeto cria o
registro DNS sozinho — não precisa copiar CNAME à mão. Foi nessa tela que
`estanty.com` e `estanty.com.br` foram anexados ao mesmo projeto.

Hoje só o `.com.br` serve o app: o `.com`, os dois `www.` e o `http://`
respondem 301 para `https://estanty.com.br/`, levando caminho e query
junto (medido em 21–22/10/2026). Se o `.com` continua anexado ao projeto
em *Custom domains* ou se o 301 vem de uma regra da zona, não foi
conferido em 22/10/2026 — nenhum arquivo do repositório o configura.

Enquanto os dois nomes serviam o app, um endereço a mais no Pages não
custava build nem deploy: o Cloudflare servia o mesmo `dist/` para os
dois. O que ele **não** faz sozinho é escolher qual é o canônico — quem
escolhe são os arquivos da tabela lá em cima, e por isso eles não podem
ser esquecidos quando o assunto voltar.

### Node

O CI e o Cloudflare Pages leem **`app-react/.nvmrc`**, os dois com deploy
verde confirmando. Um lugar só: o número repetido que existia no
`netlify.toml` saiu com ele.

A versão está fixada na linha **Node 22**, atendendo ao `engines.node >= 22`
declarado pelo `@supabase/supabase-js`.

> A `anon key` é pública por natureza: ela viaja no
> JavaScript para o navegador de todo visitante, em qualquer configuração.
> Quem protege os dados é a RLS do banco, não o sigilo da chave. Tirá-la do
> código serve para poder apontar para um projeto de testes sem editar
> arquivo.

## Tecnologias

- **App:** React 18, Vite, Zustand, Motion
- **Backend:** Supabase (PostgreSQL, Auth, Storage, Realtime)
- **Testes:** Vitest + Testing Library
- **Hospedagem:** Cloudflare Pages (domínio próprio `estanty.com.br`; o `estanty.com` redireciona para ele com 301)

## Banco de dados

O `supabase/` guarda o SQL de configuração que dá para rodar no editor do
painel:

- **`conferir.sql`** — não muda nada: diz o que já está aplicado e o que falta
- **`rodar-tudo.sql`** — as correções e melhorias pendentes num arquivo só,
  com um relatório no fim dizendo o que ficou de pé. **É este que você roda.**
- `esquema-atual.sql` — retrato de 20/08/2026: 22 tabelas, funções, chaves e
  índices. **Envelheceu**: em 22/10/2026 o `public` tem 30 tabelas (duas
  são as cópias de backup do `limpar-leituras-invalidas.sql`), e
  `depoimentos`, `bloqueios` e `em_alta`, por exemplo, não estão nele
- `politicas-atuais.sql` — retrato de todas as políticas RLS, exportado em
  01/08/2026 e tão envelhecido quanto o de cima
- `correcoes-seguranca.sql` — o que a auditoria de RLS apontou, explicado bloco
  a bloco (já está dentro do `rodar-tudo.sql`)
- **`grupo-so-com-amigos.sql`** — **conserto de furo, rode**: com a política
  antiga, qualquer pessoa criava um grupo, punha você nele sem pedir nada, e
  passava a ler a sua estante inteira (`notes` incluso) pela política "colegas
  de grupo veem obras". Reproduzido num PostgreSQL 16 com as políticas exatas
  de produção. A política nova é a regra que a tela de criar grupo já obedecia
- **`share-em-tabela-propria.sql`** + **`share-remover-do-perfis.sql`** — o
  token do link da estante (`share_id`) saía na linha do perfil, e a política
  "perfil publico e publico" entrega essa linha para qualquer pessoa logada. A
  parte 1 é aditiva (cria a `perfis_share`, copia os tokens, aponta as funções
  do link para lá); a parte 2 tira as colunas do perfil e **é ela que fecha o
  vazamento** — rode só depois de publicar o app novo
- **`nick-no-cadastro.sql`** — **rode antes do deploy**: o @nick passa a ser
  escolhido na criação da conta, e a tela de cadastro não tem sessão. Reabre a
  `nick_disponivel` ao visitante (decisão do dono, com o custo escrito no
  arquivo) e conserta um defeito que só aparecia sem sessão — ela respondia
  "livre" para todo @nick, inclusive os ocupados
- **`notas-em-tabela-propria.sql`** + **`notas-remover-de-obras.sql`** —
  **conserto de furo**: `obras.notes` é a anotação privada, mas a RLS é por
  LINHA — as políticas "amigos podem ver obras" e "colegas de grupo veem obras"
  entregam a linha INTEIRA. O app nunca pede esse campo para outra pessoa (três
  arquivos de teste guardam isso), mas bastava um amigo montar `?select=notes`
  na mão. Reproduzido num PostgreSQL 16 com as políticas exatas de produção. A
  parte 1 é aditiva (cria a `obras_notas`, só do dono, e copia); a parte 2 apaga
  a coluna e **é ela que fecha o furo** — rode só depois de publicar o app novo
- **`meta-semanal.sql`** — **rode antes do deploy**: a meta semanal morava só
  no `localStorage` e sumia de três jeitos — trocando de aparelho (por
  definição), num navegador sem depósito disponível (o app cai num
  guarda-memória que morre ao recarregar) e a cada logout, porque `meta:` está
  na lista de chaves apagadas em `lib/cache.js`. Agora a tabela é a dona e o
  aparelho é o cache; na junção, o maior `lidos` da semana corrente ganha
- **`previa-do-link.sql`** — **rode antes do deploy**: cria a
  `resumo_publico`, que devolve só o nome de quem é a estante e duas
  contagens. É o que faz o link compartilhado mostrar "A estante do Fulano —
  39 obras" em vez do cartão genérico igual para todas as contas. Função nova
  em vez de reusar a `estante_publica` porque aquela devolve toda obra com
  título e capa: os títulos NÃO SAEM do banco, em vez de saírem e a prévia
  ignorá-los. Ela repete o `share_enabled = true` da `estante_publica`, e é
  isso que faz desligar o compartilhamento desligar a prévia junto
- `auditoria.sql` — não muda nada: quatro consultas que dizem quem alcança o
  quê (tabela sem RLS, função aberta ao visitante, `security definer` sem
  `search_path`, e o retrato das políticas)
- **`sondar-rls.mjs`** — o par do de cima, e a diferença importa: o
  `auditoria.sql` lê a planta baixa, este **empurra a porta**. Entra com duas
  contas de verdade, cria dado com uma e tenta ler e escrever com a outra pela
  API HTTP que qualquer pessoa alcança. Sai com código 1 se algo abrir, então
  serve em CI. Só toca em dado que ele mesmo criou; o cabeçalho do arquivo
  explica como rodar
- `melhorias-banco.sql` — os mesmos índices, com `CONCURRENTLY`, para quando as
  tabelas forem grandes demais para travar
- `status-em-pausa.sql` — o status "Em pausa" no CHECK de `obras`; **rode antes do deploy**
- `midias.sql` — o catálogo canônico (`midias` + `obras.midia_id`), para revisar e rodar
- `midias-tmdb.sql` — o catálogo passa a aceitar as chaves `tmdb` e `imdb`; **não bloqueia nada**, só destrava o vínculo de série, dorama e filme
- `releituras.sql` — guarda quantas vezes você releu cada obra (e quando); **não bloqueia nada**, sem ele o botão Reler funciona e só a contagem se perde
- `volumes.sql` — coluna do mapa de volumes (`obras.volumes`), para revisar e rodar
- `listas-publicas.sql` — publica uma pasta da estante por link (`colecoes` + `colecao_publica()`); **privado por padrão**, nada sai sem você mandar
- `busca-cache.sql` — a `midias` passa a guardar total, situação e quem procurou o quê (`buscas` + `busca_em_cache()`), para a busca de capítulo não repetir na API o que outra pessoa já perguntou; **não bloqueia nada**, sem ele a busca vai à rede como sempre foi. Fecha também um furo do `midias.sql`: o `vincular_midia` estava liberado para visitante não logado
- `erros.sql` — tabela onde os erros de produção caem, para revisar e rodar.
  Já roda em produção (27 linhas em 22/10/2026); a faxina dela é o
  `erros-retencao.sql`, em "Faxina e acompanhamento"
- `perfil-avatar-setup.sql` — coluna de foto/bio e o balde `avatars`
- `push-setup.sql` — tabela de inscrições e a função de aviso
- `limpar-storage.sql` — faxina de fotos órfãs

> **Conferido em 21–22/10/2026, por consulta só de leitura ao banco e
> pelos advisors do Supabase:** os
> arquivos desta lista marcados "rode", "rode antes do deploy" ou "para
> revisar e rodar" já estão em produção — a política nova de
> `grupo_membros`, a `perfis_share` e a `obras_notas` com as colunas
> antigas já fora de `perfis` e `obras`, o `em_pausa` no CHECK de status
> (com o `dropado` ao lado), `releituras`, `volumes`, `midia_id`, a
> `resumo_publico`, a `nick_disponivel` aberta ao visitante e a `metas`.
> As marcas ficam como registro de quando cada um chegou; o que ainda
> espera execução está no `PENDENTE.md`.

Os dois "retratos" são registro do que está em produção, exportados do banco
(`information_schema`, `pg_policies`, `pg_constraint`, `pg_indexes`): servem
para revisar as regras de acesso lendo o repositório, sem abrir o painel. Para
um dump gerado pelo próprio Postgres, `npx supabase db dump`. Quem refaz o
retrato é o **`gerar-esquema-atual.sql`**: cole no editor, rode, e ele devolve
o conteúdo inteiro do `esquema-atual.sql` numa célula de texto, para copiar
por cima do arquivo — retrato escrito à mão envelhece sem avisar.

### O social, a descoberta e o perfil

O que as seções Feed, Social, For you (a antiga "Em alta") e Perfil leem.
A ordem importa: boa parte depende do primeiro.

- **`atividades.sql`** — a linha do tempo do que cada pessoa fez. É a base de
  todos os de baixo. Por decisão registrada no próprio arquivo, ele **não**
  gera evento por capítulo: quem lê 12 numa noite mataria o feed de todo mundo
- `feed-preferencias.sql` — a lista do que cada pessoa publica. Anda junto com
  o de cima: a tabela sem esta coluna publicaria tudo, e "tudo" não é o padrão
  deste app
- `curtidas-atividade.sql`, `comentarios.sql`, `repost.sql`, `postou.sql` —
  curtir, comentar, repostar e publicar sem obra nenhuma
- **`repost-fix-recursao.sql`** — o conserto do anterior: a política de INSERT
  passou a consultar a própria `atividades`, e o Postgres recusa o ciclo com
  *"infinite recursion detected in policy"*. Sem ele, **nenhuma** publicação no
  feed funciona — não só o repost
- `contagens-do-feed.sql` — curtida, comentário e repost contados no banco. Um
  post com 500 comentários baixava 500 linhas para produzir um número
- `posts-storage-setup.sql` — o balde da imagem do post
- `resenhas.sql` — a resenha, que é coluna em `obras` e não linha em
  `atividades`: o feed é um log (fato gravado, sem UPDATE), e resenha se
  reescreve
- `seguidores.sql` — seguir, convivendo com a amizade que já existe: são dois
  níveis, e um não substitui o outro. Cria também `perfis.visibilidade`
- `feed-publico.sql` — faz `publico` valer para o feed, e não só para o perfil
- `visibilidade-publica-padrao.sql` — público passa a ser o padrão
- `estante-visivel.sql` — a estante ganha eixo próprio (`perfis.estante_visivel`),
  em vez de ficar presa à política "amigos podem ver obras"
- `sugestoes-de-perfil.sql` — sugerir gente por gosto em comum, em vez de só
  achar quem já se conhece pelo @nick
- `resumo-dos-amigos.sql` — o ranking e a Trilha contados no banco. Antes o app
  baixava TODA obra de TODO amigo para somar no navegador
- `nao-lidas.sql` — a mensagem não lida sobrevive a fechar o app
- `criar-grupo-transacional.sql` — criar grupo e membros numa transação só, em
  vez de três idas ao servidor com um "desfaz" que também pode falhar
- `chat-em-escala.sql` — **não é urgente e não muda nada visível**: os índices
  medidos para o dia em que a conversa passar de algumas centenas de mensagens
- `em-alta.sql` — a tabela pronta do "Em alta esta semana" e o `pg_cron` que a
  preenche (no ar: o job `em-alta-de-hora-em-hora`, `7 * * * *`)
- `populares-de-sempre.sql` — a irmã sem janela de tempo do de cima
- `notas-comunidade.sql` — a média das notas dadas aqui dentro, para a sugestão
  de mangá não ficar sem ★ só porque o MangaDex não devolve pontuação
- `catalogo-retroativo.sql` — liga ao catálogo as obras que já existiam. Sem
  `midia_id`, toda pergunta sobre gente ("o que temos em comum?") sai vazia
- `finalizacoes.sql` — a data em que você terminou cada leitura. **Não bloqueia
  nada**: sem ele o app funciona igual, só o "terminei em 12/03" não aparece
- `listas-no-perfil.sql` — as listas publicadas aparecem no perfil de quem as
  publicou
- `titulo-perfil.sql` — o selo ao lado do nome deixa de ser a palavra "Leitor"
  escrita no código e passa a ser escolhido entre as conquistas
- `denuncias.sql` e `denuncias-denunciante-anulavel.sql` — denunciar perfil,
  obra e mensagem; e o `denunciante_id` aceitando nulo, que é o primeiro passo
  da exclusão de conta (a denúncia fica, a ligação com a pessoa não)
- **`feed-desligado.sql`** — a tela do Feed saiu do app, e desligar a tela não
  fecha o que ela abria no banco. É este arquivo que fecha — e é por ele
  estar rodado (a política "atividade publica e publica" não existe em
  produção, conferido em 22/10/2026) que o Feed pôde voltar, em 24/09/2026
- `depoimentos.sql` — os depoimentos que um amigo escreve no seu perfil: só
  amigo aceito escreve, nada aparece sem o "sim" do dono, e acabar a
  amizade ou bloquear esconde. **Está em produção** (tabela, gatilhos e as
  cinco políticas, conferido em 21–22/10/2026). Em 22/10/2026 as cinco
  políticas foram reescritas neste arquivo com `(select auth.uid())`; as
  de produção ainda têm a forma antiga — ver o `rls-uma-vez-por-consulta.sql`,
  abaixo

### Acesso, RLS e integridade

- **`rls-ligada.sql`** — liga a RLS em todas as tabelas de `public`. Política
  sem RLS ligada não vale nada: fica escrita, e o Postgres não a consulta
- **`fechar-anon.sql`** — tira o EXECUTE do papel `anon` das funções que só o
  app logado usa. O `revoke ... from public` não bastava: o Supabase concede o
  direito diretamente ao `anon`
- **`integridade.sql`** — os limites do app passam a existir no banco. Os que
  moram só no JavaScript se contornam com uma linha de `curl`, e nem precisa de
  má intenção: um import mal formatado grava capítulo negativo do mesmo jeito
- `rls-uma-vez-por-consulta.sql` — `(select auth.uid())` no lugar de
  `auth.uid()`: mesma resposta, uma execução por consulta em vez de uma por
  linha varrida. **Precisa rodar de novo em produção**: as cinco políticas
  dos depoimentos foram instaladas depois da última passada e ainda chamam
  `auth.uid()` solto (advisor `auth_rls_initplan`, 5 avisos em
  21/10/2026). O arquivo é idempotente e lê o catálogo; a tentativa de
  22/10/2026 foi barrada pelo modo de permissão da sessão do assistente,
  não pelo banco — continua com o dono, no editor SQL do painel
- `politicas-faltantes.sql` — as políticas que o retrato do banco não guarda.
  Só serve para montar um banco novo; em produção cada migração já criou a sua
- `storage-completo.sql` — os três baldes com limite e tipo. O `capas` era
  usado desde sempre e não estava versionado em lugar nenhum: um projeto novo
  subia sem ele e o envio de capa falhava sem explicação

### Faxina e acompanhamento

Nenhum destes é pré-requisito de deploy.

- `crescimento.sql` — duas consultas para saber se o app está crescendo, lendo
  o próprio banco (o painel do plano gratuito só guarda 1 dia)
- `limpar-capas-mangadex.sql` — apaga as `cover_url` do MangaDex que viraram um
  cartão escrito "You can read the at MANGADEX". O app já não grava mais essas
- **`limpar-leituras-invalidas.sql`** — **o único arquivo do repositório que
  APAGA linhas**, e ele não roda sozinho: as partes 3 e 4 estão comentadas de
  propósito. Rode o backup e a conferência, olhe o resultado, e só então
  descomente. As cópias do backup estão em produção, em `public`:
  `leituras_invalidas_backup` (85 linhas) e `obras_capitulo_invalido_backup`
  (1 linha), em 21/10/2026 — ver o item 9 do `PENDENTE.md`
- `erros-retencao.sql` — a faxina de 90 dias da tabela `erros`, agendada no
  `pg_cron` (`erros-faxina-diaria`), e a view `erros_resumo` para ler.
  **Ainda não rodou em produção**: em 22/10/2026 nem o job nem a view
  existem. A seção 0 dele, medida no mesmo dia, deu 27 linhas, a mais
  antiga de 08/08/2026 — a primeira passa dos 90 dias em 06/11/2026. Ver o
  item 19 do `PENDENTE.md`

### Montar o banco do zero

`supabase/instalacao/` responde a uma pergunta que ninguém tinha como
responder antes: **o repositório sozinho monta o banco?** Precisa de um
Postgres descartável — não aponte para produção:

```bash
supabase/instalacao/instalar.sh "$DB"
psql "$DB" -v ON_ERROR_STOP=1 -f supabase/instalacao/provas.sql
```

O `ordem.txt` diz a ordem em que os arquivos entram, o `nao-instala.txt`
registra o que fica de fora e por quê, e o `provas.sql` confere o resultado.
A resposta, quando o diretório nasceu, era **não** — em dois pontos, que é o
que o teste descobriu.

Em 22/10/2026 a resposta foi **sim**: a instalação do zero num Postgres 16
local passou inteira pelo `npm run instalacao-limpa` (do `app-react/`, com
`DATABASE_URL_TESTE="$DB"`): 114 testes verdes. O roteiro completo, com as
outras duas provas (`provas-seguranca.sql` e
`provas-consentimento-autoria.sql`), está no `supabase/instalacao/README.md`.

## Edge Functions

`supabase/functions/` guarda o que roda no servidor. Publicar:

```bash
npx supabase functions deploy <nome>
```

**Ou pelo botão do GitHub**, que não pede computador: Actions →
"Publicar Edge Function" → "Run workflow", escolhendo a função. Ele
existe porque o app se publica sozinho (o Cloudflare acompanha a `main`)
e as funções não — e isso já deixou uma função no ar diferente da que
está no repositório. Precisa de dois segredos em Settings → Secrets and
variables → Actions: `SUPABASE_ACCESS_TOKEN` (de
supabase.com/dashboard/account/tokens) e `SUPABASE_PROJECT_REF` — este
é só o identificador do projeto, as 20 letras minúsculas que aparecem
em `supabase.com/dashboard/project/<ELE>` (ou em Project Settings →
General → Reference ID), e não a URL inteira. O fluxo confere o formato
antes de publicar, porque um segredo ninguém consegue reler para
descobrir o que colou lá.

Uma função por vez, e não tudo a cada merge, de propósito: a
`avisar-capitulos` é feita para ser chamada por cron com cabeçalho
próprio, e publicar tudo sem olhar é como se descobre a exceção em
produção.

**O que está no ar (21/10/2026), todas com `verify_jwt`:**
`buscar-mangadex`, `buscar-mangaupdates`, `buscar-tmdb`, `apagar-conta` e
`catalogo-verificado`. No repositório e **fora do ar**: `avisar-capitulos`
e `buscar-trakt`.

**Sem `--no-verify-jwt`, e isso mudou.** As funções de catálogo gastam
cota de API e falam com serviços de fora em nome deste projeto; quem só
tivesse o endereço podia usá-las à vontade. Quem as chama é o formulário
da estante, que só existe depois do login, então exigir o token não tira
nada de ninguém. Publicar com a flag desfaz isso.

- `avisar-capitulos` — feita para ser agendada por cron e mandar push de
  capítulo novo. Exige o cabeçalho `x-cron-secret`; ver
  `supabase/README-push.md`. **Não está publicada nem agendada**: em
  21–22/10/2026 os jobs do `pg_cron` são só `em-alta-de-hora-em-hora`,
  `interno-limites-faxina` e `interno-catalogo-faxina`. Ver o item 3 do
  `PENDENTE.md`
- `apagar-conta` — apaga a conta de quem pediu. Precisa do segredo
  `SUPABASE_SERVICE_ROLE_KEY`, que é a chave que ignora a RLS e abre o banco
  inteiro — e é exatamente por isso que a exclusão não pode acontecer no
  navegador. O que fica e o que sai está decidido, item a item, em
  `supabase/EXCLUSAO-DE-CONTA.md`
- `catalogo-verificado` — a única porta de escrita do catálogo
  compartilhado (`midias`). O app manda só o id que a pessoa escolheu; a
  função consulta a fonte (AniList, MangaDex ou TMDB) e grava o que ELA
  respondeu, com a chave do servidor. Usa o mesmo `TMDB_KEY` da
  `buscar-tmdb`. Antes de publicar, rode `supabase/catalogo-verificado.sql`;
  o `supabase/catalogo-corte.sql` vem só depois dela e do app novo no ar
  (a ordem inteira está em `docs/seguranca/SECURITY-PRODUCTION-CHECKLIST.md`).
  **Feito:** a função está no ar, e o corte rodou em 24/09/2026 — o marco
  `catalogo_so_servidor` está em `interno.marcos`, e a `vincular_midia` e a
  `registrar_total` não executam para `anon` nem `authenticated`
  (conferido em 22/10/2026)
- `buscar-mangadex` — repassa consultas à API do MangaDex, que não
  libera acesso direto do navegador. Lista fechada de rotas: sem ela,
  `path` livre a transformaria num proxy aberto
- `buscar-mangaupdates` — consulta o catálogo da MangaUpdates, que é a
  fonte mais certa para contagem de capítulo de manhwa
- `buscar-tmdb` — série, dorama e filme, que o AniList não cobre por ser
  catálogo de animação japonesa. **Precisa de uma chave**, guardada como
  segredo e nunca no código:

```bash
npx supabase secrets set TMDB_KEY=<sua chave v3 do themoviedb.org>
npx supabase functions deploy buscar-tmdb
```

  Sem a chave, a função responde `{ semChave: true }` e o app segue com
  o AniList — igual a antes.

  **Ela tem dois modos, e o segundo é novo.** A busca por nome (`nome`,
  `tipo`) serve o formulário da estante; a DESCOBERTA por gênero
  (`genero`, que é o id numérico do TMDB, mais `tipo` e `pagina`) serve a
  recomendação do "Para você", que não sabe o nome do que vai sugerir —
  é isso que ela está tentando descobrir.

  Enquanto esta função não for **republicada**, a versão antiga ignora o
  `genero` e cai na busca por nome, que responde `400`. O app trata isso
  como fonte não configurada, e o efeito visível é este: a recomendação
  funciona para mangá, anime e livro, e **não aparece série, dorama nem
  filme** — sem erro na tela, porque ausência não é falha. Republicar é
  o que liga os três.

  **Republicada:** a versão no ar (v6, de 08/09/2026, conferida em
  22/10/2026) já tem a descoberta por gênero.

- `buscar-trakt` — lê a lista pública de alguém no [Trakt](https://trakt.tv)
  para a **importação** do Perfil: série, dorama, anime e filme, que são
  os tipos que o AniList e o MyAnimeList não cobrem. Assistidos,
  watchlist e notas, sem OAuth — só perfil público.

  **Está pronta e não está no ar, e o motivo não é técnico:** em
  30/07/2026 o Trakt passou a exigir assinatura **VIP** para criar uma
  chave de API. Sem chave a fonte não funciona para ninguém, então o chip
  do Trakt não é oferecido na tela do Importar — o código todo continua
  versionado e testado (`app-react/src/lib/trakt.js`,
  `services/importers/trakt.js`, e o `lerFonte` que já roteia `"trakt"`).
  Para religar: uma linha no `FONTES` do `ImportarModal.jsx`, mais a dica
  da fonte, e os dois comandos abaixo.

  **Precisa de uma chave**, que é só o Client ID (o Client Secret não é
  usado, porque não há login de ninguém aqui):

```bash
npx supabase secrets set TRAKT_CLIENT_ID=<o Client ID em trakt.tv/oauth/applications>
npx supabase functions deploy buscar-trakt
```

  Sem a chave, a função responde `{ semChave: true }` e a fonte diz que
  não está configurada — as outras duas continuam importando.

  O Client ID é público por natureza no OAuth, e mesmo assim fica do
  lado do servidor: embutido no bundle, ele é a COTA do projeto à vista
  de qualquer visitante.

  As duas aceitam `GET` além do `POST` que o app usa, para dar para
  conferir por fora. Com o JWT exigido, o navegador sozinho responde
  401 — a conferência passa a pedir a chave `anon`, que é pública e está
  no painel (Settings → API):

```bash
# busca por nome (o formulário da estante)
curl -H "Authorization: Bearer <sua-chave-anon>" \
  "https://<projeto>.supabase.co/functions/v1/buscar-tmdb?nome=Breaking%20Bad&tipo=serie"

# descoberta por gênero (a recomendação) — 18 é "Drama" no TMDB.
# Publicada, responde {"midia":"tv","descoberta":true,"resultados":[...]};
# na versão antiga, responde {"erro":"nome muito curto"}.
curl -H "Authorization: Bearer <sua-chave-anon>" \
  "https://<projeto>.supabase.co/functions/v1/buscar-tmdb?genero=18&tipo=serie"

# a lista pública de alguém no Trakt (a importação) — pede TRAKT_CLIENT_ID
curl -H "Authorization: Bearer <sua-chave-anon>" \
  "https://<projeto>.supabase.co/functions/v1/buscar-trakt?usuario=sean"
```

Sem a `buscar-mangaupdates` publicada o app **continua funcionando** — a busca
cai para MangaDex e AniList, como antes. O que muda é a qualidade do número.

A `buscar-mangadex` é diferente: **sem ela publicada, a busca de mangá não
funciona.** Ela era invocada pelo `capitulosService.js` sem estar versionada, e
quando não respondia a busca caía em três proxies CORS públicos —
api.codetabs.com, api.allorigins.win, corsproxy.org. Todo termo digitado passava
por um desses serviços, que não são nossos, e a resposta voltava para dentro do
app sem ninguém saber de onde tinha vindo.

Os proxies saíram do código e da CSP. É troca deliberada: melhor uma busca que
avisa que está fora do ar do que uma que manda o que a pessoa digitou para um
servidor qualquer.

## Extensão do Chrome

A extensão **não faz parte deste repositório** e não foi atualizada junto com a
migração. O que ela precisa saber:

| O que ela pode usar | Mudou com o React? |
|---|---|
| Endereço do site | **Não** — mesmo domínio |
| Projeto e chaves do Supabase | **Não** — mesmo projeto, mesma anon key |
| Chave da sessão no `localStorage` (`sb-<ref>-auth-token`) | **Não** — mesmo cliente `supabase-js` |
| Chaves de preferência (`estante:tab`, `estante:view`, `meta:alvo`…) | **Não** — os mesmos nomes |
| Link de estante pública (`?share=<id>`) | **Não** — continua igual |
| **HTML da página** (classes, ids, ordem dos elementos) | **Sim, completamente** |

Ou seja: se a extensão fala com o Supabase ou lê o `localStorage`, ela continua
funcionando. Se ela **lê ou injeta coisas na página** (`querySelector`,
*content script* mexendo no DOM), aí quebra — o HTML agora é gerado pelo React e
não tem relação com o do `legacy/app-atual/index.html`.

Duas chaves novas que o app antigo não tinha, caso sejam úteis para ela:
`sync:fila` (escritas guardadas offline) e `cache:obras:<user_id>` (cópia local
da estante).

## Onde está escrito o resto

Nem tudo cabe aqui, e o que não cabe tem endereço:

| Arquivo | Responde a |
|---|---|
| `PENDENTE.md` | o que está parado e esperando o quê — segredo, publicação, rotação de chave, decisão de produto. Cada item diz o que trava e o comando exato quando há um |
| `supabase/README-backup.md` | **leia este.** O painel diz "No backups": neste plano não há cópia automática nem *point-in-time*. O arquivo explica como fazer a cópia à mão e o que o `esquema-atual.sql` **não** salva (nenhuma linha de dado) |
| `supabase/README-push.md` | o push de capítulo novo, o `pg_cron` e o `x-cron-secret` |
| `supabase/EXCLUSAO-DE-CONTA.md` | o que some e o que fica quando alguém apaga a conta, decidido item a item |
| `docs/seguranca/SECURITY-PRODUCTION-CHECKLIST.md` | a revisão de segurança de 23/09/2026: o que já está no código e o que só existe como ação manual no painel |
| `supabase/CONSENTIMENTO-E-AUTORIA.md` | as correções DB-1 e DB-2 da revisão de 08/10/2026: consentimento da amizade e autoria das anotações |
| `docs/legal/PRIVACIDADE-RASCUNHO.md`, `docs/legal/TERMOS-RASCUNHO.md` | os rascunhos de privacidade e de termos de uso, de 07/10/2026 — nenhum aprovado nem publicado |
| `docs/seguranca/revisao-codigo-2026-09-13.md` | a revisão técnica de 13/09/2026: o que foi corrigido, área por área |
| `supabase/capacidade-medida.md` | quanto o banco aguenta, medido num PostgreSQL 16 — e o que fazer no dia em que apertar |
| `supabase/auto-hospedado/README.md` | sair do Supabase gerenciado: a instalação preparada, o teste de carga de até 5.000 pessoas logando e o roteiro da troca — nada disso em produção |
| `supabase/instalacao/README.md` | montar este banco do zero, e a prova de que dá |
| `docs/web/telas/README.md` | as capturas antes/depois, e o harness que as tira num navegador de verdade |
| `docs/web/AUDITORIA-REDESENHO.md`, `docs/web/ENTREGA-REDESENHO.md`, `docs/web/ENTREGA-ENTRADA.md` | o redesenho e a tela de entrada: o que foi olhado, o que mudou e por quê |
| `app-react/README.md` | a estrutura de pastas do app e o histórico da migração |
| `app-react/orcamento.json` | o teto de peso do bundle, e o motivo escrito de cada vez que ele subiu |
| `app-mobile/README.md` | o app nativo: o que já tem, o que falta para publicar e onde retomar |
| `docs/README.md` | o índice de tudo que mora em `docs/` |
| `supabase/README.md` | o índice do banco: cada `.sql` agrupado por assunto, as Edge Functions e as subpastas |
| `.github/FLUXOS.md` | cada fluxo do Actions: o que faz, quando roda e de qual parte (web, mobile, banco) ele cuida |
| `legacy/README.md` | a primeira versão, congelada: o que é e como abrir se precisar |
| `CONTRIBUTING.md` | branches, PRs, mensagens de commit, Dependabot e como apagar branch velha sem perder nada |
| `SECURITY.md` | o canal para avisar de falha de segurança e a lista do que nunca é versionado |
