import { nomeDeGenero } from "@/nucleo/generos";

// ---------- o gênero na estante (Passo 9g, ADR 0033) ----------
// A parte de `lib/estatisticas.js` que a recomendação usa, conferida por
// vetor. O resto do arquivo (histograma, média e desvio, a frase das notas)
// chegou com a tela de Estatísticas (Passo 12a, ADR 0037), no fim daqui.
//
// O gênero sai das TAGS, e só quando a tag é um gênero que a tabela
// conhece: `obras.tags` cobre a estante inteira, e a tabela fechada é o que
// impede "reler depois" de virar gênero. A nota vai de 0 a 10 (meia
// estrela por unidade), e zero é "não avaliei".
export type ObraComGenero = { tags?: readonly string[] | null; rating?: number | null };

export type LinhaDeGenero = { genero: string; n: number; comNota: number; media: number | null };

// Abaixo disto, "melhor avaliado" é sorte: um gênero com uma obra nota 10
// lideraria para sempre.
export const MINIMO_POR_GENERO = 3;

// "ação" e "Ação" na mesma obra são um gênero só, e contam uma vez.
export function generosDaObra(obra: ObraComGenero | null | undefined): string[] {
  const vistos = new Set<string>();
  const saida: string[] = [];
  for (const t of obra?.tags ?? []) {
    const nome = nomeDeGenero(t);
    if (!nome || vistos.has(nome)) continue;
    vistos.add(nome);
    saida.push(nome);
  }
  return saida;
}

// Contagem e média na mesma varredura. `comNota` é separado de `n`: um
// gênero com 12 obras e 2 avaliadas tem média de 2 notas, não de 12.
export function porGenero(obras: readonly (ObraComGenero | null)[] | null | undefined) {
  const mapa = new Map<string, { genero: string; n: number; comNota: number; soma: number }>();
  for (const o of obras ?? []) {
    const nota = Number(o?.rating);
    const temNota = Number.isFinite(nota) && nota > 0;
    for (const g of generosDaObra(o)) {
      let linha = mapa.get(g);
      if (!linha) {
        linha = { genero: g, n: 0, comNota: 0, soma: 0 };
        mapa.set(g, linha);
      }
      linha.n++;
      if (temNota) {
        linha.comNota++;
        linha.soma += Math.min(10, nota);
      }
    }
  }
  return [...mapa.values()].map(({ genero, n, comNota, soma }): LinhaDeGenero => ({
    genero,
    n,
    comNota,
    media: comNota ? Math.round((soma / comNota) * 10) / 10 : null,
  }));
}

// O desempate pelo nome não é detalhe: sem ele, dois gêneros empatados
// trocam de lugar a cada abertura, e a lista "pisca".
export function generosMaisLidos(
  obras: readonly (ObraComGenero | null)[] | null | undefined,
  limite = 5
): LinhaDeGenero[] {
  return porGenero(obras)
    .sort((a, b) => b.n - a.n || a.genero.localeCompare(b.genero, "pt-BR"))
    .slice(0, limite);
}

export function generosMelhorAvaliados(
  obras: readonly (ObraComGenero | null)[] | null | undefined,
  limite = 5,
  minimo = MINIMO_POR_GENERO
): LinhaDeGenero[] {
  return porGenero(obras)
    .filter((g) => g.comNota >= minimo)
    .sort((a, b) => (b.media ?? 0) - (a.media ?? 0) || a.genero.localeCompare(b.genero, "pt-BR"))
    .slice(0, limite);
}

// Quantas obras a contagem de gêneros não enxerga: a tela diz "18 obras sem
// gênero" em vez de um gráfico que parece cobrir a estante inteira.
export const semGenero = (obras: readonly (ObraComGenero | null)[] | null | undefined): number =>
  (obras ?? []).filter((o) => generosDaObra(o).length === 0).length;

// ---------- como a pessoa dá nota (Passo 12a, ADR 0037) ----------
// A nota vai de 0 a 10, meia estrela por unidade; zero é "não avaliei" e
// fica de fora de toda conta. Abaixo de cinco notas, desvio é ruído com
// cara de precisão: a tela mostra a média e diz quantas faltam.
export const MINIMO_NOTAS = 5;

type ComNota = { rating?: unknown } | null | undefined;

export function notasDe(obras: readonly ComNota[] | null | undefined): number[] {
  const notas: number[] = [];
  for (const o of obras ?? []) {
    const n = Number(o?.rating);
    if (Number.isFinite(n) && n > 0) notas.push(Math.min(10, n));
  }
  return notas;
}

// Dez faixas, de 1 a 10. A nota arredonda para o inteiro mais próximo: a
// importação do AniList traz decimal (9.5), e sem arredondar a obra cairia
// fora de todas as faixas.
export type Histograma = { barras: { nota: number; n: number }[]; total: number; maximo: number };

export function histogramaDeNotas(obras: readonly ComNota[] | null | undefined): Histograma {
  const notas = notasDe(obras);
  const barras = Array.from({ length: 10 }, (_, i) => ({ nota: i + 1, n: 0 }));
  for (const n of notas) {
    const faixa = Math.min(10, Math.max(1, Math.round(n)));
    (barras[faixa - 1] as { n: number }).n++;
  }
  return { barras, total: notas.length, maximo: barras.reduce((m, b) => Math.max(m, b.n), 0) };
}

const arredondar = (x: number) => Math.round(x * 10) / 10;

export type ResumoDasNotas = {
  n: number;
  media: number | null;
  desvio: number | null;
  suficiente: boolean;
};

// Desvio POPULACIONAL (divide por n): estas são TODAS as notas que a
// pessoa deu, e não uma amostra de um universo maior.
export function mediaEDesvio(obras: readonly ComNota[] | null | undefined): ResumoDasNotas {
  const notas = notasDe(obras);
  const n = notas.length;
  if (!n) return { n: 0, media: null, desvio: null, suficiente: false };
  const media = notas.reduce((a, b) => a + b, 0) / n;
  const variancia = notas.reduce((s, x) => s + (x - media) * (x - media), 0) / n;
  return {
    n,
    media: arredondar(media),
    desvio: arredondar(Math.sqrt(variancia)),
    suficiente: n >= MINIMO_NOTAS,
  };
}

// Um número sozinho não diz nada; "suas notas variam bastante" diz. Com
// pouca nota, nenhuma frase: afirmar pouco com pouca certeza é pior do que
// não afirmar.
export function fraseDeNotas({ n, media, desvio, suficiente }: ResumoDasNotas): string | null {
  if (!suficiente || media === null) return null;
  const d = desvio ?? 0;
  const espalhamento = d < 1 ? "concentradas" : d > 2.2 ? "espalhadas" : "variadas";

  if (espalhamento === "concentradas") {
    if (media >= 8.5) {
      return `Você dá nota alta para quase tudo — média ${media}, e quase todas as ${n} notas perto dela.`;
    }
    return `Suas ${n} notas ficam quase todas perto de ${media}: você pontua com régua estável.`;
  }
  if (espalhamento === "espalhadas") {
    return `Média ${media}, mas suas notas vão de um extremo ao outro — você separa bem o que ama do que só terminou.`;
  }
  if (media >= 8.5) return `Média ${media}: você é generoso, com algumas exceções.`;
  if (media <= 6) return `Média ${media}: você é exigente com nota.`;
  return `Média ${media}, com variação saudável entre as ${n} notas.`;
}

export const faltamParaDesvio = (n: unknown): number =>
  Math.max(0, MINIMO_NOTAS - (Number(n) || 0));
