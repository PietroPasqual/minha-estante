# Plano: banco reserva para poder desligar o Supabase

> **ATUALIZAÇÃO (29/10/2026): a reserva já está construída em [`reserva/`](../reserva/README.md).**
> Este documento é o raciocínio original (níveis 0/1/2). O que foi feito:
> **Nível 1 com auth próprio (1B)** — gateway Node (`reserva/api`, auth + storage +
> realtime + funções + cron, 41 testes com o `supabase-js` real), Postgres montado
> pelo `supabase/instalacao`, PostgREST, Caddy, Deno, scripts de migração com
> conferência e o roteiro "virar em ~15 min". O CSP já libera `api.estanty.com.br`.
> **Falta o ensaio com Docker** (ver "O que foi testado" no README da reserva).

Objetivo: se o Supabase for desligado (pausa, cobrança, perda de conta,
decisão sua), o Estanty volta ao ar **com os mesmos dados e as mesmas
contas**, numa infraestrutura que você controla.

Medido no projeto `minhaEstante` em 29/10/2026 (somente leitura):

| o que | valor |
|---|---|
| Banco | **19,6 MB** (Postgres 17) |
| Usuários em `auth.users` | **75** |
| Tabelas em `public` | 35 (obras 1.051 linhas, leituras 494, atividades 301, mensagens 60…) |
| Storage | avatars 13 arq. / 0,75 MB · capas 8 arq. / 3,4 MB · posts 1 arq. |
| Extensões | pg_cron, pgcrypto, supabase_vault, unaccent, uuid-ossp |
| Jobs do pg_cron | 3 |
| Edge Functions | 7 (`apagar-conta`, `avisar-capitulos`, `buscar-*`, `catalogo-verificado`) |

> Nota: o `README-backup.md` fala em "22 tabelas"; hoje são 35 em `public`
> (o retrato `esquema-atual.sql` é de agosto). A conferência de contagem
> do backup deve usar a consulta dinâmica, não o número 22.

## Como o app usa o Supabase (o que precisa ter substituto)

Tudo passa por **um único cliente**, `app-react/src/lib/supabase.js`
(`sb`). Isso é a melhor notícia do plano: trocar o destino é trocar uma
URL e uma chave, desde que o destino fale a mesma API.

| Recurso | Uso no app | Dificuldade de substituir |
|---|---|---|
| Postgres + RLS | ~28 tabelas via `.from()`, ~28 funções via `.rpc()`; a segurança **é** a RLS (`auth.uid()`) | Baixa — é Postgres puro; `supabase/instalacao/instalar.sh` já monta o banco do zero |
| API REST | PostgREST (`sb.from`, `sb.rpc`) | Baixa — PostgREST é software livre independente; a `sonda-local` já roda ele contra o banco do repositório |
| Auth | `signUp`, `signInWithPassword`, `resend`, `resetPasswordForEmail`, `onAuthStateChange`, `refreshSession` | **Média** — é a peça mais delicada (hashes de senha, e-mail de confirmação, JWT) |
| Storage | 3 baldes (`avatars`, `capas`, `posts`), upload/remove/list/URL pública | Média-baixa — 4 MB; só 2 serviços (`avatarService`, `capaService`) |
| Realtime | `postgres_changes` em 3 pontos: `useRealtimeObras`, `useMensagens`, `chatService` (chat de grupo) | Média — troca por polling curto ou SSE; o app já tem fila offline |
| Edge Functions | 7 funções Deno | Baixa — Deno roda em qualquer lugar (Deno Deploy, Cloudflare Workers com ajuste, VPS) |
| pg_cron | 3 jobs de retenção/limite | Baixa — cron do próprio servidor ou GitHub Actions |
| Vault | segredos VAPID (push) | Baixa — variáveis de ambiente |

## Três níveis — escolha até onde ir

### Nível 0 — Cópia fora do Supabase (fazer JÁ, é o seguro de vida)
Hoje o painel diz "No backups". Antes de qualquer reserva, os dados
precisam existir **fora** do Supabase, automaticamente.

- `pg_dump` completo (papéis, estrutura+policies, dados **incluindo
  `auth.users`**) + download dos 3 baldes + exportação dos segredos.
- Rodar por **GitHub Actions agendado** (semanal) ou na sua máquina,
  comprimir, **criptografar** (`age`) e guardar em **2 lugares**
  (ex.: Cloudflare R2 privado — você já usa Cloudflare — e um disco seu).
- **Teste de restauração** mensal num Postgres descartável (já há o
  roteiro em `README-backup.md`).
- Custo: ~zero. Esforço: 1 tarde. **Entregue neste PR:** `supabase/backup/`.

### Nível 1 — Reserva fria "pronta para ligar" (recomendado)
Uma stack própria, parada, que você liga em horas se precisar:

```
Cloudflare Pages (front, já existe)
        │  VITE_SUPABASE_URL aponta para…
        ▼
  Caddy/Nginx (HTTPS)
   ├─ /rest/v1  → PostgREST        (mesmo contrato do supabase-js)
   ├─ /auth/v1  → serviço de Auth  (ver abaixo)
   ├─ /storage  → Worker + R2      (buckets avatars/capas/posts)
   ├─ /realtime → SSE/polling próprio (3 hooks)
   └─ /functions→ Deno (as 7 funções)
        │
   Postgres 17 (VPS pequena, ex.: 1 vCPU/1 GB, ~US$5/mês)
```

- **Banco:** `instalar.sh` + `dados.sql`. Postgres 17 puro; as extensões
  (`pgcrypto`, `unaccent`, `uuid-ossp`, `pg_cron`) existem fora do
  Supabase. O prelúdio `00-preludio.sql` já recria `auth`, `storage`,
  `vault` e papéis.
- **API:** PostgREST apontando para esse Postgres. O front **não muda**.
- **Auth (decisão principal):**
  - *1A — GoTrue standalone* (o serviço de auth do Supabase, open source,
    roda sozinho): migração quase 1:1, mantém hashes e fluxo de e-mail.
    É o caminho de menor risco, mas é "peça do Supabase" rodando em casa.
  - *1B — Auth próprio* (pequeno serviço Node/Hono: cadastro, login com
    bcrypt — os hashes de `auth.users.encrypted_password` já são bcrypt —,
    emissão de JWT com `sub`/`role`, recuperação por e-mail via
    Resend/SMTP). ~400 linhas + testes. É o que você pediu ("algo
    próprio"), exige reescrever só `authService.js`/`useAuth.js` atrás do
    mesmo contrato.
- **Storage:** R2 + Worker que valida o JWT e mantém a regra "só a
  própria pasta". Trocar 2 arquivos de serviço.
- **Realtime:** `useRealtimeObras`/`useMensagens`/`chatService` viram
  polling de 5–10 s (ou SSE) quando `VITE_REALTIME=off`. Com 75 usuários,
  polling é mais que suficiente.
- **Funções:** mover as 7 para Deno Deploy/VPS; `publicar-funcoes.yml`
  ganha um segundo destino.
- **Virada:** mudar `VITE_SUPABASE_URL`/`ANON_KEY` no Cloudflare Pages e
  redeploy (minutos). Sessões antigas caem — todos precisam logar de novo
  (se o segredo JWT mudar).

### Nível 2 — Backend próprio completo (só se quiser largar o supabase-js)
Uma API própria (Node + Postgres) no lugar de PostgREST, com um adaptador
que imita `sb.from/rpc`. **Não recomendado agora:** ~930 usos de
`sb.*` em 318 arquivos e uma RLS que hoje faz a segurança sozinha; ao
reescrever, essa segurança passaria para código de aplicação. Só vale a
pena se o Nível 1 virar produção permanente.

## Recomendação

1. **Nível 0 agora** (script já incluído).
2. **Nível 1 com Auth 1B** em ~3 etapas, cada uma testável sem produção:
   1. Subir Postgres+PostgREST local com `instalar.sh` + dump real
      restaurado, e rodar `provas*.sql` e `sondar-rls.mjs` nele
      (a infraestrutura de teste já existe em `supabase/sonda-local`).
   2. Auth próprio + Storage em R2, com testes em `app-react/src/services`.
   3. Realtime por polling + funções em Deno, e **ensaio de virada**
      num domínio de preview (`reserva.estanty.com.br`).
3. Ensaio de recuperação semestral: restaurar do backup e abrir o app
   apontando para a reserva.

## Riscos e pegadinhas

- **`auth.users` é obrigatório** no dump; sem ele toda FK de `user_id`
  quebra (o README de backup já avisa).
- **Segredo JWT:** se a reserva usar outro, tokens atuais deixam de valer.
  Aceitável numa virada de emergência.
- **Segredos VAPID (push) não saem em dump** — guardar fora (gerenciador
  de senhas). Hoje `push_inscricoes` tem 0 linhas, impacto baixo.
- **E-mails** (confirmação/redefinição) hoje saem pelo Supabase; a
  reserva precisa de SMTP próprio.
- **Dados pessoais:** o backup tem e-mails de 75 pessoas — sempre
  criptografado e fora do repositório (LGPD; ver `docs/PRIVACIDADE-RASCUNHO.md`).
- **Nada aqui foi executado contra produção por escrita.** A única coisa
  feita nesta sessão no projeto foi uma consulta de leitura (contagens).

## Decisões que preciso de você

1. Onde guardar os backups: **Cloudflare R2** (recomendado), Google Drive
   ou disco local?
2. Reserva fria (Nível 1) em: VPS barata (Hetzner/Contabo/Oracle free),
   Fly.io, ou só na sua máquina por enquanto?
3. Auth da reserva: **GoTrue standalone (1A, rápido)** ou **auth próprio
   (1B, independente)**?
