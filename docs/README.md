# docs/ — o que mora aqui

Documentos de apoio: auditorias, entregas, rascunhos legais e as capturas
de tela. Nada aqui é lido pelo app em produção; os scripts `.mjs` são
ferramentas rodadas à mão ou pelo CI.

O README da raiz explica o app; o [PENDENTE](../PENDENTE.md) diz o que
está parado; o [CONTRIBUTING](../CONTRIBUTING.md) e o
[SECURITY](../SECURITY.md) dizem como trabalhar e o que nunca versionar.

## Segurança e revisões

| arquivo | o que é |
|---|---|
| [`SECURITY-PRODUCTION-CHECKLIST.md`](SECURITY-PRODUCTION-CHECKLIST.md) | checklist de produção e o registro datado de cada revisão (o que foi conferido, e onde) |
| [`AUDITORIA-2026-10-22-REVALIDADA.md`](AUDITORIA-2026-10-22-REVALIDADA.md) | a auditoria de produção de outubro, conferida de novo em 26/11/2026: o que foi corrigido e o que ainda depende de você |
| [`revisao-codigo-2026-09-13.md`](revisao-codigo-2026-09-13.md) | revisão técnica de 13/09/2026 |
| [`VALIDACAO-DA-PREVIA.md`](VALIDACAO-DA-PREVIA.md) | roteiro de QA da sincronização e das gravações (PRs #336 e #337) |

## Redesenho e telas

| arquivo | o que é |
|---|---|
| [`AUDITORIA-REDESENHO.md`](AUDITORIA-REDESENHO.md) | o que foi olhado antes do redesenho responsivo |
| [`ENTREGA-REDESENHO.md`](ENTREGA-REDESENHO.md) | o que o redesenho mudou e por quê |
| [`ENTREGA-ENTRADA.md`](ENTREGA-ENTRADA.md) | a porta de entrada (login, cadastro, apresentação) — E1 a E11 |
| [`VALIDACAO-UX-UI.md`](VALIDACAO-UX-UI.md) | as oito melhorias de UX/UI propostas em 12/2026, conferidas contra o código: o que já existia, o que foi feito (faixa Para retomar, card mais limpo, vista Capas da pública) e o que ficou de fora, com o motivo |
| [`BUGS-VISUAIS.md`](BUGS-VISUAIS.md) | levantamento de bugs visuais em sete larguras, e a situação de cada um |
| [`telas/`](telas/README.md) | capturas antes/depois e os harnesses do Playwright (`varredura.mjs`, `e2e-fila.mjs`, `capturar*.mjs`) que o CI também roda |

## Textos legais (rascunhos)

| arquivo | o que é |
|---|---|
| [`PRIVACIDADE-RASCUNHO.md`](PRIVACIDADE-RASCUNHO.md) | política de privacidade — **rascunho**, não publicada |
| [`TERMOS-RASCUNHO.md`](TERMOS-RASCUNHO.md) | termos de uso — **rascunho**, não publicado |

## Marca

| arquivo | o que é |
|---|---|
| [`marca/favicon.mjs`](marca/favicon.mjs) | gera os ícones do `app-react/public/` |
| [`marca/previa.mjs`](marca/previa.mjs) | gera a `previa.png`, a imagem que aparece quando o link é colado no WhatsApp/Discord |

## Fora daqui, mas da mesma família

| arquivo | o que é |
|---|---|
| [`../supabase/README-backup.md`](../supabase/README-backup.md) | backup do banco à mão, e o que ele não cobre |
| [`../supabase/README-push.md`](../supabase/README-push.md) | push de capítulo novo |
| [`../supabase/EXCLUSAO-DE-CONTA.md`](../supabase/EXCLUSAO-DE-CONTA.md) | o que some e o que fica quando alguém apaga a conta |
| [`../supabase/CONSENTIMENTO-E-AUTORIA.md`](../supabase/CONSENTIMENTO-E-AUTORIA.md) | consentimento da amizade e autoria das anotações |
| [`../supabase/capacidade-medida.md`](../supabase/capacidade-medida.md) | quanto o banco aguenta, medido |
| [`../supabase/instalacao/README.md`](../supabase/instalacao/README.md) | montar o banco do zero |
| [`../app-react/README.md`](../app-react/README.md) | estrutura do app e histórico da migração |
