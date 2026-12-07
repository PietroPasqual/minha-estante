// ---------- a marca do anime que o Crunchyroll não nomeou (ADR 0077) ----------
// O Crunchyroll publica o título e o id do EPISÓDIO, nunca o anime. Sem o
// catálogo dele, o único jeito de saber de que anime é o episódio é a
// pessoa dizer uma vez. Esta é a marca que fica dessa vez, e é só do
// aparelho (como as preferências da Descobrir):
//
// - `porEpisodio`: o id do episódio no streaming → a obra. Reabrir o mesmo
//   episódio casa na hora, sem palpite;
// - `ultimo`: a última obra ligada em cada streaming e o episódio em que
//   ela foi ligada. O episódio SEGUINTE a esse é palpite — a pessoa maratona
//   —, e palpite só oferece: o toque em "Marcar" continua sendo dela.
//
// Puro: quem chama lê e grava. Nada aqui inventa; marca que aponta para uma
// obra que não está mais na estante é ignorada por quem casa.

import type { Streaming } from "@/nucleo/assistindo";

export const MAXIMO_DE_EPISODIOS = 200;
export const VERSAO_DOS_VINCULOS = 1;

export type UltimoVinculo = {
  obraId: string;
  // o episódio do streaming em que a pessoa ligou ou confirmou; null se o
  // app não disse o número (aí não há palpite do seguinte).
  episodio: number | null;
};

export type Vinculos = {
  porEpisodio: Record<string, string>;
  ultimo: Partial<Record<Streaming, UltimoVinculo>>;
};

export const SEM_VINCULOS: Vinculos = { porEpisodio: {}, ultimo: {} };

const STREAMINGS_VALIDOS: Streaming[] = ["netflix", "max", "disney", "crunchyroll"];

export const chaveDoVinculo = (userId: string) => `assistindo:vinculos:${userId}`;

export const chaveDoEpisodioNoStreaming = (streaming: Streaming, id: string) =>
  `${streaming}#${id}`;

const ehTexto = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";

// O que ficou gravado, lido sem confiar: texto que não é JSON, versão que
// não é esta ou campo fora do formato viram "nada" ou são descartados um a
// um — nunca quebram a tela, nunca viram palpite torto.
export function lerVinculos(texto: string | null): Vinculos {
  if (!texto) return { porEpisodio: {}, ultimo: {} };
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto);
  } catch {
    return { porEpisodio: {}, ultimo: {} };
  }
  if (typeof bruto !== "object" || bruto === null) return { porEpisodio: {}, ultimo: {} };
  const b = bruto as Record<string, unknown>;
  if (b.versao !== VERSAO_DOS_VINCULOS) return { porEpisodio: {}, ultimo: {} };

  const porEpisodio: Record<string, string> = {};
  if (typeof b.porEpisodio === "object" && b.porEpisodio !== null) {
    for (const [chave, obraId] of Object.entries(b.porEpisodio as Record<string, unknown>)) {
      if (ehTexto(obraId)) porEpisodio[chave] = obraId;
    }
  }
  const ultimo: Vinculos["ultimo"] = {};
  if (typeof b.ultimo === "object" && b.ultimo !== null) {
    for (const s of STREAMINGS_VALIDOS) {
      const u = (b.ultimo as Record<string, unknown>)[s];
      if (typeof u !== "object" || u === null) continue;
      const { obraId, episodio } = u as Record<string, unknown>;
      if (!ehTexto(obraId)) continue;
      ultimo[s] = {
        obraId,
        episodio: typeof episodio === "number" && Number.isInteger(episodio) ? episodio : null,
      };
    }
  }
  return { porEpisodio, ultimo };
}

export function guardarVinculos(v: Vinculos): string {
  return JSON.stringify({ versao: VERSAO_DOS_VINCULOS, ...v });
}

// Liga (ou confirma) o que tocou a uma obra. Devolve uma cópia; o limite de
// episódios guardados descarta os mais antigos (a ordem de inserção).
export function ligar(
  antes: Vinculos,
  quem: { streaming: Streaming; idNoStreaming: string | null; episodio: number | null },
  obraId: string
): Vinculos {
  const porEpisodio = { ...antes.porEpisodio };
  if (quem.idNoStreaming) {
    const chave = chaveDoEpisodioNoStreaming(quem.streaming, quem.idNoStreaming);
    delete porEpisodio[chave]; // regravar vai para o fim da fila
    porEpisodio[chave] = obraId;
  }
  const sobra = Object.keys(porEpisodio).length - MAXIMO_DE_EPISODIOS;
  if (sobra > 0) {
    for (const chave of Object.keys(porEpisodio).slice(0, sobra)) delete porEpisodio[chave];
  }
  return {
    porEpisodio,
    ultimo: { ...antes.ultimo, [quem.streaming]: { obraId, episodio: quem.episodio } },
  };
}
