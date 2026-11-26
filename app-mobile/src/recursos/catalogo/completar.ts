import { tituloConfiavel } from "@/nucleo/catalogo/contagem";
import { lerFilme, lerSerie } from "@/nucleo/catalogo/tmdb";
import type { EstadoDePublicacao } from "@/nucleo/catalogo/tipos";
import type { NomeDeTipo } from "@/nucleo/tipos";
import { mapaDoAggregate, type Faixa } from "@/nucleo/volumes";
import { buscarSugestoes, fonteDe, type Ambiente } from "@/recursos/catalogo/buscar";
import { contarCapitulos, type AmbienteDaContagem } from "@/recursos/catalogo/contagem";
import { registrar } from "@/seguranca/logger";

// ---------- completar uma obra que já existe (Passo 9h, ADR 0034) ----------
// Os dois botões do formulário da web: "Buscar total e capa" e "Buscar
// volumes". Nenhum dos dois grava nada: devolvem o que a fonte sabe, e a
// tela decide o que entra (só preenche campo vazio, nunca rebaixa o total).

// ---------- "não achei" não é "não respondeu" ----------
// Na web, `buscarVolumes` engole a falha e devolve null, e a tela diz "não
// achei" quando o MangaDex nem respondeu. Aqui as três respostas são
// diferentes, e a tela diz a verdade de cada uma (regra 5).
export type Resultado<T> =
  | { estado: "achou"; valor: T }
  | { estado: "nao_achou" }
  | {
      estado: "falhou";
    };

// ---------- o mapa de volumes do MangaDex ----------
// Acompanhar não é descobrir: a obra já está na estante, e estreitar a
// classificação esconderia o mapa dela (a mesma razão da conferida).
const CLASSIFICACAO_COMPLETA =
  "&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica&contentRating[]=pornographic";

// Entre os cinco primeiros, o primeiro cujo título é a obra procurada: o
// mais relevante pode ser a spin-off, e o mapa dela seria o mapa errado.
export function mangaConfiavel(
  resposta: unknown,
  termo: string
): { id: string; titulo: string } | null {
  const lista = (resposta as { data?: unknown[] } | null)?.data;
  if (!Array.isArray(lista)) return null;
  for (const bruto of lista) {
    const m = bruto as { id?: unknown; attributes?: { title?: Record<string, unknown> } } | null;
    const titulos = m?.attributes?.title ?? {};
    const titulo = String(titulos.en || Object.values(titulos)[0] || "");
    if (typeof m?.id === "string" && m.id && tituloConfiavel(termo, titulo)) {
      return { id: m.id, titulo };
    }
  }
  return null;
}

export async function buscarVolumes(
  nome: string,
  ambiente: Ambiente
): Promise<Resultado<{ titulo: string; mapa: Faixa[] }>> {
  const termo = nome.trim();
  if (termo.length < 3) return { estado: "nao_achou" };
  try {
    const busca = await ambiente.invocar("buscar-mangadex", {
      path:
        "/manga?limit=5&order[relevance]=desc" +
        CLASSIFICACAO_COMPLETA +
        "&title=" +
        encodeURIComponent(termo),
    });
    if (busca.error) return { estado: "falhou" };
    const achado = mangaConfiavel(busca.data, termo);
    if (!achado) return { estado: "nao_achou" };
    // Sem filtro de idioma: volume é da obra, e não da tradução.
    const agg = await ambiente.invocar("buscar-mangadex", {
      path: `/manga/${achado.id}/aggregate`,
    });
    if (agg.error) return { estado: "falhou" };
    const mapa = mapaDoAggregate(agg.data);
    return mapa.length
      ? { estado: "achou", valor: { titulo: achado.titulo, mapa } }
      : { estado: "nao_achou" };
  } catch (erro) {
    registrar.aviso("o MangaDex não respondeu aos volumes", erro);
    return { estado: "falhou" };
  }
}

// ---------- total, capa, situação, temporadas e gêneros ----------
export type Completado = {
  titulo: string;
  total: number;
  aprox: boolean;
  pub: EstadoDePublicacao | null;
  capa: string | null;
  temporadas: Faixa[];
  generos: string[];
};

// Série, dorama e filme: o detalhe do TMDB (a mesma Edge Function da busca)
// traz tudo de uma vez — inclusive o mapa de temporadas, que o AniList não
// tem. Só com título confiável: sem ele, o "Dark" procurado traria a série
// de nome parecido.
async function doTmdb(
  nome: string,
  tipo: NomeDeTipo,
  ambiente: Ambiente
): Promise<Completado | null | "falhou"> {
  try {
    const { data, error } = await ambiente.invocar("buscar-tmdb", { nome, tipo });
    if (error) return "falhou";
    const corpo = data as Record<string, unknown> | null;
    // Fonte não configurada ou nada achado: segue para o AniList, como a web.
    if (!corpo || corpo.vazio || corpo.semChave) return null;
    if (corpo.erro || corpo.limite) return "falhou";
    const d = tipo === "filme" ? lerFilme(corpo) : lerSerie(corpo);
    if (!d || !d.titulo || !tituloConfiavel(nome, d.titulo)) return null;
    return {
      titulo: d.titulo,
      total: d.total,
      aprox: Boolean(d.aprox),
      pub: d.pub,
      capa: d.capa,
      temporadas: d.temporadas,
      generos: d.generos,
    };
  } catch (erro) {
    registrar.aviso("o TMDB não respondeu ao completar a obra", erro);
    return "falhou";
  }
}

// A capa de mangá, anime e livro: a primeira sugestão do catálogo com
// título confiável. A busca já junta MangaDex e AniList, já guarda no cache
// do aparelho e já só devolve capa que carrega (`capaQueCarrega`).
async function capaDasSugestoes(
  nome: string,
  tipo: NomeDeTipo,
  ambiente: Ambiente
): Promise<{ capa: string | null; generos: string[] }> {
  try {
    const lista = await buscarSugestoes(nome, tipo, ambiente);
    const s = lista.find((x) => x.capa && tituloConfiavel(nome, x.titulo));
    return { capa: s?.capa ?? null, generos: s?.generos ?? [] };
  } catch {
    return { capa: null, generos: [] };
  }
}

export async function completarObra(
  nome: string,
  tipo: NomeDeTipo,
  ambiente: AmbienteDaContagem
): Promise<Resultado<Completado>> {
  const termo = nome.trim();
  if (termo.length < 3) return { estado: "nao_achou" };

  // Como na web: o TMDB fora do ar derruba a busca ("as bases não
  // responderam"); o TMDB sem a obra segue para o AniList.
  if (fonteDe(tipo).tmdb) {
    const tm = await doTmdb(termo, tipo, ambiente);
    if (tm === "falhou") return { estado: "falhou" };
    if (tm) return { estado: "achou", valor: tm };
  }

  // O resto: a contagem da conferida diária (catálogo compartilhado, depois
  // as fontes cruzadas). Ela não lança: fonte fora do ar é "não sei".
  const [contagem, extra] = await Promise.all([
    contarCapitulos(termo, tipo, ambiente),
    capaDasSugestoes(termo, tipo, ambiente),
  ]);
  if (!contagem && !extra.capa) return { estado: "nao_achou" };
  return {
    estado: "achou",
    valor: {
      titulo: contagem?.titulo ?? termo,
      total: contagem?.total ?? 0,
      aprox: contagem?.aprox ?? false,
      pub: contagem?.pub ?? null,
      capa: extra.capa,
      temporadas: [],
      generos: extra.generos,
    },
  };
}
