# Reserva própria do Estanty

Uma stack que **substitui o Supabase** sem mudar o app: o front continua usando
o `supabase-js`, só que apontando para `https://api.estanty.com.br`. A virada é
trocar **duas variáveis** no Cloudflare Pages.

```
Cloudflare Pages (front, igual)
        │  VITE_SUPABASE_URL = https://api.estanty.com.br
        ▼
   Caddy (HTTPS automático)
        ▼
   estanty-api  (reserva/api — código nosso, Node, ~1.100 linhas)
     ├─ /auth/v1      auth próprio     (bcrypt; as senhas atuais continuam valendo)
     ├─ /storage/v1   arquivos em disco (avatars, capas, posts — mesmas regras)
     ├─ /realtime/v1  WebSocket        (obras, mensagens, grupo_mensagens)
     ├─ /functions/v1 → funcoes        (as 7 Edge Functions, SEM alterar uma linha, em Deno)
     ├─ /rest/v1      → PostgREST      (software livre, independente do Supabase)
     └─ agendador     (os 3 jobs do pg_cron + push diário)
        ▼
   Postgres 17 ← montado pelo próprio repositório (supabase/instalacao/)
```

Peças de terceiros, todas livres e independentes da plataforma Supabase:
Postgres, PostgREST, Caddy, Deno. Auth, Storage, Realtime, gateway e cron são **código deste repositório**.

## O que foi testado, e o que não foi

| | |
|---|---|
| ✅ Testado (41 testes, `cd reserva/api && npm test`) | auth (cadastro, login, hash bcrypt do Supabase, confirmação/recuperação/troca de e-mail por link, refresh, JWT forjado/`alg:none`/expirado, rate limit, admin), storage (RLS por pasta, tipo pelo **conteúdo**, 5 MB, travessia de diretório), Realtime com o handshake do `supabase-js` real (RLS, vazamento entre contas, DELETE só ao dono), proxy do PostgREST, funções, CORS, cron |
| ✅ Testado | a lógica de conferência do `migrar-dados.sh` (tabela faltando / contagem diferente / usuários a menos **bloqueiam**), com `psql` falso |
| ⚠️ **Não testado** (o ambiente de desenvolvimento não tem Docker nem Postgres) | `docker compose up`; `sql/10-compat.sql` e `sql/20-realtime.sql` em Postgres real; a integração com o PostgREST de verdade; o `funcoes/runner.ts` no Deno; os scripts contra o Supabase real |

**Por isso o ensaio abaixo (parte A) é obrigatório antes de depender disto.** Ele
é feito para falhar cedo e sem afetar a produção. Espere ajustar 1–3 detalhes
no primeiro ensaio — é para isso que ele existe.

## Pré-requisitos

- Um servidor Linux com Docker (Hetzner/Contabo/Oracle/DigitalOcean), **2 GB de RAM** (1 GB aperta com Postgres + Deno), ~US$5/mês.
- DNS: registro **A** `api.estanty.com.br` → IP do servidor. Firewall: só 22, 80, 443.
- Os segredos que hoje estão no Supabase e **não dá para reler no painel**: `TMDB_KEY`, `TRAKT_CLIENT_ID`, `VAPID_*`, `CRON_SECRET` (se não tiver, gere novos; push precisa de VAPID igual ao antigo, senão todos reassinam).
- (opcional) conta no [Resend](https://resend.com) para e-mails de confirmação/recuperação.
- A string de conexão do Supabase (Painel → Connect) e a chave `service_role` (só para ler).

## A. Ensaio — pode fazer hoje, não toca a produção

```bash
git clone https://github.com/PietroPasqual/minha-estante && cd minha-estante/reserva

node scripts/gerar-chaves.mjs api.estanty.com.br     # cria .env (600) e mostra as 2 variáveis do Cloudflare
$EDITOR .env                                         # TMDB_KEY, VAPID_*, RESEND_API_KEY… (CONFIRMAR_EMAIL=false enquanto não houver Resend)

scripts/instalar-banco.sh                            # Postgres + banco do zero + compat
ORIGEM_DB_URL='postgresql://postgres:SENHA@db.REF.supabase.co:5432/postgres' \
  scripts/migrar-dados.sh                            # copia e CONFERE linha por linha; aborta se divergir
SUPABASE_URL=https://REF.supabase.co SERVICE_ROLE=eyJ… scripts/migrar-arquivos.sh

docker compose up -d --build                         # api, postgrest, funcoes, caddy

API=https://api.estanty.com.br ANON=<ANON_KEY do .env> \
EMAIL=voce@exemplo.com SENHA='sua senha atual' node scripts/verificar.mjs
```

O `verificar.mjs` precisa terminar com todos os itens ✔ (inclui **entrar com a senha
que você já tem**, ler a estante e assinar o Realtime). Depois:

1. No Cloudflare Pages, no ambiente **Preview**, ponha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` da reserva e abra um deploy de preview. Teste no app de verdade: entrar, marcar capítulo (e ver no segundo aparelho), chat, trocar foto, importar, apagar uma conta de teste.
2. Rode as provas de segurança do repositório contra o banco novo (devem passar como no CI):
   ```bash
   docker compose run --rm ferramentas -c 'for f in provas provas-seguranca provas-consentimento-autoria; do psql "postgres://postgres:$PGPASSWORD@postgres:5432/postgres" -v ON_ERROR_STOP=1 -f /repo/supabase/instalacao/$f.sql; done'
   ```
   (Elas terminam em `rollback`; o banco migrado não é alterado.)
3. `docker compose logs funcoes | grep '\[funcoes\]'` mostra quais funções subiram. `avisar-capitulos` só sobe com `VAPID_*` preenchidos.

## B. Virada — quando decidir (≈ 15 min)

O que for gravado no Supabase **depois** da cópia se perde. Por isso a cópia é feita
**na hora da virada**, e não antes:

1. Avise os usuários e, se puder, escolha um horário calmo.
2. Banco novo zerado: `docker compose down -v && scripts/instalar-banco.sh` (apaga a reserva do ensaio).
3. `scripts/migrar-dados.sh` e `scripts/migrar-arquivos.sh` (minutos, com ~20 MB). Só siga se terminar com **OK — todas as contagens batem**.
4. `docker compose up -d --build` e `node scripts/verificar.mjs`.
5. Cloudflare Pages → **Production** → `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` da reserva → *Retry deployment*.
6. Confira o site. **Todos precisam entrar de novo** (o navegador guarda a sessão por endereço); a senha é a mesma. A fila offline e o cache da estante ficam.
7. **Não apague o projeto do Supabase** por pelo menos duas semanas: pause-o. Voltar atrás nos primeiros minutos é só reverter as duas variáveis; depois disso a reserva já tem dados novos e voltar exigiria a migração no sentido contrário (não implementada).

## C. Operação

- **Backup da reserva** (diário, por cron no servidor): `AGE_RECIPIENT=age1… scripts/backup-reserva.sh` → `reserva/.backups/*.age`. Copie para **fora** do servidor (R2/Drive). Teste restaurar uma vez por mês (`pg_restore` num Postgres descartável).
- **Monitoramento**: aponte um monitor (UptimeRobot etc.) para `https://api.estanty.com.br/saude` (verifica o banco).
- **Logs**: `docker compose logs -f api`. Sem `RESEND_API_KEY`, os links de confirmação/recuperação aparecem aí — dá para repassar um link a quem esqueceu a senha.
- **Atualizar**: `git pull && docker compose up -d --build`. `docker compose pull` atualiza Postgres/PostgREST (leia as notas de versão do Postgres antes de trocar de versão **maior**).
- **Trocar as chaves** (`JWT_SECRET`): derruba todas as sessões. Faça de propósito.

## D. Limites assumidos (leia)

- **Um servidor só.** A reserva é *independente*, não *mais disponível*: sem backup externo ela é tão frágil quanto o "No backups" de hoje. O backup da seção C faz parte da solução.
- Refresh token **sem lista de revogação**: "sair" limpa o aparelho, mas um token roubado vale até expirar (60 dias) ou até a senha mudar. Para 75 contas é um trade-off aceito.
- Sem MFA, login social, telefone ou *magic link* (o app não usa nenhum).
- Realtime só nas tabelas `obras`, `mensagens`, `grupo_mensagens` (as que o app assina). Outra tabela: `TABELAS_REALTIME` + gatilho em `sql/20-realtime.sql`.
- Sem transformação de imagem (`/render/image`) — o app não usa.
- `interno.*` (limites de uso, votos do catálogo) **não é migrado**: são contadores e telemetria; recomeçam do zero.
- O CSP (`app-react/public/_headers`) já libera `api.estanty.com.br`. Outro domínio → edite o `connect-src` lá.
