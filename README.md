# Estanty 📚

> O app se chamava **Minha Estante** e o repositório guardou o nome antigo.
> O produto, o domínio (`estanty.com.br`) e tudo que aparece na tela são Estanty.

Sua estante pessoal para acompanhar mangás, manhwas, séries, animes, doramas,
filmes e livros — com capítulos, notas, tags, favoritos, amigos, grupos e chat
em tempo real.

Site no ar: https://estanty.com.br

---

## O que tem neste repositório

```
app-react/     o app  ← é isto que está no ar
supabase/      SQL de configuração do banco e do storage
legacy/        a primeira versão, congelada (não é usada)
```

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

São 1497 testes em Vitest, cobrindo a lógica pura (`lib/`), a camada de dados
(`services/`), o estado global (`store/`) e as telas críticas. O GitHub Actions
roda `npm test` e `npm run build` a cada push — o resultado aparece no commit e
no PR.

## Publicar

**Cloudflare Pages**, a partir deste repositório. O domínio próprio
(`estanty.com.br`) sobe por aqui.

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

As duas últimas são opcionais e **o cartão de apoio some quando as duas
faltam** — que é o estado de quem clonar este repositório. Elas ficam aqui,
e não numa constante no código, porque a chave Pix costuma ser o CPF, o
telefone ou o e-mail de quem recebe: escrita num arquivo ela iria para o
GitHub e ficaria no histórico para sempre, mesmo depois de trocada. No
bundle ela é pública de qualquer forma — e precisa ser, é para as pessoas
copiarem.

O Vite as embute no JavaScript **no momento do build**, então mudar uma
delas exige um deploy novo — salvar no painel não basta.

> Sem essas duas, o build vai ao ar apontando para um endereço que não existe e
> o login falha com "Failed to fetch". O app mostra um aviso vermelho no topo
> explicando exatamente isso (`components/AvisoConfig.jsx`) — se ele aparecer,
> é isso.

O domínio já está registrado na mesma conta Cloudflare: depois que o Pages
publicar pelo menos uma vez, *Custom domains* no projeto cria o registro DNS
sozinho — não precisa copiar CNAME à mão.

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
- **Hospedagem:** Cloudflare Pages (domínio próprio `estanty.com.br`)

## Banco de dados

O `supabase/` guarda o SQL de configuração que dá para rodar no editor do
painel:

- **`conferir.sql`** — não muda nada: diz o que já está aplicado e o que falta
- **`rodar-tudo.sql`** — as correções e melhorias pendentes num arquivo só,
  com um relatório no fim dizendo o que ficou de pé. **É este que você roda.**
- `esquema-atual.sql` — retrato das 11 tabelas, funções, chaves e índices
- `politicas-atuais.sql` — retrato de todas as políticas RLS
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
- `erros.sql` — tabela onde os erros de produção caem, para revisar e rodar
- `perfil-avatar-setup.sql` — coluna de foto/bio e o balde `avatars`
- `push-setup.sql` — tabela de inscrições e a função de aviso
- `limpar-storage.sql` — faxina de fotos órfãs

Os dois "retratos" são registro do que está em produção, exportados do banco
(`information_schema`, `pg_policies`, `pg_constraint`, `pg_indexes`): servem
para revisar as regras de acesso lendo o repositório, sem abrir o painel. Para
um dump gerado pelo próprio Postgres, `npx supabase db dump`.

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
`avisar-capitulos` é chamada por cron com cabeçalho próprio, e publicar
tudo sem olhar é como se descobre a exceção em produção.

**Sem `--no-verify-jwt`, e isso mudou.** As funções de catálogo gastam
cota de API e falam com serviços de fora em nome deste projeto; quem só
tivesse o endereço podia usá-las à vontade. Quem as chama é o formulário
da estante, que só existe depois do login, então exigir o token não tira
nada de ninguém. Publicar com a flag desfaz isso.

- `avisar-capitulos` — agendada por cron, manda push de capítulo novo.
  Exige o cabeçalho `x-cron-secret`; ver `supabase/README-push.md`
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
