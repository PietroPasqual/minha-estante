# src/assets/

Recursos visuais que fazem parte do código (importados nos componentes):
SVGs, imagens locais, ícones, fontes.

## Diferença entre `src/assets/` e `public/`

- **src/assets/** → arquivos que você IMPORTA no código (`import logo from "./assets/logo.svg"`).
  O Vite otimiza e versiona esses arquivos no build.
- **public/** → arquivos servidos diretamente pela URL, sem processamento
  (ex.: `manifest.json`, `sw.js`, `favicon`). Reservado só pra isso.

Por enquanto o app usa emojis como ícones (📚, 📺, 🌸...) e não tem imagens
locais — as capas das obras vêm de URLs externas. Quando precisar de um logo
ou ícone SVG próprio, coloque aqui.
