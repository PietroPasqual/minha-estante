# Backup do banco — como fazer, e o que ele não cobre

O painel do projeto diz **"No backups"**. Não é um aviso decorativo: no
plano atual não existe cópia automática nem *point-in-time recovery*. Se
um `delete` sair errado, se o projeto for pausado e apagado por inatividade
ou se a conta se perder, **não há de onde restaurar**. Nada do que está no
repositório substitui isso.

Fazer a cópia leva uns dez minutos e precisa de um computador — não dá pelo
celular, porque o dump é um programa que se conecta ao banco, não uma
consulta que se cola no painel.

## O que já existe, e por que não basta

| arquivo | o que é | o que **não** é |
|---|---|---|
| `esquema-atual.sql` | retrato das 22 tabelas, chaves, índices, 20 funções e gatilhos, gerado do catálogo | não tem **uma linha de dado**, e não tem **policy nem grant** — o RLS mora nos `.sql` de cada assunto (`politicas-atuais.sql`, `feed-desligado.sql`, `fechar-anon.sql`…) |
| `backupService.js` | exportação de obras em JSON, dentro do app | é do **usuário**, para o usuário: sai só a estante dele, sem `id`, `user_id` nem `created_at`, e sem as outras 21 tabelas |
| backup automático do Supabase | — | não existe neste plano |

Ou seja: hoje dá para **recriar o esqueleto** do banco. Não dá para
recuperar nem um perfil, nem uma leitura, nem uma mensagem.

## O que precisa sair de lá

Cinco coisas, e só a primeira é o que as pessoas chamam de "backup":

1. **Os dados** — as 22 tabelas de `public` **e** `auth.users`. Sem os
   usuários do `auth`, todo `user_id` das outras tabelas aponta para
   ninguém e o banco restaurado é inútil.
2. **A estrutura e as policies** — vêm no mesmo dump da estrutura, e é a
   parte que o `esquema-atual.sql` não cobre.
3. **Os papéis** (`anon`, `authenticated`, `service_role` e os grants).
4. **Os arquivos** — buckets `avatars` e `capas`. São envios de gente,
   não têm origem em lugar nenhum. (`posts` existe desde o
   `posts-storage-setup.sql`, mas o Feed está desligado e nada no app
   escreve nele hoje.)
5. **Os segredos das Edge Functions** — `VAPID_PUBLIC_KEY`,
   `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. Não saem em dump nenhum; se
   forem perdidos, todo mundo que já assinou push precisa assinar de novo.

## Fazendo — banco

Precisa do **Docker rodando**: o `supabase db dump` executa o `pg_dump`
dentro de um contêiner, justamente para a versão bater com a do servidor.

**1. Pegue a senha do banco** em Painel → Settings → Database. Se não
lembrar, "Reset database password" ali mesmo.

**2. Monte a URL de conexão sem deixá-la no histórico do shell**:

```bash
read -rsp "senha do banco: " SENHA && echo
export DB_URL="postgresql://postgres:${SENHA}@db.SEU-REF.supabase.co:5432/postgres"
```

Troque `SEU-REF` pelo ref do projeto (está na URL do painel). Se a senha
tiver `@`, `#`, `/` ou `:`, ela precisa vir **codificada** na URL — o
jeito sem sofrimento é trocar por uma senha só de letras e números.

> Se `db.SEU-REF.supabase.co` não resolver, sua rede é só IPv4 e o host
> direto é só IPv6. Use o *pooler* em modo sessão, que é IPv4:
> `postgresql://postgres.SEU-REF:${SENHA}@aws-0-SUA-REGIAO.pooler.supabase.com:5432/postgres`
> (a string pronta está em Painel → Connect).

**3. Três arquivos, nesta ordem** — papéis, estrutura, dados:

```bash
mkdir -p ~/backups-estanty/$(date +%F) && cd ~/backups-estanty/$(date +%F)

npx supabase db dump --db-url "$DB_URL" -f papeis.sql    --role-only
npx supabase db dump --db-url "$DB_URL" -f estrutura.sql
npx supabase db dump --db-url "$DB_URL" -f dados.sql     --data-only --use-copy
```

Repare no diretório: **fora do repositório**, de propósito. O
`dados.sql` tem e-mail de todo mundo que se cadastrou.

## Fazendo — arquivos do Storage

O dump do Postgres traz a *lista* dos arquivos (a tabela
`storage.objects`), não os arquivos. Estes se baixam à parte. Rode de
dentro de `app-react/` (é onde o `@supabase/supabase-js` está instalado),
com a chave `service_role` do painel numa variável de ambiente —
**terminal, nunca o navegador, e nunca dentro do repositório**:

```bash
cd app-react
read -rsp "service_role key: " SR && echo
SUPABASE_URL="https://SEU-REF.supabase.co" SERVICE_ROLE="$SR" \
  DESTINO=~/backups-estanty/$(date +%F)/arquivos node - <<'JS'
import { createClient } from "@supabase/supabase-js";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const sb = createClient(process.env.SUPABASE_URL, process.env.SERVICE_ROLE);
const destino = process.env.DESTINO;

const PAGINA = 100;

async function baixarPasta(bucket, prefixo = "") {
  // Paginado de propósito: o list() devolve no máximo o `limit`, e sem
  // paginar um bucket com mais arquivos que isso sairia CORTADO — sem
  // erro nenhum, que é o pior jeito de um backup falhar.
  for (let offset = 0; ; offset += PAGINA) {
    const { data, error } = await sb.storage
      .from(bucket)
      .list(prefixo, { limit: PAGINA, offset });
    if (error) throw error;
    if (!data.length) return;

    for (const item of data) {
      const caminho = prefixo ? `${prefixo}/${item.name}` : item.name;
      // Sem `id` é pasta: o list() devolve arquivos e pastas misturados.
      if (!item.id) { await baixarPasta(bucket, caminho); continue; }
      const { data: blob, error: e2 } = await sb.storage.from(bucket).download(caminho);
      if (e2) throw e2;
      const alvo = join(destino, bucket, caminho);
      await mkdir(dirname(alvo), { recursive: true });
      await writeFile(alvo, Buffer.from(await blob.arrayBuffer()));
      console.log(alvo);
    }
    if (data.length < PAGINA) return;
  }
}

for (const bucket of ["avatars", "capas", "posts"]) await baixarPasta(bucket);
JS
```

## Conferindo — a parte que ninguém faz e é a que importa

Um dump que não restaura não é backup, é um arquivo grande. Duas
conferências, da mais barata para a que vale:

**Rápida.** Os três arquivos existem e não estão vazios, e o `dados.sql`
tem mesmo as tabelas grandes:

```bash
ls -lh papeis.sql estrutura.sql dados.sql
grep -c "^COPY public\." dados.sql      # tem que dar perto de 22
grep -c "^COPY auth.users" dados.sql    # tem que dar 1
```

Se a segunda contagem der **0**, o dump saiu só com `public` e os
usuários ficaram para trás. Nesse caso, um arquivo a mais:

```bash
npx supabase db dump --db-url "$DB_URL" -f dados-auth.sql --data-only --use-copy --schema auth
```

**A que vale.** Restaurar num Postgres local e contar linha por linha.
Antes, no painel do Supabase, tire as contagens **de produção**:

```sql
select table_name as tabela,
       (xpath('/row/c/text()',
              query_to_xml(format('select count(*) as c from public.%I', table_name),
                           false, true, '')))[1]::text::bigint as linhas
from information_schema.tables
where table_schema = 'public' and table_type = 'BASE TABLE'
order by table_name;
```

Depois, no computador:

```bash
docker run -d --name conferir-backup -e POSTGRES_PASSWORD=x -p 5433:5432 postgres:17
psql "postgresql://postgres:x@localhost:5433/postgres" -f estrutura.sql
psql "postgresql://postgres:x@localhost:5433/postgres" -f dados.sql
```

e rode **a mesma consulta acima** no banco local. As contagens têm que
bater. `psql` vai reclamar de papéis que não existem (`anon`,
`supabase_admin`) e de extensões da Supabase — isso é esperado num
Postgres cru e não invalida o dump; o que invalida é tabela faltando ou
contagem diferente.

Quando terminar: `docker rm -f conferir-backup`.

## Onde guardar

Fora do repositório, e em **dois** lugares — um disco só não é cópia.
O `.gitignore` tem `backups/` como cinto de segurança, mas o certo é o
arquivo nunca chegar perto da pasta do projeto: um `git add -A` distraído
publicaria o e-mail de todos os usuários num repositório.

O `dados.sql` comprime bem (`gzip dados.sql`, costuma cair para menos de
um décimo). Se for para nuvem, criptografe antes.

## Restaurando

Na ordem — papéis, estrutura, dados — contra a URL do banco novo:

```bash
psql "$DB_URL_NOVO" -f papeis.sql
psql "$DB_URL_NOVO" -f estrutura.sql
psql "$DB_URL_NOVO" -f dados-auth.sql   # se você precisou gerar este
psql "$DB_URL_NOVO" -f dados.sql
```

O `auth` vem antes de `public`: quase toda tabela aponta para
`auth.users`, e na ordem trocada as chaves estrangeiras recusam as linhas.

Depois, o que o dump não trouxe: os segredos das Edge Functions
(`README-push.md`, passo 3), o `supabase functions deploy` das três
funções em `supabase/functions/`, e os agendamentos do `pg_cron`
(`README-push.md`, passo 4).

## Com que frequência

Enquanto o app tem poucos usuários, **uma vez por mês** e **sempre antes
de rodar SQL que mexe em dado** (migração de coluna, `delete`, `update`
em massa) já muda o jogo — hoje o risco é perder tudo, não perder o
último mês. Quando houver gente de fora usando de verdade, o caminho
certo deixa de ser este arquivo e passa a ser plano pago com PITR.

## O que não foi verificado daqui

Os comandos acima são o fluxo documentado da CLI da Supabase, escritos
para este projeto (nomes de bucket, buckets que existem, tabelas). **Não
foram executados contra a produção** — a sessão que escreveu este arquivo
não tem a senha do banco nem alcança o servidor. A seção "Conferindo" não
é zelo: é o que transforma estas instruções em um backup de verdade, e
ela precisa passar na primeira vez que você rodar.
