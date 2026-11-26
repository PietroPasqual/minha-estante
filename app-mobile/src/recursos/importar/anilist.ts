import { entradasDoAniList, type Entrada } from "@/nucleo/importar";
import { buscarComPrazo, porteiroAniList, type Ambiente } from "@/recursos/catalogo/buscar";

// ---------- ler a lista pública do AniList pelo @ (Passo 9i, ADR 0035) ----------
// O `lerLista` de `services/importers/anilist.js`: mangá e anime em duas
// consultas, em paralelo, sem login — a lista precisa estar PÚBLICA lá.
// Cada falha vira uma frase em português, que é o que a tela mostra.
//
// Trinta segundos, e não os oito da busca: uma lista de setecentas obras é
// uma resposta grande, e num 4G fraco ela demora de verdade.
export const ESPERA_DA_LISTA_MS = 30_000;

const CONSULTA = `query ($u: String, $t: MediaType) {
  MediaListCollection(userName: $u, type: $t) {
    lists {
      entries {
        status
        progress
        score(format: POINT_10_DECIMAL)
        notes
        media {
          id
          type
          chapters
          episodes
          status
          title { english romaji native }
          coverImage { large }
          genres
        }
      }
    }
  }
}`;

export function erroDoAniList(erros: unknown): string {
  const msg = String((erros as { message?: unknown }[] | null)?.[0]?.message ?? "").toLowerCase();
  if (msg.includes("not found")) return "Esse usuário não existe no AniList. Confira o @.";
  if (msg.includes("private")) {
    return "A lista desse usuário está privada no AniList. Só listas públicas podem ser lidas.";
  }
  return "O AniList não respondeu como esperado. Tente de novo daqui a pouco.";
}

async function colecao(usuario: string, tipo: "MANGA" | "ANIME", ambiente: Ambiente) {
  const agora = ambiente.agora ?? Date.now;
  if (porteiroAniList.barrado(agora())) {
    throw new Error("O AniList pediu uma pausa. Tente de novo daqui a pouco.");
  }
  let r: Response;
  try {
    r = await buscarComPrazo(
      "https://graphql.anilist.co",
      ESPERA_DA_LISTA_MS,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ query: CONSULTA, variables: { u: usuario, t: tipo } }),
      },
      ambiente.buscar ?? fetch
    );
  } catch {
    throw new Error("Não consegui falar com o AniList. Confira a conexão e tente de novo.");
  }
  if (r.status === 429) {
    porteiroAniList.barrar(r.headers?.get?.("Retry-After") ?? null, agora());
    throw new Error("O AniList pediu uma pausa. Tente de novo daqui a pouco.");
  }
  let j: { errors?: unknown[]; data?: { MediaListCollection?: { lists?: unknown[] } } } | null;
  try {
    j = (await r.json()) as typeof j;
  } catch {
    j = null;
  }
  // O AniList responde 404 com `errors` para usuário que não existe: a
  // frase dele vale mais que "não respondeu".
  if (j?.errors?.length) throw new Error(erroDoAniList(j.errors));
  if (!r.ok) throw new Error("O AniList não respondeu. Tente de novo daqui a pouco.");
  const listas = (j?.data?.MediaListCollection?.lists ?? []) as { entries?: unknown[] }[];
  return listas.flatMap((l) => l?.entries ?? []);
}

export async function lerListaDoAniList(bruto: string, ambiente: Ambiente): Promise<Entrada[]> {
  const usuario = String(bruto ?? "")
    .trim()
    .replace(/^@/, "");
  if (!usuario) throw new Error("Escreva o @ da conta no AniList.");
  // Uma das duas pode falhar (só mangá na lista, por exemplo): a outra vale.
  const [mangas, animes] = await Promise.allSettled([
    colecao(usuario, "MANGA", ambiente),
    colecao(usuario, "ANIME", ambiente),
  ]);
  if (mangas.status === "rejected" && animes.status === "rejected") throw mangas.reason;
  const entradas = entradasDoAniList([
    mangas.status === "fulfilled" ? mangas.value : [],
    animes.status === "fulfilled" ? animes.value : [],
  ]);
  if (!entradas.length) throw new Error("Não há obras nessa lista do AniList.");
  return entradas;
}
