# A auditoria de produção de 21–22/10/2026, revalidada em 26/11/2026

A auditoria de outubro ficou numa branch que nunca foi mergeada
(`ccr-012c5581-1xv2p3`, hoje guardada na tag
`arquivo/ccr-012c5581-1xv2p3`). Em 26/11/2026 cada achado foi conferido
de novo, **só com leitura**, contra a `main`, o site no ar
(`estanty.com.br`), o banco de produção e o GitHub Actions. Nada foi
escrito em produção.

## O resumo

| # | achado de outubro | situação em 26/11/2026 | o que foi feito agora |
|---|---|---|---|
| 45 | A varredura de layout falha toda semana: o dublê de rede não conhecia a estante paginada, e o botão "Em alta" virou "For you" | **continuava quebrado.** As seis execuções agendadas desde 19/10 (a última em 23/11) falharam na `main` | **corrigido nesta branch** (o conserto de outubro, `50c5d98`). Rodado localmente: "nada a relatar", com os mesmos 9 casos pulados que o harness espera |
| — | A dica do Guia mandava para a "aba Em alta", que virou For you | **continuava errada** na `main` | **corrigido** (`d3ec135`), e o atalho "Abrir" da dica (`lib/dicasNoContexto.js`, que entrou na `main` depois da auditoria) passou a reconhecer o texto novo |
| 44 | As cinco políticas de `depoimentos` leem `auth.uid()` linha a linha | **continua** em produção (5 de 5, conferido no catálogo) e o `depoimentos.sql` da `main` ainda as escrevia assim | **repositório corrigido** (`0fe3378`): rodar o arquivo de novo não traz a forma lenta de volta. **Falta você** rodar o `supabase/rls-uma-vez-por-consulta.sql` no editor do painel (idempotente; só mexe nessas cinco) |
| 19 | A retenção da tabela `erros` está escrita e não foi aplicada | **continua**: 27 linhas, e não existe job `erros-faxina-*` no `pg_cron` | nada — é rodar as seções 1 e 2 do `supabase/erros-retencao.sql` no painel |
| 13 | A sonda de RLS do CI espera seis segredos | **continua**: na última execução da `main` (01/11) o passo durou 0 s, ou seja, pulou | nada — os segredos são cadastrados em *Settings → Secrets and variables → Actions* (lista no item 13 do `PENDENTE.md`) |
| 7 | Proteção contra senha vazada desligada | **continua** (o advisor de segurança acusa) | nada — é um botão do plano Pro do Supabase |
| 43 | O Web Analytics que a Cloudflare injeta é recusado pela CSP | **continua**: o `beacon.min.js` ainda é injetado no HTML e o `script-src` ainda não o aceita | nada — é decisão de privacidade: desligar a injeção no painel da Cloudflare, ou liberar no `_headers` |
| 47a | HSTS de só 30 dias | **continua**: `max-age=2592000`, sem `includeSubDomains` | nada — é configuração da Cloudflare (SSL/TLS → Edge Certificates) |
| 47b | Links do rodapé público com contraste 4,24:1 no tema claro | **continua**: `.link-btn` usa o `--acento` (`#DB392D`) sobre `#FBF7EF` = 4,24:1, abaixo dos 4,5:1 do WCAG AA | nada — é ajuste de cor; `#C4301F` daria 5,19:1 |
| 46 | Orçamento do bundle com 0,5 kB de folga | **o teto subiu** desde então; hoje a entrada pesa 257,1 kB contra 257,8 kB — folga de **0,7 kB** | nada — o aviso continua valendo para a próxima entrega |
| 48 | O PR #345 (`vite`) tira um `high` do `npm audit` | **o PR continua aberto**. `npm audit --omit=dev` segue em **zero**; com as de desenvolvimento são agora **5 high** (`vite`, `undici`, `brace-expansion`, `source-map-js` e, novo, `zod`) e 3 moderate | nada — mergear o #345 e os outros PRs do Dependabot resolve parte |

## O que já estava resolvido

| achado | conferido |
|---|---|
| A exclusão de conta estava "só no papel" | a função `apagar-conta` está publicada e `denuncias.denunciante_id` aceita nulo (`is_nullable = YES`) |
| `estanty.com` e `www` servindo uma cópia do site | respondem **301** para `https://estanty.com.br/` |
| Push de capítulo novo | o estado é o mesmo de outubro, e está descrito no topo do `supabase/README-push.md`: tabela vazia, função não publicada, sem `pg_net` |

## O que o advisor de segurança mostra hoje

Os mesmos quatro grupos de outubro: 13 tabelas com RLS e sem política
(todas de `interno` ou tabelas de serviço, de propósito), 6 funções
`SECURITY DEFINER` chamáveis sem login (as da estante pública e do
`nick_disponivel`, de propósito), a proteção de senha vazada desligada
e **31** funções `SECURITY DEFINER` chamáveis por quem está logado,
contra 30 em outubro. Essa função a mais ainda não foi identificada.
