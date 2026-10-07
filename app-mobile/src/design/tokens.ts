import { Platform } from "react-native";

export const NOMES_DE_TEMA = ["claro", "escuro"] as const;

export type NomeDeTema = (typeof NOMES_DE_TEMA)[number];

export const cores = {
  claro: {
    paper: "#FBF7EF",
    ink: "#181410",
    surface: "#FFFFFF",
    surface2: "#F4EFE4",
    linha: "rgba(24, 20, 16, 0.16)",
    muted: "rgba(24, 20, 16, 0.74)",
    mastBg: "#181410",
    mastInk: "#FBF7EF",
    red: "#D3372B",
    blue: "#2B59C3",
    green: "#268151",
    gold: "#F0A521",
    purple: "#6B3FA0",
    bronze: "#9C5B2E",
    social: "#0A6E72",
    sobreRed: "#FBF7EF",
    sobreStatus: "#FBF7EF",
    sobreGold: "#181410",
    coverBg: "#F1E9D8",
    disabledBg: "#F4EDDF",
    skelA: "#F1EBDD",
    skelB: "#FBF7EF",
    tipBg: "#FFF6DF",
    tipInk: "rgba(24, 20, 16, 0.85)",
    badgeRatingBg: "#FFF4D8",
    badgeRatingInk: "#7A5300",
    badgePausedBg: "#F0EAFB",
    badgePausedInk: "#4B2E8E",
    badgeSharedBg: "#E1F0F0",
    msgMineBg: "#FFE8E4",
    achvBg: "#FFF4D8",
    medalha1: "#F0A521",
    medalha2: "#6E7480",
    medalha3: "#9C5B2E",
  },
  escuro: {
    paper: "#16130F",
    ink: "#F1EADC",
    surface: "#241F19",
    surface2: "#302A22",
    linha: "rgba(241, 234, 220, 0.18)",
    muted: "rgba(241, 234, 220, 0.68)",
    mastBg: "#0D0B08",
    mastInk: "#F1EADC",
    red: "#FF5A47",
    blue: "#6C93E8",
    green: "#47C381",
    gold: "#F5B94A",
    purple: "#A77BEA",
    bronze: "#E0995F",
    social: "#21B8BE",
    sobreRed: "#16130F",
    sobreStatus: "#16130F",
    sobreGold: "#181410",
    coverBg: "#2E2820",
    disabledBg: "#2A241C",
    skelA: "#2A241C",
    skelB: "#201B15",
    tipBg: "#3A2E17",
    tipInk: "rgba(241, 234, 220, 0.85)",
    badgeRatingBg: "#4A3A12",
    badgeRatingInk: "#F5C463",
    badgePausedBg: "#34294A",
    badgePausedInk: "#C7A9F5",
    badgeSharedBg: "#123A3B",
    msgMineBg: "#4A2420",
    achvBg: "#3A2E17",
    medalha1: "#F5B94A",
    medalha2: "#B9C0CC",
    medalha3: "#E0995F",
  },
} as const;

export type Paleta = (typeof cores)[NomeDeTema];

export type NomeDeCor = keyof Paleta;

export const SOMENTE_PREENCHIMENTO: readonly NomeDeCor[] = [
  "gold",
  "medalha1",
  "medalha2",
  "medalha3",
];

export const status = {
  lendo: { cor: "red", rotulo: "Lendo" },
  comecar: { cor: "blue", rotulo: "Fila" },
  em_pausa: { cor: "purple", rotulo: "Em pausa" },
  dropado: { cor: "bronze", rotulo: "Dropado" },
  finalizado: { cor: "green", rotulo: "Finalizado" },
} as const satisfies Record<string, { cor: NomeDeCor; rotulo: string }>;

export type NomeDeStatus = keyof typeof status;

export const ORDEM_DOS_STATUS = ["lendo", "comecar", "em_pausa", "dropado", "finalizado"] as const;

export const familias = {
  display: "Anton_400Regular",
  corpo: "Archivo_400Regular",
  corpoSemibold: "Archivo_600SemiBold",
  corpoBold: "Archivo_700Bold",
  corpoExtrabold: "Archivo_800ExtraBold",
  contador: "Archivo_400Regular",
  mono: Platform.select({ ios: "Menlo", default: "monospace" }),
} as const;

export const tipografia = {
  marca: { familia: familias.display, tamanho: 26, entrelinha: 30, espacamento: 1 },
  display: { familia: familias.display, tamanho: 30, entrelinha: 34, espacamento: 0.5 },
  secao: { familia: familias.corpoExtrabold, tamanho: 20, entrelinha: 26, espacamento: 0 },
  corpo: { familia: familias.corpo, tamanho: 16, entrelinha: 24, espacamento: 0 },
  corpoForte: { familia: familias.corpoBold, tamanho: 16, entrelinha: 24, espacamento: 0 },
  meta: { familia: familias.corpo, tamanho: 13, entrelinha: 18, espacamento: 0 },
  rotulo: { familia: familias.corpoExtrabold, tamanho: 11, entrelinha: 14, espacamento: 1.1 },
  contador: { familia: familias.contador, tamanho: 15, entrelinha: 20, espacamento: 0 },
} as const;

export type NomeDeTexto = keyof typeof tipografia;

export const ESCALA_MAXIMA_DE_FONTE = 2;

export const espaco = {
  respiro: 4,
  apertado: 8,
  padrao: 12,
  folgado: 16,
  secao: 24,
  bloco: 32,
} as const;

export const borda = {
  padrao: 2,
  enfase: 3,
} as const;

export const raio = {
  pequeno: 6,
  medio: 8,
  grande: 10,
  pilula: 999,
} as const;

export const deslocamentoDaSombra = {
  leve: 2,
  padrao: 3,
  alta: 4,
  maxima: 5,
} as const;

export type AlturaDeSombra = keyof typeof deslocamentoDaSombra;

export const AFUNDAMENTO_AO_TOQUE = 2;

export const ALVO_MINIMO = { ios: 44, android: 48 } as const;

export const movimento = {
  curta: 140,
  media: 220,
  curva: [0.16, 1, 0.3, 1],
} as const;

export const haptica = {
  selecao: "selection",
  sucesso: "notificationSuccess",
  aviso: "notificationWarning",
  erro: "notificationError",
  pressao: "impactLight",
  marco: "impactMedium",
} as const;

export type NomeDeHaptica = keyof typeof haptica;

export const acaoParaHaptica = {
  tocarBotao: "pressao",
  avancarCapitulo: "selecao",
  concluirObra: "sucesso",
  atingirMarco: "marco",
  salvarOffline: "selecao",
  recusarPorValidacao: "aviso",
  falharGravacao: "erro",
  abrirMenuLongo: "pressao",
} as const satisfies Record<string, NomeDeHaptica>;

export const PROPORCOES_DA_PILHA = {
  barras: 3,
  larguraDaBarraDoMeio: 0.78,
  alturaDaBarra: 0.16,
  vaoEntreBarras: 0.04,
} as const;

export const destinos = ["pilha", "estante", "ler", "descobrir", "social"] as const;

export type Destino = (typeof destinos)[number];

export const DESTINOS_DA_FASE_1: readonly Destino[] = ["pilha", "estante", "ler", "descobrir"];

export const temaPara = (nome: NomeDeTema): Paleta => cores[nome];
