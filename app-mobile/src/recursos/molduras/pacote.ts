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

// A versão parada do site, quando ela não é a viva com o relógio no zero.
export const PARADAS: Partial<Record<keyof typeof ARTES, number>> = {
  pontilhada: require("../../../assets/molduras/pontilhada.parada.svg.lzma"),
  tracejada: require("../../../assets/molduras/tracejada.parada.svg.lzma"),
  serrilha: require("../../../assets/molduras/serrilha.parada.svg.lzma"),
  cantos: require("../../../assets/molduras/cantos.parada.svg.lzma"),
  orelhas: require("../../../assets/molduras/orelhas.parada.svg.lzma"),
  soneca: require("../../../assets/molduras/soneca.parada.svg.lzma"),
  arvore: require("../../../assets/molduras/arvore.parada.svg.lzma"),
  vampiro: require("../../../assets/molduras/vampiro.parada.svg.lzma"),
  inverno: require("../../../assets/molduras/inverno.parada.svg.lzma"),
};

// A cor de cada id da paleta do site (`lib/paletaPerfil.js`): a variação
// de cada tema e, no Preto e no Branco, a cor pura da moldura e o fio.
export const PALETA: Record<
  string,
  { nome: string; claro: string; escuro: string; moldura?: { cor: string; contorno: string } }
> = {
  carmim: {
    nome: "Carmim",
    claro: "#AB2A1C",
    escuro: "#E25E50",
  },
  terracota: {
    nome: "Terracota",
    claro: "#8C4617",
    escuro: "#D76B23",
  },
  ambar: {
    nome: "Âmbar",
    claro: "#725913",
    escuro: "#AB851C",
  },
  oliva: {
    nome: "Oliva",
    claro: "#466510",
    escuro: "#6A9A19",
  },
  floresta: {
    nome: "Floresta",
    claro: "#116937",
    escuro: "#1A9E53",
  },
  jade: {
    nome: "Jade",
    claro: "#10655A",
    escuro: "#199A88",
  },
  oceano: {
    nome: "Oceano",
    claro: "#156384",
    escuro: "#2094C5",
  },
  anil: {
    nome: "Anil",
    claro: "#214ECA",
    escuro: "#6184E5",
  },
  violeta: {
    nome: "Violeta",
    claro: "#7028DC",
    escuro: "#A273E8",
  },
  ameixa: {
    nome: "Ameixa",
    claro: "#991AA2",
    escuro: "#D84BE2",
  },
  orquidea: {
    nome: "Orquídea",
    claro: "#A71B74",
    escuro: "#E250AD",
  },
  vinho: {
    nome: "Vinho",
    claro: "#AF1D44",
    escuro: "#E4587E",
  },
  preto: {
    nome: "Preto",
    claro: "#181410",
    escuro: "#8F887D",
    moldura: {
      cor: "#0B0907",
      contorno: "#F1EADC",
    },
  },
  branco: {
    nome: "Branco",
    claro: "#776F65",
    escuro: "#F1EADC",
    moldura: {
      cor: "#FFFFFF",
      contorno: "#181410",
    },
  },
};

// O catálogo do site (`lib/molduras.js`), na ordem da grade: o nome e
// como se ganha — uma conquista, uma sequência de dias ou só de presente.
export const MOLDURAS: readonly {
  id: string;
  nome: string;
  requisito: { conquista?: string; streak?: number; cortesia?: boolean };
}[] = [
  {
    id: "anel",
    nome: "Anel",
    requisito: {
      conquista: "primeira-pagina",
    },
  },
  {
    id: "pontilhada",
    nome: "Grade",
    requisito: {
      conquista: "colecionador",
    },
  },
  {
    id: "tracejada",
    nome: "Tracejada",
    requisito: {
      streak: 7,
    },
  },
  {
    id: "anel-duplo",
    nome: "Joia",
    requisito: {
      conquista: "maratonista",
    },
  },
  {
    id: "serrilha",
    nome: "Janela",
    requisito: {
      conquista: "biblioteca",
    },
  },
  {
    id: "cantos",
    nome: "Cantos",
    requisito: {
      streak: 30,
    },
  },
  {
    id: "brilho",
    nome: "Neon",
    requisito: {
      conquista: "lendario",
    },
  },
  {
    id: "chama",
    nome: "Chama",
    requisito: {
      streak: 100,
    },
  },
  {
    id: "orelhas",
    nome: "Orelhas",
    requisito: {
      conquista: "coruja",
    },
  },
  {
    id: "sombra",
    nome: "Sombra",
    requisito: {
      conquista: "imortal",
    },
  },
  {
    id: "soneca",
    nome: "Soneca",
    requisito: {
      cortesia: true,
    },
  },
  {
    id: "arvore",
    nome: "Árvore",
    requisito: {
      conquista: "um-mes-de-estante",
    },
  },
  {
    id: "vampiro",
    nome: "Vampiro",
    requisito: {
      conquista: "alem-do-horizonte",
    },
  },
  {
    id: "inverno",
    nome: "Inverno",
    requisito: {
      cortesia: true,
    },
  },
];

export const FOGO_VIVO: number = require("../../../assets/molduras/viva.js.lzma");
