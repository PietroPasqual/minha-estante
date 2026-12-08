export const NOMES_DE_TEMA = ["claro", "escuro"] as const;

export type NomeDeTema = (typeof NOMES_DE_TEMA)[number];

export const cores = {
  claro: {
    paper: "#FBF7EF",
    ink: "#181410",
    surface: "#FFFFFF",
    surface2: "#F4EFE4",
    linha: "rgba(24, 20, 16, 0.16)",
    contorno: "#8A8378",
    muted: "rgba(24, 20, 16, 0.74)",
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
    veu: "rgba(24, 20, 16, 0.45)",
  },
  escuro: {
    paper: "#16130F",
    ink: "#F1EADC",
    surface: "#241F19",
    surface2: "#302A22",
    linha: "rgba(241, 234, 220, 0.18)",
    contorno: "#81796D",
    muted: "rgba(241, 234, 220, 0.68)",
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
    veu: "rgba(13, 11, 8, 0.7)",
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
  marca: "Anton_400Regular",
  display: "SpaceGrotesk_700Bold",
  corpo: "Archivo_400Regular",
  corpoSemibold: "Archivo_600SemiBold",
  corpoBold: "Archivo_700Bold",
  corpoExtrabold: "Archivo_800ExtraBold",
  contador: "SpaceGrotesk_700Bold",
} as const;

export const tipografia = {
  marca: { familia: familias.marca, tamanho: 24, entrelinha: 30, espacamento: 0.5 },
  display: { familia: familias.display, tamanho: 28, entrelinha: 34, espacamento: 0 },
  secao: { familia: familias.display, tamanho: 20, entrelinha: 26, espacamento: 0 },
  titulo: { familia: familias.display, tamanho: 17, entrelinha: 22, espacamento: 0 },
  corpo: { familia: familias.corpo, tamanho: 16, entrelinha: 24, espacamento: 0 },
  corpoForte: { familia: familias.corpoBold, tamanho: 16, entrelinha: 24, espacamento: 0 },
  meta: { familia: familias.corpo, tamanho: 13, entrelinha: 18, espacamento: 0 },
  rotulo: { familia: familias.corpoBold, tamanho: 11, entrelinha: 14, espacamento: 0.6 },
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
  margem: 24,
  bloco: 32,
} as const;

export const borda = {
  fina: 1,
  padrao: 2,
  enfase: 3,
} as const;

export const raio = {
  pequeno: 4,
  medio: 6,
  grande: 8,
  redondo: 999,
} as const;

export const ALTURA_DO_CONTROLE = 48;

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
