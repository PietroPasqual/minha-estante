export type Tipo = {
  label: string;
  emoji: string;
  unidade: string;
  unidadeLonga: string;
  rotuloTotal: string;
  temporadas: boolean;
  verbo: string;
  infinitivo: string;
  reVerbo: string;
  reTitulo: string;
  reNome: string;
  rePassado: string;
  minutos?: boolean;
  paginas?: boolean;
};

export const TIPOS = {
  manga: {
    label: "Mangá/Manhwa",
    emoji: "📚",
    unidade: "cap.",
    unidadeLonga: "Capítulo",
    rotuloTotal: "Capítulo final",
    temporadas: false,
    verbo: "Lendo",
    infinitivo: "ler",
    reVerbo: "Reler",
    reTitulo: "Quantas vezes você já leu",
    reNome: "leitura",
    rePassado: "Releu",
  },
  serie: {
    label: "Série/TV",
    emoji: "📺",
    unidade: "ep.",
    unidadeLonga: "Episódio",
    rotuloTotal: "Episódio final",
    temporadas: true,
    verbo: "Vendo",
    infinitivo: "ver",
    reVerbo: "Rever",
    reTitulo: "Quantas vezes você já viu",
    reNome: "vez",
    rePassado: "Reviu",
  },
  dorama: {
    label: "Dorama",
    emoji: "🎭",
    unidade: "ep.",
    unidadeLonga: "Episódio",
    rotuloTotal: "Episódio final",
    temporadas: true,
    verbo: "Vendo",
    infinitivo: "ver",
    reVerbo: "Rever",
    reTitulo: "Quantas vezes você já viu",
    reNome: "vez",
    rePassado: "Reviu",
  },
  anime: {
    label: "Anime",
    emoji: "🌸",
    unidade: "ep.",
    unidadeLonga: "Episódio",
    rotuloTotal: "Episódio final",
    temporadas: true,
    verbo: "Vendo",
    infinitivo: "ver",
    reVerbo: "Rever",
    reTitulo: "Quantas vezes você já viu",
    reNome: "vez",
    rePassado: "Reviu",
  },
  filme: {
    label: "Filme",
    emoji: "🎬",
    unidade: "min",
    unidadeLonga: "Minuto",
    rotuloTotal: "Duração",
    temporadas: false,
    verbo: "Vendo",
    infinitivo: "ver",
    minutos: true,
    reVerbo: "Rever",
    reTitulo: "Quantas vezes você já viu",
    reNome: "vez",
    rePassado: "Reviu",
  },
  livro: {
    label: "Livro",
    emoji: "📖",
    unidade: "pág.",
    unidadeLonga: "Página",
    rotuloTotal: "Páginas",
    temporadas: false,
    verbo: "Lendo",
    infinitivo: "ler",
    paginas: true,
    reVerbo: "Reler",
    reTitulo: "Quantas vezes você já leu",
    reNome: "leitura",
    rePassado: "Releu",
  },
} as const satisfies Record<string, Tipo>;

export type NomeDeTipo = keyof typeof TIPOS;

export const NOMES_DE_TIPO = Object.keys(TIPOS) as NomeDeTipo[];

export const TIPO_PADRAO: NomeDeTipo = "manga";

export const STATUS = {
  lendo: { label: "Lendo" },
  comecar: { label: "Fila" },
  em_pausa: { label: "Em pausa" },
  dropado: { label: "Dropado" },
  finalizado: { label: "Finalizado" },
} as const;

export type NomeDeStatus = keyof typeof STATUS;

export const ORDEM_DOS_STATUS = Object.keys(STATUS) as NomeDeStatus[];

// ---------- status desconhecido cai em "lendo" ----------
// Com a estante descendo do servidor, um status de uma web mais nova chega
// antes da versão do app que o conhece — foi assim com o Dropado (ADR
// 0022). O card desenha cor e rótulo por `tokens.status[obra.status]`, e
// um valor fora da lista quebrava a tela inteira.
//
// "lendo" é a escolha do `atividadeDe` da web ("status estranho cai em
// 'está lendo'"). O valor cru NÃO é trocado no SQLite: só a leitura o
// interpreta, e a fila só sobe `status` quando a pessoa o muda. Uma obra
// com status novo continua com ele no servidor. ADR 0023.
//
// `includes` e não `in STATUS`: `"toString" in STATUS` é verdadeiro.
export const statusDe = (valor: unknown): NomeDeStatus =>
  typeof valor === "string" && (ORDEM_DOS_STATUS as readonly string[]).includes(valor)
    ? (valor as NomeDeStatus)
    : "lendo";

export const ABAS = [
  { id: "todos", label: "Todos" },
  { id: "lendo", label: "Lendo" },
  { id: "comecar", label: "Fila" },
  { id: "em_pausa", label: "Em pausa" },
  { id: "dropado", label: "Dropados" },
  { id: "finalizado", label: "Finalizados" },
  { id: "favoritos", label: "★ Favoritos" },
] as const;

export type NomeDeAba = (typeof ABAS)[number]["id"];

// ---------- tipo desconhecido cai em mangá ----------
// Um `tipo` que a tela não conhece vem de uma versão futura do app ou de um
// backup editado à mão. Cair num padrão desenha a obra com a unidade
// errada; não cair desenha uma tela quebrada. A web escolheu o primeiro, e
// o porte não inventa uma escolha diferente.
export const tipoDe = (obra: { tipo?: string | null } | null | undefined): Tipo =>
  (TIPOS as Record<string, Tipo>)[obra?.tipo ?? ""] ?? TIPOS[TIPO_PADRAO];

// O nome do status na tela: "Lendo" vira o verbo do tipo ("Vendo" num
// anime, numa série, num dorama ou num filme), como no site
// (app-react/src/lib/helpers.js, `statusLabel`). Os outros servem igual.
export function rotuloDoStatus(obra: { status: string; tipo?: string | null }): string {
  if (obra.status === "lendo") return tipoDe(obra).verbo;
  return (STATUS as Record<string, { label: string }>)[obra.status]?.label ?? obra.status;
}

export function fmtChap(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "0";
  return String(Number(n));
}

// ---------- somar capítulo com minuto dá um número sem sentido ----------
// A pasta e a barra da estante somavam o `chapter` de todas as obras e
// escreviam "cap." em cima. Numa pasta de anime saía "30 cap." com o card
// logo abaixo dizendo "ep." — o mesmo número com dois nomes. Pior que o
// rótulo é a conta.
//
// A ordem vem de TIPOS, e não da estante: assim "cap. · ep." não vira
// "ep. · cap." só porque alguém adicionou uma obra nova.
export function somaPorUnidade(
  obras: readonly { tipo?: string | null; chapter?: number | null }[] | null | undefined
): { unidade: string; total: number }[] {
  const totais = new Map<string, number>();
  for (const obra of obras ?? []) {
    const { unidade } = tipoDe(obra);
    const n = Number(obra?.chapter) || 0;
    if (n > 0) totais.set(unidade, (totais.get(unidade) ?? 0) + n);
  }
  const ordem = NOMES_DE_TIPO.map((nome) => TIPOS[nome].unidade as string);
  return [...totais.entries()]
    .sort((a, b) => ordem.indexOf(a[0]) - ordem.indexOf(b[0]))
    .map(([unidade, total]) => ({ unidade, total }));
}

// Normaliza nomes para comparar obras entre catálogos diferentes
// ("Solo Leveling!" e "solo leveling" viram a mesma chave). Joga fora tudo
// que não é a-z0-9, então um título só em coreano vira string vazia — e
// quem usa isto como chave tem de tratar esse caso.
export const normalizar = (s: string | null | undefined): string =>
  String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
