# src/assets/

Recursos visuais que fazem parte do código (importados nos componentes):
SVGs, imagens locais, ícones, fontes.

## Diferença entre `src/assets/` e `public/`

- **src/assets/** → arquivos que você IMPORTA no código (`import logo from "./assets/logo.svg"`).
  O Vite otimiza e versiona esses arquivos no build.
- **public/** → arquivos servidos diretamente pela URL, sem processamento
  (ex.: `manifest.json`, `sw.js`, `favicon.ico`, os ícones do PWA, a
  `previa.png` do link compartilhado, e os arquivos que a Cloudflare lê —
  `_headers`, `_redirects`, `404.html`). Reservado só pra isso.

Por enquanto o app usa emojis como ícones (📚, 📺, 🌸...) e não tem imagens
locais — as capas das obras vêm de URLs externas. Quando precisar de um logo
ou ícone SVG próprio, coloque aqui.

**Atualização de 22/10/2026:** esta pasta continua só com este README, mas o
parágrafo acima envelheceu. Os ícones da interface são componentes SVG
desenhados em código (`components/Icons.jsx`, inclusive o `IconeTipo`,
que desenha o tipo da obra no card, no tile, na ficha e nos chips da
busca, onde antes iam os emojis); o emoji continua no `TIPOS` do
`lib/helpers.js` para texto puro, onde não há onde pendurar um SVG
(avisos, feed, a recomendação no chat). As capas ilustradas da demonstração são SVG importados, mas moram
junto da feature (`features/auth/capas/`), para descerem só com a
demonstração. As capas das obras seguem vindo de URLs externas.
