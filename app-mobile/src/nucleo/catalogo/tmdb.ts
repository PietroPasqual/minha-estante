import { limpar } from "@/nucleo/catalogo/sinopse";
import type { Detalhe, EstadoDePublicacao, Faixa, Sugestao } from "@/nucleo/catalogo/tipos";

// Este arquivo NÃO faz requisição. Ele só lê o que a Edge Function
// `buscar-tmdb` devolve — a chave do TMDB mora no servidor e não pode
// aparecer no app. Assim a leitura tem teste sem rede, e corrigir a
// interpretação de um campo não exige republicar função nenhuma.
//
// Situação da série no mundo, nos três valores que `pub_status` aceita.
const ESTADO: Record<string, EstadoDePublicacao> = {
  ended: "finalizada",
  canceled: "pausada",
  cancelled: "pausada",
  "returning series": "lancamento",
  "in production": "lancamento",
  planned: "lancamento",
  pilot: "lancamento",
  released: "finalizada",
  "post production": "lancamento",
  rumored: "lancamento",
};

export const estadoDe = (status: unknown): EstadoDePublicacao =>
  ESTADO[
    String(status ?? "")
      .trim()
      .toLowerCase()
  ] ?? "lancamento";

const CAPA = "https://image.tmdb.org/t/p/w500";

// `poster_path` vem como "/abc123.jpg" ou null. A URL se monta aqui e não
// na tela: o prefixo é decisão da fonte, não do componente.
export const capaDe = (caminho: unknown): string | null =>
  typeof caminho === "string" && caminho.trim() ? CAPA + caminho.trim() : null;

const ano = (data: unknown): number | null => {
  const n = parseInt(String(data ?? "").slice(0, 4), 10);
  return n >= 1000 && n <= 2200 ? n : null;
};

const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

const ordenarFaixas = (faixas: readonly Faixa[]): Faixa[] =>
  faixas
    .filter(
      (f) =>
        Number.isFinite(f.v) && Number.isFinite(f.de) && Number.isFinite(f.ate) && f.ate >= f.de
    )
    .slice()
    .sort((a, b) => a.de - b.de || a.v - b.v);

// ---------- o mapa de temporadas, de graça ----------
// A numeração do app é contínua ("episódio 24", e não "temporada 2,
// episódio 12"), então as faixas são cumulativas. Duas armadilhas, as duas
// reais: `season_number: 0` é "Especiais" no TMDB e entraria na frente da
// primeira; e temporada anunciada vem com `episode_count: 0`, que
// bagunçaria a contagem de todas as seguintes.
export function mapaDeTemporadas(seasons: unknown): Faixa[] {
  if (!Array.isArray(seasons)) return [];

  const ordenadas = (seasons as { season_number?: unknown; episode_count?: unknown }[])
    .filter((s) => s && Number(s.season_number) > 0 && Number(s.episode_count) > 0)
    .sort((a, b) => Number(a.season_number) - Number(b.season_number));

  const faixas: Faixa[] = [];
  let anterior = 0;
  for (const s of ordenadas) {
    const qtd = Number(s.episode_count);
    faixas.push({ v: Number(s.season_number), de: anterior + 1, ate: anterior + qtd });
    anterior += qtd;
  }
  return ordenarFaixas(faixas);
}

type Bruto = Record<string, unknown>;

const listaDeTextos = (v: unknown): string[] => (Array.isArray(v) ? (v as string[]) : []);

// O id do TMDB e o do IMDb como string — o catálogo canônico trata 30002 e
// "30002" como valores diferentes num jsonb, e duas entradas da mesma obra
// nunca se encontrariam.
function idsDe(d: Bruto): Record<string, string> {
  const saida: Record<string, string> = {};
  const tmdb = d.id === 0 || d.id === null || d.id === undefined ? null : String(d.id).trim();
  if (tmdb) saida.tmdb = tmdb;

  const externos = d.external_ids as Bruto | undefined;
  const imdb = texto(d.imdb_id) ?? texto(externos?.imdb_id);
  if (imdb) saida.imdb = imdb;

  return saida;
}

export function lerSerie(d: unknown): Detalhe | null {
  if (!d || typeof d !== "object") return null;
  const bruto = d as Bruto;

  const titulo = texto(bruto.name) ?? texto(bruto.original_name);
  if (!titulo) return null;

  const temporadas = mapaDeTemporadas(bruto.seasons);
  // `number_of_episodes` é o número oficial; a soma das temporadas serve de
  // reserva quando ele não vem — e aí o total é "aproximado".
  const oficial = Number(bruto.number_of_episodes);
  const somado = temporadas.length > 0 ? (temporadas[temporadas.length - 1] as Faixa).ate : 0;

  return {
    titulo,
    total: oficial > 0 ? oficial : somado,
    aprox: !(oficial > 0) && somado > 0,
    pub: estadoDe(bruto.status),
    capa: capaDe(bruto.poster_path),
    ano: ano(bruto.first_air_date),
    sinopse: limpar(texto(bruto.overview) ?? ""),
    adulto: bruto.adult === true,
    generos: listaDeTextos(bruto.generos ?? bruto.genres),
    temporadas,
    ids: idsDe(bruto),
  };
}

// O total de um filme é a DURAÇÃO em minutos: a coluna `chapter` guarda
// minutos quando o tipo é filme (TIPOS.filme.minutos).
export function lerFilme(d: unknown): Detalhe | null {
  if (!d || typeof d !== "object") return null;
  const bruto = d as Bruto;

  const titulo = texto(bruto.title) ?? texto(bruto.original_title);
  if (!titulo) return null;

  const minutos = Number(bruto.runtime);
  return {
    titulo,
    total: minutos > 0 ? minutos : 0,
    aprox: false,
    pub: estadoDe(bruto.status),
    capa: capaDe(bruto.poster_path),
    ano: ano(bruto.release_date),
    sinopse: limpar(texto(bruto.overview) ?? ""),
    adulto: bruto.adult === true,
    generos: listaDeTextos(bruto.generos ?? bruto.genres),
    temporadas: [],
    ids: idsDe(bruto),
  };
}

// ---------- a lista de sugestões ----------
// Sai da MESMA resposta: a busca do TMDB devolve cinco resultados junto com
// o detalhe. O que a lista não tem é a contagem de episódios — isso só
// existe no detalhe, um por obra. Escolher uma completa o número.
export function lerLista(resposta: unknown, tipo = "serie"): Sugestao[] {
  const envelope = (resposta ?? {}) as Bruto;
  const brutos = Array.isArray(envelope.resultados) ? (envelope.resultados as Bruto[]) : [];
  const ehFilme = tipo === "filme";

  const saida: Sugestao[] = [];
  for (const r of brutos) {
    const titulo = ehFilme
      ? (texto(r.title) ?? texto(r.original_title))
      : (texto(r.name) ?? texto(r.original_name));
    if (!titulo) continue;

    saida.push({
      id: String(r.id),
      titulo,
      total: 0,
      pub: "lancamento",
      capa: capaDe(r.poster_path),
      ano: ano(ehFilme ? r.release_date : r.first_air_date),
      sinopse: limpar(r.overview as string),
      // o `genre_ids` da busca é numérico e não diz nada a ninguém; os
      // gêneros por extenso só vêm no detalhe, ao escolher
      generos: [],
      altTitles: [],
      adulto: r.adult === true,
      ids: idsDe(r),
    });
  }
  return saida;
}

// ---------- os episódios de uma temporada (ADR 0076) ----------
// O modo `serie` + `temporada` da `buscar-tmdb`: número e nome de cada
// episódio, em pt-BR e em inglês. Nome vazio, e o "Episódio 3" que o TMDB
// põe onde falta tradução, não entram: não conferem com nada e casariam
// com o título genérico de outra série.
const NOME_GENERICO = /^(epis[oó]dio|episode)\s*\d+$/i;

export function lerTemporada(d: unknown): { numero: number; nomes: string[] }[] | null {
  const lista = (d as { episodios?: unknown } | null)?.episodios;
  if (!Array.isArray(lista)) return null;
  const saida: { numero: number; nomes: string[] }[] = [];
  for (const bruto of lista as Bruto[]) {
    const numero = Number(bruto?.numero);
    if (!Number.isInteger(numero) || numero <= 0) continue;
    const nomes = [texto(bruto.nome), texto(bruto.nomeEmIngles)].filter(
      (n): n is string => n !== null && !NOME_GENERICO.test(n)
    );
    saida.push({ numero, nomes: [...new Set(nomes)] });
  }
  return saida;
}
