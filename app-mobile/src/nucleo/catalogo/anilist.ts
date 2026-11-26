import { idExterno, soPreenchidos } from "@/nucleo/catalogo/ids";
import { limpar } from "@/nucleo/catalogo/sinopse";
import type { EstadoDePublicacao, Sugestao } from "@/nucleo/catalogo/tipos";

// NOT_YET_RELEASED só aparece em anime (temporada anunciada e ainda não
// exibida). Vira "lançamento" porque é o mais próximo entre os três valores
// que `pub_status` aceita.
export const ESTADO_ANILIST: Record<string, EstadoDePublicacao> = {
  FINISHED: "finalizada",
  RELEASING: "lancamento",
  HIATUS: "pausada",
  CANCELLED: "pausada",
  NOT_YET_RELEASED: "lancamento",
};

export type Media = Record<string, unknown>;

export type MetaDoAniList = {
  fonte: "anilist";
  titulo: string;
  altTitles: string[];
  sinopse: string;
  generos: string[];
  ano: number | null;
  temporada: string | null;
  adulto: boolean;
  ids: Record<string, string>;
};

export function doAniList(m: Media | null | undefined): MetaDoAniList | null {
  if (!m) return null;
  const t = (m.title ?? {}) as Record<string, unknown>;
  const titulo = (t.english as string) || (t.romaji as string) || (t.native as string) || "";

  const alt = [t.english, t.romaji, t.native, ...((m.synonyms as unknown[]) ?? [])]
    .map((s) => (typeof s === "string" ? s.trim() : ""))
    .filter((s) => s && s.toLowerCase() !== titulo.toLowerCase());

  const inicio = m.startDate as { year?: number } | undefined;

  return {
    fonte: "anilist",
    titulo,
    altTitles: [...new Set(alt)],
    sinopse: limpar(m.description as string),
    generos: ((m.genres as unknown[]) ?? []).filter(
      (g): g is string => typeof g === "string" && g.trim().length > 0
    ),
    // `seasonYear` é o ano da estreia; `startDate.year` é o começo da
    // publicação. Batem quase sempre, e quando discordam o primeiro é o que
    // o AniList mostra na ficha.
    ano: (m.seasonYear as number) || inicio?.year || null,
    temporada: (m.season as string) || null,
    adulto: m.isAdult === true,
    ids: soPreenchidos({ anilist: idExterno(m.id), mal: idExterno(m.idMal) }),
  };
}

// ---------- a resposta do AniList no formato do app ----------
// `campo` é o que conta o total naquele tipo (capítulo, episódio ou minuto
// — ver FONTES), e `padrao` é o título de reserva.
export function comoSugestao(
  lista: readonly Media[],
  campo: string,
  padrao = ""
): (Sugestao & { nota?: number })[] {
  return lista.map((m) => {
    const meta = doAniList(m);
    return {
      id: String(m.id),
      titulo: meta?.titulo || padrao,
      total: Number(m[campo]) || 0,
      pub: ESTADO_ANILIST[String(m.status)] ?? "lancamento",
      capa: (m.coverImage as { large?: string } | undefined)?.large ?? null,
      ano: meta?.ano ?? null,
      sinopse: meta?.sinopse ?? "",
      generos: meta?.generos ?? [],
      altTitles: meta?.altTitles ?? [],
      adulto: meta?.adulto ?? false,
      ids: meta?.ids ?? {},
      // 0-100 no AniList, 0-10 na estante — a mesma escala da nota da obra.
      nota: Number(m.averageScore) > 0 ? Number(m.averageScore) / 10 : undefined,
    };
  });
}
