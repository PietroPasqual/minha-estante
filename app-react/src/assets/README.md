# src/assets/

Recursos visuais que fazem parte do código (importados nos componentes):
SVGs, imagens locais, ícones, fontes.

## Diferença entre `src/assets/` e `public/`

- **src/assets/** → arquivos que você IMPORTA no código (`import logo from "./assets/logo.svg"`).
  O Vite otimiza e versiona esses arquivos no build.
- **public/** → arquivos servidos diretamente pela URL, sem processamento
  (ex.: `manifest.json`, `sw.js`, `favicon`). Reservado só pra isso.

O app usa emojis em alguns ícones (📚, 📺, 🌸...) e as capas das obras vêm
de URLs externas. A textura local da aura do Vampiro fica em `molduras/`,
com sua origem e uso documentados no README da pasta. Novos recursos visuais
importados pelo código também devem ficar aqui.
