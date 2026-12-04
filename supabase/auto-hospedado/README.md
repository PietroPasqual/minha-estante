# Supabase auto-hospedado para o Estanty

Escrito em 03/12/2026, para responder com número a pergunta "o site
aguenta 10 mil pessoas logando ao mesmo tempo?" e deixar pronto o
caminho para sair do Supabase gerenciado, se um dia for a hora.

**Nada aqui está em produção.** O site continua no Supabase gerenciado.
Esta pasta é a preparação: os arquivos, o roteiro e as medições.

## Por que sair do gerenciado resolve (e por que só isso não resolve)

O que trava primeiro não é o banco, é o **Realtime**: cada pessoa com o
app aberto é um websocket, e o plano limita quantos ficam abertos ao
mesmo tempo (200 no Free, 500 no Pro com teto de gasto). Ver
[../capacidade-medida.md](../capacidade-medida.md).

Auto-hospedado, o limite deixa de ser do plano e passa a ser da máquina.
**Mas a instalação oficial vem com os mesmos 200 do Free.** Foi o achado
mais importante desta medição (abaixo), e o `docker-compose.estanty.yml`
existe principalmente por causa dele.

## O que tem aqui

| Arquivo | O que é |
|---|---|
| `preparar.sh` | Baixa a instalação **oficial** do Supabase na versão fixada (`self-hosted/v0.8.6`), põe ao lado os ajustes e as Edge Functions do Estanty, e cria o `.env` com segredos novos. Não sobe nada. |
| `docker-compose.estanty.yml` | Os ajustes do Estanty por cima do compose oficial, sem editá-lo. Cada um veio de uma medição. |
| `carga/abrir-o-app.js` | O teste de carga (k6): N pessoas fazendo exatamente o que o app faz ao logar. |

E, fora desta pasta, uma correção que a montagem descobriu:
`../realtime-publicacao.sql` (ver "Achados").

## O que o app faz ao logar — gravado, não deduzido

O build do app foi apontado para o Supabase auto-hospedado e aberto num
Chromium; cada pedido ao servidor foi gravado do login até a tela
assentar. Uma pessoa abrindo o app custa:

| | quantos |
|---|---|
| `POST /auth/v1/token` (o login, com bcrypt da senha) | 1 |
| consultas ao `/rest/v1`, em três levas | 16 (+1 de anotações quando a estante não está vazia) |
| websocket do Realtime | 1, com 2 canais (`obras-<eu>`, `msgs-<eu>`) |

O app funcionou inteiro contra o auto-hospedado: login, estante,
os dois canais aceitos, nenhum erro no console. O teste de carga repete
essa mesma sequência.

## O que foi medido

Máquina de teste: **4 núcleos e 15 GB, com o gerador de carga rodando
na mesma máquina** que o Supabase. É menor que um servidor de produção e
divide a CPU com quem gera a carga — os números servem para ver
**onde aperta e o que cresce**, não como promessa de tempo.

Cada pessoa: entra, carrega o app e fica com ele aberto (websocket vivo,
batimento a cada 25 s) por 60–90 s.

| pessoas | entrando em | limites | login ok | consultas ok | tempo real ok | app pronto (p95) |
|---|---|---|---|---|---|---|
| 300 | 20 s | **oficiais** | 100% | 100% | **66,7% (200 de 300)** | 0,19 s |
| 300 | 20 s | Estanty | 100% | 100% | 100% | 0,15 s |
| 2.000 | 60 s | Estanty | 100% | 100% (32.000) | 100% | 1,14 s |
| 5.000 | 120 s | Estanty | **73,5%** | 100% (58.816) | 100% | 9,55 s |

Os 26,5% de login que falharam em 5.000 (1.324 pessoas) foram todos o
mesmo erro: **504 depois de 10 s de fila** no serviço de login
(`request_timeout` do GoTrue). Quem entrou teve tudo — nenhuma consulta e
nenhum canal falhou. A máquina estava no teto (~400% de CPU somando
tudo; o `auth` sozinho em 239%), e o banco seguia em 56%.

Uma primeira rodada de 5.000 foi descartada: rodou junto com a suíte de
testes do app na mesma máquina, e foi ela que revelou o achado 2 (o
gateway caiu). A que está na tabela rodou sozinha, com o achado 2
corrigido e `--no-connection-reuse` no k6 — ver "Teste de carga".

**Onde foi a CPU no pico de 2.000** (de 400% disponíveis):

| serviço | CPU | memória |
|---|---|---|
| `auth` (login) | **226%** | 23 MiB |
| gerador de carga (k6) | 107% | 1,1 GiB |
| `db` (Postgres) | 56% | 342 MiB |
| `rest` (PostgREST) | 47% | 77 MiB |
| gateway (Envoy) | 36% | 412 MiB |
| `realtime` | 25% | 489 MiB |

**O gargalo de muita gente logando junto é a CPU do serviço de login.**
Conferir senha com bcrypt é caro de propósito; o banco e o Realtime
ficaram folgados. Daí sai o dimensionamento abaixo.

## Achados

1. **A instalação oficial limita o Realtime como o plano Free.** O
   tenant nasce com 200 conexões simultâneas e 100 entradas em canal por
   segundo. Medido: 300 pessoas, 200 com tempo real, 100 recusadas
   (`ConnectionRateLimitReached`). E não adianta `update` em
   `_realtime.tenants`: com `SEED_SELF_HOST=true` o Realtime recria o
   tenant a cada inicialização. O certo são as variáveis
   `TENANT_MAX_*`, no `docker-compose.estanty.yml`.
2. **Limite de arquivos abertos — o que derrubou tudo.** Cada conexão é
   um arquivo aberto, e o **gateway** (Envoy, por onde passa tudo) gasta
   dois por conexão. O oficial não dá limite nenhum a ele: herda o do
   Docker da máquina. Medido com 5.000 pessoas e teto de 20 mil:
   `Too many open files`, o Envoy caiu, reiniciou sozinho em 1 s e
   **derrubou todo mundo de uma vez** — login, consultas e websockets.
   O Realtime (oficial: 10 mil, menos que a meta) e o pooler (pede 100
   mil e **morre em laço** se o contêiner não deixar) têm o mesmo
   problema. Os três ganham `ulimits` no compose do Estanty. Depois de
   subir, conferir que pegou:
   `docker exec supabase-envoy sh -c 'ulimit -n'` deve dizer 200000.
3. **O banco montado pelo repositório não publicava nada no Realtime.**
   O `esquema-atual.sql` só anota, em comentário, quais tabelas estão na
   publicação `supabase_realtime`. Resultado: o canal confirma a
   assinatura e nunca recebe evento, sem erro nenhum. Corrigido com
   `../realtime-publicacao.sql` (idempotente; em produção não muda nada),
   já na `instalacao/ordem.txt`.
4. **A CSP do site só deixa falar com `*.supabase.co`.** O `connect-src`
   de `app-react/public/_headers` precisa ganhar o domínio novo
   (`https://` e `wss://`) no dia da troca — senão o site abre e não
   conecta em nada, e o erro só aparece no console.
5. **Docker Hub limita download anônimo** (deu 429 aqui). As imagens do
   Supabase também estão em `public.ecr.aws/supabase/…`; ver "Subir".

## Dimensionamento para 10 mil pessoas

Estimativa a partir das medições acima — **confirmar com o teste de
carga no servidor de verdade**, gerado de outra máquina:

- **Login**: esta máquina aguenta **~30–35 logins por segundo**, com
  ~2,4 núcleos no `auth` — uns 14 por segundo por núcleo. Acima disso a
  fila passa de 10 s e o login falha (medido em 5.000).
  - 10 mil **no mesmo minuto** (~170/s): **na ordem de 12 núcleos só
    para o login**.
  - 10 mil **ao longo de 10 minutos** (~17/s, o mais comum): ~2 núcleos.

  "Ao mesmo tempo" muda a conta por um fator 10. E login só acontece ao
  entrar: quem já está logado não passa por ele de novo (a sessão se
  renova sozinha). O pico de verdade é **o dia da troca**, quando todo
  mundo precisa entrar de novo — ver "A troca".
- **Websockets**: 2.000 abertos custaram ~0,5 GiB e pouca CPU no
  Realtime. 10 mil devem caber em 2–4 GiB; o limite real é o de
  arquivos abertos, já ajustado.
- **Banco**: folgado em 2.000 (56% de um núcleo). Para 10 mil, uma
  máquina própria para o Postgres com 4 núcleos e 8–16 GB, separada da
  máquina dos serviços.

## Subir

```bash
# 1. num servidor com Docker (não no seu computador, não em produção ainda)
supabase/auto-hospedado/preparar.sh /srv/supabase-estanty
cd /srv/supabase-estanty

# 2. editar o .env: endereços (SUPABASE_PUBLIC_URL, API_EXTERNAL_URL,
#    SITE_URL), SMTP_* e os segredos das Edge Functions no fim

# 3. HTTPS: a instalação oficial traz o Caddy pronto
#    (PROXY_DOMAIN no .env, e acrescentar docker-compose.caddy.yml ao
#    COMPOSE_FILE do .env)

# 4. subir
docker compose pull      # se der 429, ver abaixo
docker compose up -d
```

Se o Docker Hub recusar (429), baixe do espelho da AWS e dê o nome que
o compose espera, imagem por imagem:

```bash
docker pull public.ecr.aws/supabase/gotrue:v2.199.0
docker tag  public.ecr.aws/supabase/gotrue:v2.199.0 supabase/gotrue:v2.199.0
```

## O banco

**Para teste** (banco vazio, como o desta medição): rodar a instalação do
repositório como `supabase_admin`, sem o prelúdio — o Supabase já traz
`auth` e `storage` de verdade:

```bash
supabase/instalacao/instalar.sh "postgres://supabase_admin:<POSTGRES_PASSWORD>@<host>:5432/postgres" --sem-preludio
```

**Para a migração de verdade**, o caminho é o do guia oficial
["Restore a Platform Project to Self-Hosted"](https://supabase.com/docs/guides/self-hosting/restore-from-platform):
`supabase db dump` (CLI, não `pg_dump` cru) em três arquivos — papéis,
esquema e dados — e `psql` no servidor novo. Lido em 03/12/2026; o guia
manda, e esta lista acrescenta o que ele não cobre:

- **Extensões**: produção usa `pg_cron`, `pg_stat_statements`,
  `pgcrypto`, `supabase_vault`, `unaccent`, `uuid-ossp`. Ligar no
  servidor novo antes de restaurar.
- **`pg_cron`**: o guia não fala dele. Listar `select * from cron.job`
  em produção antes, conferir depois.
- **Publicação do Realtime**: o guia não fala dela. Depois de
  restaurar, rodar `../realtime-publicacao.sql` (não faz mal se já
  estiver certa) e conferir que `amizades, grupo_mensagens, mensagens,
  obras` aparecem em `pg_publication_tables`.
- **Arquivos do Storage**: o guia diz que não vão no dump. Hoje são 4
  buckets (`avatars`, `capas`, `posts`, `banners`), 22 arquivos, ~4 MB.
- **Edge Functions**: o `preparar.sh` já as copia; os segredos vão no
  `.env`.
- **Contas**: `auth.users` vai no dump. Conferir no ensaio que uma conta
  real entra com a senha de sempre antes de marcar a troca.

## A troca

1. **Ensaio completo** num servidor novo, com uma cópia do banco: o
   site apontado para ele (um deploy de preview da Cloudflare com as
   duas variáveis trocadas), login, estante, chat e tempo real.
2. **Teste de carga no servidor novo**, de outra máquina (abaixo).
3. **Janela curta**: avisar no app, congelar escrita, dump final,
   restaurar, trocar no painel da Cloudflare `VITE_SUPABASE_URL` e
   `VITE_SUPABASE_ANON_KEY`, e o `connect-src` do `_headers` (achado 4).
4. **Todo mundo entra de novo uma vez.** O guia oficial diz que os
   tokens do Supabase gerenciado não valem no auto-hospedado. É o
   maior pico de login que o servidor vai ver: dimensione o `auth` para
   ele (ver "Dimensionamento") e prefira um horário de pouco movimento. A
   anotação offline (`sync:fila`) de quem estava sem rede sobe depois
   do novo login, porque fica no aparelho.
5. Manter o projeto gerenciado parado, sem apagar, até ter certeza.

## Teste de carga

```bash
k6 run -e URL=https://<servidor-novo> -e ANON_KEY=<anon> \
       -e SERVICE_ROLE_KEY=<service_role> \
       -e PESSOAS=10000 -e ESPALHAR=60 -e PERMANENCIA=120 \
       carga/abrir-o-app.js
```

- **Nunca contra produção.** Ele cria contas `carga-<n>@teste.local`
  (pela chave `service_role`) e grava meta semanal nelas.
- No servidor de ensaio, rode **sem** `--no-connection-reuse`: com
  reuso, cada pessoa mantém as conexões abertas como o navegador, e é
  isso que mede o limite de arquivos do gateway (achado 2). Aqui ele
  foi usado na rodada de 5.000 porque esta máquina não deixa passar de
  20 mil arquivos por processo, e a pergunta era o login.
- **Gere a carga de outra máquina, não do servidor.** Aqui o k6 usou um
  núcleo e 1,1 GiB para 2.000 pessoas; para 10 mil, uma máquina própria
  ou o k6 distribuído.
- Tudo saindo de UM IP esbarra nos limites por IP do login quando a
  carga for grande — no teste, suba-os no `.env` do servidor de ensaio;
  em produção, deixe-os como estão e configure o proxy para repassar o
  IP real de quem acessa.
- Os limites que valem (`thresholds` no script): 99% de login, consultas
  e canais ok, e o app pronto em menos de 3 s para 95% das pessoas.
