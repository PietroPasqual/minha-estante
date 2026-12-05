# Segurança

## Achou uma falha?

Escreva para **estantycontato@gmail.com**, com "segurança" no assunto.
É o mesmo contato publicado em
[`/.well-known/security.txt`](app-react/public/.well-known/security.txt)
(RFC 9116), que é onde pesquisadores e ferramentas procuram primeiro.

Por favor, **não abra issue pública** descrevendo a falha antes de ela
ser corrigida, e não teste contra contas de outras pessoas.

## O que nunca entra no repositório

| o quê | onde mora de verdade |
|---|---|
| `.env` preenchido (qualquer pasta) | só na sua máquina; o modelo sem valor é o `app-react/.env.example` |
| `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` do site | variáveis do Cloudflare Pages (Production **e** Preview) |
| `service_role` do Supabase | em lugar nenhum fora do painel do Supabase e das Edge Functions — nunca no navegador |
| token e ref usados para publicar Edge Functions | *Settings → Secrets and variables → Actions* (`SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`) |
| chaves das APIs externas (TMDB, Trakt…) e o segredo do cron de push | segredos das Edge Functions, no painel do Supabase |
| chave Pix, tag de afiliado | `.env` / variáveis do Pages (`VITE_PIX_CHAVE`, `VITE_AMAZON_TAG`) |
| backup do banco | fora do git (`backups/` está no `.gitignore`): contém dado de usuário |
| e-mail ou dado pessoal de quem mantém o projeto | não é versionado; o contato público é o e-mail de suporte acima |

O `.gitignore` da raiz já recusa `.env*` (menos os `.env.example`),
`*.pem`, `*.key`, keystores e `service-account*.json`. Isso é a rede de
segurança, não a regra: antes de um commit, olhe o `git diff --staged`.

### A chave "anon/publishable" é segredo?

Não — e por isso mesmo ela pode ir para o bundle do site. Quem protege o
dado é a RLS do banco, ligada em toda tabela de `public` e conferida pela
sonda (`supabase/sondar-rls.mjs`). Ainda assim, nenhum arquivo do
repositório guarda o endereço ou a chave de produção: o app lê os dois
do ambiente, e o código congelado em `legacy/` vem com eles em branco.

## Se um segredo escapar para um commit

Apagar o arquivo num commit novo **não resolve**: o valor continua no
histórico, em todo clone e em todo fork.

1. **Gire o segredo primeiro** (painel do Supabase, do TMDB, etc.). Um
   segredo girado não vale nada, esteja onde estiver.
2. Depois, se quiser, limpe o histórico (`git filter-repo`) — isso
   reescreve a `main` e obriga todo mundo a clonar de novo, então só vale
   a pena para o que não dá para girar.

## Onde está o resto

- [`docs/seguranca/SECURITY-PRODUCTION-CHECKLIST.md`](docs/seguranca/SECURITY-PRODUCTION-CHECKLIST.md)
  — o checklist de produção e o registro de cada revisão.
- [`supabase/sonda-local/README.md`](supabase/sonda-local/README.md) —
  rodar a sonda de RLS sem tocar em produção.
- [`PENDENTE.md`](PENDENTE.md) — o que de segurança ainda espera alguém
  (segredo, rotação, decisão de plano).
