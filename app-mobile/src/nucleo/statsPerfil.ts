import { estaArquivada } from "@/nucleo/filtros";
import { maisRelidas, totaisDeReleitura, type ObraDeLeitura } from "@/nucleo/releitura";
import { STATUS } from "@/nucleo/tipos";

// ---------- os números do acervo, por grupo de tipos ----------
// Porte de `features/perfil/statsPerfil.js` da web (Passo 16e, ADR 0060),
// conferido contra o que ela responde (vetores/vitrine.json). Mudou lá?
// Regenere o vetor.
//
// O Perfil tem dois cartões de números: "Anime, séries & filmes" e "Mangá
// & livros". Cada um conta as obras do grupo por status, a nota média, os
// favoritos e as arquivadas — e as releituras do grupo INTEIRO, arquivada
// incluída: ter lido três vezes é um fato do passado, e arquivar não o
// desfaz. A contagem por status sai da tabela de status, e não de uma
// lista escrita aqui: um status novo apareceria em silêncio fora da conta.
export const TIPOS_ANIME = ["anime", "serie", "dorama", "filme"] as const;
export const TIPOS_MANGA = ["manga", "livro"] as const;

export type ObraDoAcervo = ObraDeLeitura & {
  id: string;
  tags: readonly string[];
  favorite: boolean;
  rating: number | null;
};

export type NumerosDoGrupo<T extends ObraDoAcervo> = {
  total: number;
  notaMedia: number;
  favoritos: number;
  arquivadas: number;
  porStatus: Record<string, number>;
  releituras: { vezes: number; obras: number };
  campeas: { obra: T; vezes: number }[];
};

export function agruparStats<T extends ObraDoAcervo>(
  obras: readonly T[],
  tipos: readonly string[]
): NumerosDoGrupo<T> {
  const grupo = obras.filter((o) => tipos.includes(o.tipo || "manga"));
  const ativas = grupo.filter((o) => !estaArquivada(o));
  const porStatus: Record<string, number> = Object.fromEntries(
    Object.keys(STATUS).map((k) => [k, 0])
  );
  let favoritos = 0;
  let somaNota = 0;
  let qtdNota = 0;
  for (const o of ativas) {
    if (porStatus[o.status] !== undefined) porStatus[o.status] = (porStatus[o.status] ?? 0) + 1;
    if (o.favorite) favoritos += 1;
    if (o.rating !== null && o.rating !== undefined) {
      somaNota += Number(o.rating);
      qtdNota += 1;
    }
  }
  return {
    total: grupo.length,
    notaMedia: qtdNota ? somaNota / qtdNota : 0,
    favoritos,
    arquivadas: grupo.length - ativas.length,
    porStatus,
    releituras: totaisDeReleitura(grupo),
    campeas: maisRelidas(grupo, 3),
  };
}
