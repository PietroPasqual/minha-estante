// Gerado por scripts/gerar-molduras.mjs a partir dos fontes do site. Não editar à mão.
/* eslint-disable @typescript-eslint/no-require-imports */
export const IMPRESSAO_DIGITAL = "3eb23ce60dc6477a95b052516be7f5ac6a24d7284354867cb539e9c8a88422c2";

export const ARTES = {
  anel: require("../../../assets/molduras/anel.svg.lzma"),
  pontilhada: require("../../../assets/molduras/pontilhada.svg.lzma"),
  tracejada: require("../../../assets/molduras/tracejada.svg.lzma"),
  "anel-duplo": require("../../../assets/molduras/anel-duplo.svg.lzma"),
  serrilha: require("../../../assets/molduras/serrilha.svg.lzma"),
  cantos: require("../../../assets/molduras/cantos.svg.lzma"),
  brilho: require("../../../assets/molduras/brilho.svg.lzma"),
  chama: require("../../../assets/molduras/chama.svg.lzma"),
  orelhas: require("../../../assets/molduras/orelhas.svg.lzma"),
  sombra: require("../../../assets/molduras/sombra.svg.lzma"),
  soneca: require("../../../assets/molduras/soneca.svg.lzma"),
  arvore: require("../../../assets/molduras/arvore.svg.lzma"),
  vampiro: require("../../../assets/molduras/vampiro.svg.lzma"),
  inverno: require("../../../assets/molduras/inverno.svg.lzma"),
} as const satisfies Record<string, number>;

// A cor de cada id da paleta do site (`lib/paletaPerfil.js`): a variação
// de cada tema e, no Preto e no Branco, a cor pura da moldura e o fio.
export const PALETA: Record<
  string,
  { claro: string; escuro: string; moldura?: { cor: string; contorno: string } }
> = {
  carmim: {
    claro: "#AB2A1C",
    escuro: "#E25E50",
  },
  terracota: {
    claro: "#8C4617",
    escuro: "#D76B23",
  },
  ambar: {
    claro: "#725913",
    escuro: "#AB851C",
  },
  oliva: {
    claro: "#466510",
    escuro: "#6A9A19",
  },
  floresta: {
    claro: "#116937",
    escuro: "#1A9E53",
  },
  jade: {
    claro: "#10655A",
    escuro: "#199A88",
  },
  oceano: {
    claro: "#156384",
    escuro: "#2094C5",
  },
  anil: {
    claro: "#214ECA",
    escuro: "#6184E5",
  },
  violeta: {
    claro: "#7028DC",
    escuro: "#A273E8",
  },
  ameixa: {
    claro: "#991AA2",
    escuro: "#D84BE2",
  },
  orquidea: {
    claro: "#A71B74",
    escuro: "#E250AD",
  },
  vinho: {
    claro: "#AF1D44",
    escuro: "#E4587E",
  },
  preto: {
    claro: "#181410",
    escuro: "#8F887D",
    moldura: {
      cor: "#0B0907",
      contorno: "#F1EADC",
    },
  },
  branco: {
    claro: "#776F65",
    escuro: "#F1EADC",
    moldura: {
      cor: "#FFFFFF",
      contorno: "#181410",
    },
  },
};

export const FOGO_VIVO: number = require("../../../assets/molduras/viva.js.lzma");
