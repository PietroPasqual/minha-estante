// ---------- casamento inteligente via catálogo (ADR 0076 — Fase 3) ----------
// Resolve automaticamente os casos em que o streaming omite parte dos dados:
// - HBO Max: tem a série e o título do episódio, mas não publica temporada/número;
// - Netflix: tem temporada, número e título do episódio, mas não publica a série;
// - Crunchyroll: só publica título do episódio, duração e MEDIA_ID.
//
// Módulo 100% puro: recebe a leitura, a estante e o índice local de episódios,
// sem tocar em rede nem em banco.

import {
  avancoDe,
  casarComEstante,
  type Casamento,
  type ContextoDeCasamento,
  type ObraParaCasar,
  type OQueTocou,
} from "@/nucleo/casarComEstante";
import { normalizar } from "@/nucleo/tipos";

export type EpisodioCatalogo = {
  tmdbId: string;
  temporada: number;
  episodio: number;
  nome: string;
  nomeNorm: string;
  duracaoMin: number | null;
};

export const TOLERANCIA_DURACAO_MS = 3 * 60_000;

function duracaoBate(duracaoMin: number | null, duracaoMs: number | null | undefined): boolean {
  if (duracaoMin === null || duracaoMs === null || duracaoMs === undefined) return false;
  return Math.abs(duracaoMin * 60_000 - duracaoMs) <= TOLERANCIA_DURACAO_MS;
}

// Calcula quais temporadas buscar no TMDB para uma obra em "lendo":
// a temporada atual e, se estiver a até 2 episódios do fim da faixa, a próxima.
export function temporadasParaCache(
  obra: Pick<ObraParaCasar, "temporada" | "volumes" | "chapter">
): number[] {
  if (obra.temporada !== null && Number.isInteger(obra.temporada) && obra.temporada >= 1) {
    return [obra.temporada];
  }
  if (obra.volumes.length > 0) {
    const ordenadas = [...obra.volumes].sort((a, b) => a.v - b.v);
    const atual =
      ordenadas.find((f) => obra.chapter >= f.de && obra.chapter <= f.ate) ??
      ordenadas.find((f) => obra.chapter < f.de) ??
      ordenadas[ordenadas.length - 1]!;
    const resultado = [atual.v];
    if (atual.ate - obra.chapter <= 2) {
      resultado.push(atual.v + 1);
    }
    return resultado;
  }
  return [1];
}

function resolverHboMax<O extends ObraParaCasar>(
  a: OQueTocou,
  obra: O,
  episodiosLocais: readonly EpisodioCatalogo[]
): Casamento<O> | null {
  if (!obra.tmdbId || !a.tituloDoEpisodio) return null;
  const alvo = normalizar(a.tituloDoEpisodio);
  if (!alvo) return null;

  let achados = episodiosLocais.filter(
    (ep) =>
      ep.tmdbId === obra.tmdbId &&
      ep.nomeNorm === alvo &&
      (obra.temporada === null || ep.temporada === obra.temporada)
  );
  if (achados.length > 1 && a.duracaoMs !== null && a.duracaoMs !== undefined) {
    const porDuracao = achados.filter((ep) => duracaoBate(ep.duracaoMin, a.duracaoMs));
    if (porDuracao.length === 1) achados = porDuracao;
  }
  if (achados.length !== 1) return null;

  const ep = achados[0]!;
  return {
    situacao: "casou",
    obra,
    certeza: "catalogo-episodio",
    avanco: avancoDe({ ...a, temporada: ep.temporada, episodio: ep.episodio }, obra),
  };
}

function resolverPorEpisodiosDasObras<O extends ObraParaCasar>(
  a: OQueTocou,
  candidatas: readonly O[],
  episodiosLocais: readonly EpisodioCatalogo[],
  filtrar: (ep: EpisodioCatalogo) => boolean,
  exigirDuracaoQuandoDisponivel: boolean
): Casamento<O> | null {
  if (candidatas.length === 0) return null;
  const porTmdb = new Map<string, O[]>();
  for (const o of candidatas) {
    if (!o.tmdbId) continue;
    const lista = porTmdb.get(o.tmdbId) ?? [];
    lista.push(o);
    porTmdb.set(o.tmdbId, lista);
  }
  if (porTmdb.size === 0) return null;

  const pares: { obra: O; ep: EpisodioCatalogo }[] = [];
  for (const ep of episodiosLocais) {
    if (!filtrar(ep)) continue;
    if (
      exigirDuracaoQuandoDisponivel &&
      ep.duracaoMin !== null &&
      a.duracaoMs !== null &&
      a.duracaoMs !== undefined &&
      !duracaoBate(ep.duracaoMin, a.duracaoMs)
    ) {
      continue;
    }
    const obrasDoTmdb = porTmdb.get(ep.tmdbId);
    if (!obrasDoTmdb) continue;
    for (const obra of obrasDoTmdb) {
      if (obra.temporada !== null && obra.temporada !== ep.temporada) continue;
      pares.push({ obra, ep });
    }
  }

  if (pares.length === 0) return null;
  if (pares.length === 1) {
    const { obra, ep } = pares[0]!;
    return {
      situacao: "casou",
      obra,
      certeza: "catalogo-episodio",
      avanco: avancoDe({ ...a, temporada: ep.temporada, episodio: ep.episodio }, obra),
    };
  }

  if (a.duracaoMs !== null && a.duracaoMs !== undefined) {
    const porDuracao = pares.filter(({ ep }) => duracaoBate(ep.duracaoMin, a.duracaoMs));
    if (porDuracao.length === 1) {
      const { obra, ep } = porDuracao[0]!;
      return {
        situacao: "casou",
        obra,
        certeza: "catalogo-episodio",
        avanco: avancoDe({ ...a, temporada: ep.temporada, episodio: ep.episodio }, obra),
      };
    }
  }

  const unicas = [...new Map(pares.map((p) => [p.obra.id, p.obra])).values()];
  return unicas.length === 1
    ? {
        situacao: "casou",
        obra: unicas[0]!,
        certeza: "catalogo-episodio",
        avanco: avancoDe(a, unicas[0]!),
      }
    : { situacao: "varias", obras: unicas };
}

export function casarPorCatalogo<O extends ObraParaCasar>(
  a: OQueTocou,
  obras: readonly O[],
  episodiosLocais: readonly EpisodioCatalogo[],
  contexto?: ContextoDeCasamento
): Casamento<O> {
  const base = casarComEstante(a, obras, contexto);

  // Se já casou com número (ou filme, ou já está, ou travada), não precisa consultar catálogo.
  if (base.situacao === "casou") {
    if (base.avanco.tipo === "sem-numero" && a.tituloDoEpisodio) {
      return resolverHboMax(a, base.obra, episodiosLocais) ?? base;
    }
    return base;
  }

  if (base.situacao !== "sem-nome" || episodiosLocais.length === 0 || !a.tituloDoEpisodio) {
    return base;
  }

  const alvo = normalizar(a.tituloDoEpisodio);
  if (!alvo) return base;

  // Netflix: sem série, mas com temporada, episódio e título do episódio.
  if (!a.serie && a.temporada !== null && a.episodio !== null) {
    const tiposEpisodio = (o: O) => o.tipo === "serie" || o.tipo === "anime" || o.tipo === "dorama";
    const lendo = obras.filter((o) => o.status === "lendo" && tiposEpisodio(o));
    const filtroNetflix = (ep: EpisodioCatalogo) =>
      ep.temporada === a.temporada && ep.episodio === a.episodio && ep.nomeNorm === alvo;

    const emLendo = resolverPorEpisodiosDasObras(a, lendo, episodiosLocais, filtroNetflix, false);
    if (emLendo) return emLendo;

    const filaOuPausa = obras.filter(
      (o) => (o.status === "comecar" || o.status === "em_pausa") && tiposEpisodio(o)
    );
    const emFila = resolverPorEpisodiosDasObras(
      a,
      filaOuPausa,
      episodiosLocais,
      filtroNetflix,
      false
    );
    if (emFila) return emFila;
  }

  // Crunchyroll: sem série, tem título do episódio (e duração) → busca em animes "lendo".
  if (a.streaming === "crunchyroll" && !a.serie) {
    const animesLendo = obras.filter((o) => o.status === "lendo" && o.tipo === "anime");
    const emAnimes = resolverPorEpisodiosDasObras(
      a,
      animesLendo,
      episodiosLocais,
      (ep) => ep.nomeNorm === alvo,
      true
    );
    if (emAnimes) return emAnimes;
  }

  return base;
}
