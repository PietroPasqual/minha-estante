# docs/ — documentos do projeto, separados por área

Documentos de apoio: auditorias, entregas, rascunhos legais, capturas de
tela e as ferramentas que as tiram. **Nada aqui é lido pelo app em
produção** e nada aqui entra no build do site: o Cloudflare Pages só
constrói a pasta `app-react/`.

```
docs/
├── web/          o site (app-react): redesenho, entrada, bugs visuais,
│   ├── telas/    capturas antes/depois + harnesses do Playwright (o CI roda)
│   └── marca/    geradores do favicon e da imagem de prévia do link
├── seguranca/    checklist de produção, auditorias e revisões de código
└── legal/        rascunhos de privacidade e termos de uso
```

Os documentos do **app nativo** não moram aqui: ficam junto do código,
em [`app-mobile/docs/`](../app-mobile/docs/) (as decisões numeradas, o
roteiro de validação e onde retomar). Os do **banco** ficam em
[`supabase/`](../supabase/README.md).

O README da raiz explica o app; o [PENDENTE](../PENDENTE.md) diz o que
está parado; o [CONTRIBUTING](../CONTRIBUTING.md) e o
[SECURITY](../SECURITY.md) dizem como trabalhar e o que nunca versionar.

## `web/` — o site

| arquivo | o que é |
|---|---|
| [`AUDITORIA-REDESENHO.md`](web/AUDITORIA-REDESENHO.md) | o que foi olhado antes do redesenho responsivo |
| [`ENTREGA-REDESENHO.md`](web/ENTREGA-REDESENHO.md) | o que o redesenho mudou e por quê |
| [`ENTREGA-ENTRADA.md`](web/ENTREGA-ENTRADA.md) | a porta de entrada (login, cadastro, apresentação) — E1 a E11 |
| [`BUGS-VISUAIS.md`](web/BUGS-VISUAIS.md) | levantamento de bugs visuais em sete larguras, e a situação de cada um |
| [`VALIDACAO-DA-PREVIA.md`](web/VALIDACAO-DA-PREVIA.md) | roteiro de QA da sincronização e das gravações (PRs #336 e #337) |
| [`telas/`](web/telas/README.md) | capturas antes/depois e os harnesses do Playwright (`varredura.mjs`, `e2e-fila.mjs`, `capturar*.mjs`) que o CI também roda |
| [`marca/favicon.mjs`](web/marca/favicon.mjs) | gera os ícones do `app-react/public/` |
| [`marca/previa.mjs`](web/marca/previa.mjs) | gera a `previa.png`, a imagem que aparece quando o link é colado no WhatsApp/Discord |

Os scripts de `telas/` são chamados de dentro do `app-react/` (é de lá
que eles enxergam o Playwright instalado):

```bash
cd app-react
node ../docs/web/telas/varredura.mjs
```

Os fluxos `.github/workflows/varredura.yml` e `e2e-fila.yml` chamam
estes mesmos caminhos — se um arquivo de `telas/` mudar de lugar, os
dois mudam junto.

## `seguranca/` — revisões e auditorias

| arquivo | o que é |
|---|---|
| [`SECURITY-PRODUCTION-CHECKLIST.md`](seguranca/SECURITY-PRODUCTION-CHECKLIST.md) | checklist de produção e o registro datado de cada revisão (o que foi conferido, e onde) |
| [`AUDITORIA-2026-10-22-REVALIDADA.md`](seguranca/AUDITORIA-2026-10-22-REVALIDADA.md) | a auditoria de produção de outubro, conferida de novo em 26/11/2026: o que foi corrigido e o que ainda depende de você |
| [`revisao-codigo-2026-09-13.md`](seguranca/revisao-codigo-2026-09-13.md) | revisão técnica de 13/09/2026 |

## `legal/` — textos legais (rascunhos)

| arquivo | o que é |
|---|---|
| [`PRIVACIDADE-RASCUNHO.md`](legal/PRIVACIDADE-RASCUNHO.md) | política de privacidade — **rascunho**, não publicada |
| [`TERMOS-RASCUNHO.md`](legal/TERMOS-RASCUNHO.md) | termos de uso — **rascunho**, não publicado |

## Fora daqui, mas da mesma família

| arquivo | o que é |
|---|---|
| [`../supabase/README.md`](../supabase/README.md) | o índice do banco: cada `.sql` agrupado por assunto |
| [`../supabase/README-backup.md`](../supabase/README-backup.md) | backup do banco à mão, e o que ele não cobre |
| [`../supabase/README-push.md`](../supabase/README-push.md) | push de capítulo novo |
| [`../supabase/EXCLUSAO-DE-CONTA.md`](../supabase/EXCLUSAO-DE-CONTA.md) | o que some e o que fica quando alguém apaga a conta |
| [`../supabase/CONSENTIMENTO-E-AUTORIA.md`](../supabase/CONSENTIMENTO-E-AUTORIA.md) | consentimento da amizade e autoria das anotações |
| [`../supabase/capacidade-medida.md`](../supabase/capacidade-medida.md) | quanto o banco aguenta, medido |
| [`../supabase/instalacao/README.md`](../supabase/instalacao/README.md) | montar o banco do zero |
| [`../app-react/README.md`](../app-react/README.md) | estrutura do site e histórico da migração |
| [`../app-mobile/README.md`](../app-mobile/README.md) | o app nativo: o que já tem e onde retomar |
| [`../.github/FLUXOS.md`](../.github/FLUXOS.md) | cada fluxo do Actions: o que faz, quando roda e de qual parte ele cuida |
