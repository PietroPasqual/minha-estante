import { selecao } from "@/dados/esquema";
import { comoSugestao } from "@/nucleo/catalogo/anilist";
import type { SugestaoComNota } from "@/nucleo/catalogo/mesclar";
import { lerLista } from "@/nucleo/catalogo/tmdb";
import { ehUuid } from "@/nucleo/ids";
import type { NomeDeTipo } from "@/nucleo/tipos";
import {
  CAMPOS_DA_SUGESTAO,
  TEMPO_LIMITE_MS,
  buscarComPrazo,
  combinaOFormato,
  comCache,
  fonteDe,
  porteiroAniList,
  semContagemAlheia,
  type Ambiente,
} from "@/recursos/catalogo/buscar";
import type { FonteDaDescoberta } from "@/recursos/descobrir/servico";
import { registrar } from "@/seguranca/logger";

// ---------- as perguntas do "Para você" (Passo 9g, ADR 0033) ----------
// As quatro consultas da web (`capitulosService` e `midiasService`), com o
// mesmo cache do aparelho da busca e o mesmo porteiro do AniList:
//
// - por GÊNERO no AniList (mangá, anime e livro): bem avaliadas entre as
//   que têm público de verdade;
// - "quem gostou desta, gostou daquelas" (as recomendações do AniList);
// - por gênero no TMDB (série, dorama e filme), pela Edge Function;
// - o id do AniList de cada obra vinculada, no catálogo compartilhado.
//
// ---------- pausa é lista vazia; falha é falha ----------
// O 429 (e o porteiro barrando antes de sair) vira lista vazia, e a tela
// mostra a pausa. O resto — 500, sem rede, prazo estourado — SOBE: engolido,
// a seção diria "você já tem (ou já dispensou) o que este gênero devolveu",
// uma frase sobre a estante de quem lê, dita porque o catálogo não
// respondeu.

// Suba esta marca com qualquer mudança que altere o que a MESMA pergunta
// devolve: o cache guarda por 24 h, e a regra velha ficaria um dia no ar. É
// a mesma da web, então as duas leem e escrevem o mesmo formato de chave.
const REGRA = "r2";

// Obra com trinta votos e média 9 lidera qualquer ordenação por nota. O piso
// corta o ruído, não o acervo — e desiste quando a página volta vazia.
const PISO_DE_PUBLICO = 1000;

async function perguntarAoAniList(
  query: string,
  variables: Record<string, unknown>,
  ambiente: Ambiente
): Promise<Response | null> {
  const agora = ambiente.agora ?? Date.now;
  if (porteiroAniList.barrado(agora())) return null;
  const r = await buscarComPrazo(
    "https://graphql.anilist.co",
    TEMPO_LIMITE_MS,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query, variables }),
    },
    ambiente.buscar ?? fetch
  );
  if (r.status === 429) {
    porteiroAniList.barrar(r.headers?.get?.("Retry-After") ?? null, agora());
    return null;
  }
  return r;
}

export const esperaDoAniList = (agora: number = Date.now()): number =>
  porteiroAniList.espera(agora);

const semAdulto = (lista: readonly SugestaoComNota[] | null): SugestaoComNota[] =>
  (lista ?? []).filter((s) => s && s.adulto !== true);

// ---------- por gênero no AniList ----------
async function porGeneroNaRede(
  genero: string,
  tipo: NomeDeTipo,
  limite: number,
  pagina: number,
  ambiente: Ambiente
): Promise<SugestaoComNota[]> {
  const fonte = fonteDe(tipo);
  // O corte de formato vai na CONSULTA: filtrado na volta, uma página de
  // doze viria com metade fora do tipo. Os nomes são constantes do app.
  const filtroDeFormato = fonte.formatosFora
    ? `format_not_in: [${fonte.formatosFora.join(", ")}]`
    : fonte.formatos
      ? `format_in: [${fonte.formatos.join(", ")}]`
      : "";

  const perguntar = async (piso: number): Promise<SugestaoComNota[] | null> => {
    const filtroDePublico = piso ? `popularity_greater: ${piso}` : "";
    const r = await perguntarAoAniList(
      `query ($g: String, $t: MediaType, $n: Int, $p: Int) {
         Page(page: $p, perPage: $n) {
           media(genre: $g, type: $t, sort: SCORE_DESC, isAdult: false, ${filtroDeFormato} ${filtroDePublico}) {
             ${CAMPOS_DA_SUGESTAO}
           }
         }
       }`,
      { g: genero, t: fonte.anilist, n: limite, p: Math.max(1, pagina) },
      ambiente
    );
    if (!r) return null;
    if (!r.ok) throw new Error("anilist");
    const j = (await r.json()) as { data?: { Page?: { media?: unknown[] } } };
    const lista = (j?.data?.Page?.media ?? []) as Record<string, unknown>[];
    return semContagemAlheia(comoSugestao(lista, fonte.campo), tipo).filter((s) => s.titulo);
  };

  const comPiso = await perguntar(PISO_DE_PUBLICO);
  if (comPiso === null) return []; // o porteiro: nem tenta de novo
  if (comPiso.length) return comPiso;
  // Gênero pequeno, livro (acervo menor) ou página funda: o piso devolve
  // NADA, e "nada" viraria "você já viu tudo". Uma vez sem ele.
  return (await perguntar(0)) ?? [];
}

// A PÁGINA entra na chave: é ela que faz "Trocar" trazer obra diferente, e
// não a mesma resposta guardada há 24 h.
export async function popularesPorGenero(
  genero: string,
  tipo: NomeDeTipo,
  limite: number,
  pagina: number,
  ambiente: Ambiente
): Promise<SugestaoComNota[]> {
  if (!genero) return [];
  const lista = await comCache(`genero:${REGRA}:${genero}:p${pagina}`, tipo, limite, ambiente, () =>
    porGeneroNaRede(genero, tipo, limite, pagina, ambiente)
  );
  // O segundo portão do adulto fica por FORA do cache, como na busca.
  return semAdulto(lista);
}

// ---------- "quem gostou desta, gostou daquela" ----------
// `RATING_DESC` ordena pelo quanto a comunidade concordou com a
// recomendação. O tipo E o formato são conferidos na volta (a rota não
// aceita filtro): o AniList recomenda o anime de um mangá, e a light novel
// de um mangá.
async function parecidasNaRede(
  id: number,
  tipo: NomeDeTipo,
  limite: number,
  pagina: number,
  ambiente: Ambiente
): Promise<SugestaoComNota[]> {
  const fonte = fonteDe(tipo);
  const r = await perguntarAoAniList(
    `query ($id: Int, $n: Int, $p: Int) {
       Media(id: $id) {
         recommendations(sort: RATING_DESC, page: $p, perPage: $n) {
           nodes { mediaRecommendation { type ${CAMPOS_DA_SUGESTAO} } }
         }
       }
     }`,
    { id, n: limite, p: Math.max(1, pagina) },
    ambiente
  );
  if (!r) return [];
  if (!r.ok) throw new Error("anilist");
  const j = (await r.json()) as {
    data?: { Media?: { recommendations?: { nodes?: { mediaRecommendation?: unknown }[] } } };
  };
  const nos = j?.data?.Media?.recommendations?.nodes ?? [];
  const cruas = nos
    .map((n) => n?.mediaRecommendation as Record<string, unknown> | null | undefined)
    .filter(
      (m): m is Record<string, unknown> =>
        Boolean(m) &&
        m?.type === fonte.anilist &&
        combinaOFormato(m as { format?: string | null }, fonte)
    );
  return semContagemAlheia(comoSugestao(cruas, fonte.campo), tipo).filter((s) => s.titulo);
}

export async function parecidasCom(
  anilistId: number | string,
  tipo: NomeDeTipo,
  limite: number,
  pagina: number,
  ambiente: Ambiente
): Promise<SugestaoComNota[]> {
  const id = Number(anilistId);
  if (!Number.isFinite(id) || id <= 0) return [];
  const lista = await comCache(`parecidas:${REGRA}:${id}:p${pagina}`, tipo, limite, ambiente, () =>
    parecidasNaRede(id, tipo, limite, pagina, ambiente)
  );
  return semAdulto(lista);
}

// ---------- série, dorama e filme: o TMDB, pela Edge Function ----------
// O gênero vai como NÚMERO. Fonte não configurada (sem chave, cota, a
// função antiga sem o modo de descoberta) é lista vazia, e não erro:
// ausência não é falha.
async function descobrirNoTmdb(
  generoId: number,
  tipo: NomeDeTipo,
  pagina: number,
  ambiente: Ambiente
): Promise<SugestaoComNota[]> {
  try {
    const { data, error } = await ambiente.invocar("buscar-tmdb", {
      genero: generoId,
      tipo,
      pagina,
    });
    if (error || !data || typeof data !== "object") return [];
    const corpo = data as Record<string, unknown>;
    if (corpo.erro || corpo.semChave || corpo.limite) return [];
    return lerLista(corpo, tipo);
  } catch (erro) {
    registrar.aviso("o TMDB não respondeu à descoberta por gênero", erro);
    return [];
  }
}

export async function popularesPorGeneroTmdb(
  generoId: number | string,
  tipo: NomeDeTipo,
  limite: number,
  pagina: number,
  ambiente: Ambiente
): Promise<SugestaoComNota[]> {
  const id = Number(generoId);
  if (!Number.isFinite(id) || id <= 0) return [];
  const lista = await comCache(`tmdb:${REGRA}:${id}:p${pagina}`, tipo, limite, ambiente, () =>
    descobrirNoTmdb(id, tipo, pagina, ambiente)
  );
  return semAdulto(lista).slice(0, limite);
}

// ---------- o id do AniList de cada obra vinculada ----------
// Uma ida ao banco para todas as sementes. O jsonb guarda TEXTO, e o AniList
// pede número: a conversão é aqui, uma vez. Falha do banco é mapa vazio (a
// recomendação por gênero não depende disto e segue de pé), mas fica no
// log. Só id uuid vai na consulta: um id torto derrubaria a lista inteira.
export async function idsDoAniList(
  fonte: FonteDaDescoberta,
  midiaIds: readonly (string | null | undefined)[]
): Promise<Map<string, number>> {
  const ids = [...new Set(midiaIds.filter((id): id is string => ehUuid(id)))];
  const mapa = new Map<string, number>();
  if (!ids.length) return mapa;
  const { data, error } = await fonte.midias(ids, selecao("midias", "vinculo"));
  if (error || !Array.isArray(data)) {
    if (error) registrar.aviso("não deu para ler o vínculo das sementes", error);
    return mapa;
  }
  for (const linha of data as Record<string, unknown>[]) {
    const externos = linha?.ids_externos as Record<string, unknown> | null | undefined;
    const numero = Number(externos?.anilist);
    if (typeof linha?.id === "string" && Number.isFinite(numero) && numero > 0) {
      mapa.set(linha.id, numero);
    }
  }
  return mapa;
}
