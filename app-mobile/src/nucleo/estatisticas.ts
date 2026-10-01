import { nomeDeGenero } from "@/nucleo/generos";

// ---------- o gênero na estante (Passo 9g, ADR 0033) ----------
// A parte de `lib/estatisticas.js` que a recomendação usa, conferida por
// vetor. O resto do arquivo (histograma, média e desvio, a frase das notas)
// é da tela de estatísticas, e vem com ela.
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
