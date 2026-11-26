import { estaArquivada } from "@/nucleo/filtros";
import { fmtChap, somaPorUnidade } from "@/nucleo/tipos";

// ---------- as pastas da estante (Passo 9d, ADR 0030) ----------
// Porte de `lib/pastas.js`, conferido por vetor (`vetores/pastas.json`).
// Duas ou mais obras com o MESMO nome de pasta (igualdade exata de texto)
// viram uma pilha só; obra sozinha na pasta continua aparecendo como obra.
// A pilha entra na posição da primeira obra dela, para respeitar a ordem
// escolhida (recentes, A–Z…).
//
// Uma diferença de propósito: a web junta as obras num objeto literal, e
// uma pasta chamada "constructor" (ou qualquer chave de Object.prototype)
// a faz estourar — `porSerie["constructor"].push` não é função. Aqui é um
// Map, e o nome é só um nome.
export type EntradaDaEstante<T> =
  { tipo: "pasta"; serie: string; membros: T[] } | { tipo: "obra"; it: T };

export function agruparEmPastas<T extends { serie?: string | null }>(
  lista: readonly T[] | null | undefined
): EntradaDaEstante<T>[] {
  const porSerie = new Map<string, T[]>();
  for (const it of lista ?? []) {
    if (!it.serie) continue;
    const membros = porSerie.get(it.serie);
    if (membros) membros.push(it);
    else porSerie.set(it.serie, [it]);
  }

  const vistos = new Set<string>();
  const saida: EntradaDaEstante<T>[] = [];
  for (const it of lista ?? []) {
    const membros = it.serie ? porSerie.get(it.serie) : undefined;
    if (it.serie && membros && membros.length >= 2) {
      if (vistos.has(it.serie)) continue;
      vistos.add(it.serie);
      saida.push({ tipo: "pasta", serie: it.serie, membros });
    } else {
      saida.push({ tipo: "obra", it });
    }
  }
  return saida;
}

// "210 cap. · 24 ep." — o quanto a pasta já leu, separado por unidade.
// Vazio quando ninguém leu nada, para a linha não mostrar um "0 cap.".
export const totalLido = (
  obras: readonly { tipo?: string | null; chapter?: number | null }[] | null | undefined
): string =>
  somaPorUnidade(obras)
    .map(({ unidade, total }) => `${fmtChap(total)} ${unidade}`)
    .join(" · ");

// ---------- dentro da pasta ----------
// A regra do `Estante.jsx` da web: só as obras dela, em ordem alfabética,
// e obedecendo o arquivo — sem isto, abrir uma pasta era o jeito de ver
// obra arquivada sem pedir para ver o arquivo. Os outros filtros (aba,
// tipo, tags) não entram: a pasta mostra a coleção inteira, como lá.
export function membrosDaPasta<
  T extends { serie?: string | null; name: string; tags: readonly string[] },
>(obras: readonly T[], serie: string, arquivadas: boolean): T[] {
  return obras
    .filter((o) => o.serie === serie && estaArquivada(o) === arquivadas)
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}
