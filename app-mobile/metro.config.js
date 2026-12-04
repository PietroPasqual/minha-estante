const { getDefaultConfig } = require("expo/metro-config");

// ---------- as molduras do site viajam em LZMA (Passo 16m, ADR 0067) ----------
// `assets/molduras/*.lzma` são a arte das molduras gerada do site
// (scripts/gerar-molduras.mjs). Sem a extensão na lista, o Metro tentaria
// ler o arquivo como código.
const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push("lzma");

module.exports = config;
