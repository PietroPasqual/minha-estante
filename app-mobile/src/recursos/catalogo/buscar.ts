import { comoSugestao } from "@/nucleo/catalogo/anilist";
import { lerBuscaMangaDex } from "@/nucleo/catalogo/mangadex";
import { mesclarSugestoes, type SugestaoComNota } from "@/nucleo/catalogo/mesclar";
import { lerBuscaOpenLibrary } from "@/nucleo/catalogo/openlibrary";
import { lerLista } from "@/nucleo/catalogo/tmdb";
import { criarPorteiro } from "@/nucleo/limite";
import type { NomeDeTipo } from "@/nucleo/tipos";
import { registrar } from "@/seguranca/logger";

export const TEMPO_LIMITE_MS = 8_000;
export const QUANTAS_SUGESTOES = 5;
export const MINIMO_DE_LETRAS = 3;

// ---------- descobrir não é o mesmo que acompanhar ----------
// O MangaDex classifica cada obra em safe, suggestive, erotica ou
// pornographic. A lista de sugestões é o primeiro lugar do app onde aparece
// obra que a pessoa NÃO escolheu — quem digita três letras não pediu capa
// pornográfica. Acompanhar a contagem de uma obra que já está na estante é
// outra coisa, e ali estreitar não protege ninguém.
//
// Este arquivo só descobre.
export const CLASSIFICACAO_DESCOBERTA = "&contentRating[]=safe&contentRating[]=suggestive";

// ---------- onde procurar cada tipo ----------
// `campo` existe porque o total não é a mesma coisa em todo tipo: filme
// guarda MINUTOS em `chapter`.
//
// O `type` do AniList não separa mangá de livro — `MANGA`, para ele, é tudo
// que se lê, incluindo `NOVEL`. O corte é pelo `format`, e a assimetria é de
// propósito: mangá é escrito como EXCLUSÃO e livro como inclusão. "Não sei o
// formato" pode ficar na prateleira larga (mangá é tudo que se lê menos
// novel); não pode ser PROMOVIDO para a estreita, porque livro é novel e
// admitir o desconhecido devolveria mangá para a lista de livro.
//
// ANIME não usa TMDB de propósito: o AniList é melhor nisso, e o TMDB
// mistura anime com série ocidental de um jeito que atrapalharia a contagem.
export type Fonte = {
  anilist: "MANGA" | "ANIME";
  formatos?: string[];
  formatosFora?: string[];
  mangadex: boolean;
  tmdb: boolean;
  openlibrary: boolean;
  campo: string;
};

// prettier-ignore
export const FONTES = {
  manga:  { anilist: "MANGA", formatosFora: ["NOVEL"], mangadex: true,  tmdb: false, openlibrary: false, campo: "chapters" },
  livro:  { anilist: "MANGA", formatos: ["NOVEL"],     mangadex: false, tmdb: false, openlibrary: true,  campo: "chapters" },
  anime:  { anilist: "ANIME",                          mangadex: false, tmdb: false, openlibrary: false, campo: "episodes" },
  serie:  { anilist: "ANIME",                          mangadex: false, tmdb: true,  openlibrary: false, campo: "episodes" },
  dorama: { anilist: "ANIME",                          mangadex: false, tmdb: true,  openlibrary: false, campo: "episodes" },
  filme:  { anilist: "ANIME",                          mangadex: false, tmdb: true,  openlibrary: false, campo: "duration" },
} as const satisfies Record<NomeDeTipo, Fonte>;

export const fonteDe = (tipo: NomeDeTipo): Fonte => FONTES[tipo] ?? FONTES.manga;

// ---------- `livro` conta PÁGINA, e o AniList conta CAPÍTULO ----------
// A mescla resolve `total` pela MAIOR das duas — o que aqui compararia
// página com capítulo e deixaria vencer o número maior, não o certo. O
// AniList entra com capa, ano, nota e sinopse, e CALA sobre o total. O card
// só mostra a unidade quando há número, então ele deixa de falar de tamanho
// em vez de falar errado.
const CONTA_EM_OUTRA_UNIDADE = new Set<NomeDeTipo>(["livro"]);

export const semContagemAlheia = <T extends { total: number }>(
  lista: readonly T[],
  tipo: NomeDeTipo
): T[] => (CONTA_EM_OUTRA_UNIDADE.has(tipo) ? lista.map((s) => ({ ...s, total: 0 })) : [...lista]);

// ---------- o formato ausente cai para o lado LARGO ----------
// `format_not_in` deixa passar quem não tem formato; `format_in` não.
export const combinaOFormato = (
  media: { format?: string | null } | null,
  fonte: Fonte
): boolean => {
  const formato = media?.format;
  if (fonte.formatosFora) return !formato || !fonte.formatosFora.includes(formato);
  if (fonte.formatos) return fonte.formatos.includes(formato ?? "");
  return true;
};

export async function buscarComPrazo(
  url: string,
  ms = TEMPO_LIMITE_MS,
  opcoes: RequestInit = {},
  buscar: typeof fetch = fetch
): Promise<Response> {
  const controle = new AbortController();
  const corta = setTimeout(() => controle.abort(), ms);
  try {
    return await buscar(url, { ...opcoes, signal: controle.signal });
  } finally {
    clearTimeout(corta);
  }
}

export const porteiroOpenLibrary = criarPorteiro({ padrao: 60, teto: 300 });
export const porteiroAniList = criarPorteiro({ padrao: 60, teto: 300 });

export type Invocador = (
  nome: string,
  corpo: Record<string, unknown>
) => Promise<{ data: unknown; error: unknown }>;

export type Cache = {
  ler(nome: string, tipo: NomeDeTipo, limite: number): Promise<SugestaoComNota[] | null>;
  gravar(
    nome: string,
    tipo: NomeDeTipo,
    limite: number,
    lista: readonly SugestaoComNota[]
  ): Promise<boolean>;
};

export type Ambiente = {
  invocar: Invocador;
  buscar?: typeof fetch;
  agora?: () => number;
  cache?: Cache;
};

// ---------- "não achei" não é "não respondeu" ----------
// Toda fonte devolve lista vazia quando dá errado, e a lista vazia segue
// sendo o contrato: quem completa contagem ou importa não quer saber por
// quê. A Nova obra quer, como o site: dizer "não achei" quando o catálogo
// estava fora do ar manda a pessoa preencher à mão sem motivo. O placar
// conta, numa busca, quantas fontes foram perguntadas e quantas não
// responderam (erro, prazo estourado, cota, pausa pedida).
export type Placar = { perguntadas: number; falharam: number };
const novoPlacar = (): Placar => ({ perguntadas: 0, falharam: 0 });
const respondeu = (p?: Placar) => {
  if (p) p.perguntadas++;
};
const falhou = (p?: Placar) => {
  if (!p) return;
  p.perguntadas++;
  p.falharam++;
};

// ---------- a resposta da função diz mais do que "deu" ou "não deu" ----------
// `semChave` é fonte não configurada, `limite` é cota estourada, `vazio` é
// busca sem resultado. Nenhum dos três estoura: os três viram lista vazia e a
// tela segue. Tratar "sem chave" como falha faria a pessoa tentar de novo
// contra uma configuração que nunca vai mudar sozinha — ela nem entra no
// placar. A cota, sim: é o catálogo que não respondeu agora.
async function viaTmdb(
  termo: string,
  tipo: NomeDeTipo,
  ambiente: Ambiente,
  placar?: Placar
): Promise<SugestaoComNota[]> {
  try {
    const { data, error } = await ambiente.invocar("buscar-tmdb", { nome: termo, tipo });
    if (error || !data || typeof data !== "object") {
      falhou(placar);
      return [];
    }
    const corpo = data as Record<string, unknown>;
    if (corpo.semChave) return [];
    if (corpo.erro || corpo.limite) {
      falhou(placar);
      return [];
    }
    respondeu(placar);
    if (corpo.vazio) return [];
    return lerLista(corpo, tipo);
  } catch {
    falhou(placar);
    return [];
  }
}

// ---------- sem a Edge Function, a busca de mangá não funciona ----------
// A API do MangaDex não libera acesso direto (CORS), e a reserva da web
// eram três proxies de terceiros — serviços sem contrato e sem política de
// retenção conhecida, por onde passava tudo que alguém digitasse. A troca é
// esta: melhor uma busca que avisa que está fora do ar do que uma que manda
// o que a pessoa digitou para um servidor qualquer.
async function viaMangaDex(
  termo: string,
  ambiente: Ambiente,
  placar?: Placar
): Promise<SugestaoComNota[]> {
  try {
    const path =
      `/manga?limit=${QUANTAS_SUGESTOES}&order[relevance]=desc` +
      CLASSIFICACAO_DESCOBERTA +
      "&includes[]=cover_art&title=" +
      encodeURIComponent(termo);

    const { data, error } = await ambiente.invocar("buscar-mangadex", { path });
    if (error || !data) {
      falhou(placar);
      return [];
    }
    respondeu(placar);
    return lerBuscaMangaDex(data, termo);
  } catch {
    falhou(placar);
    return [];
  }
}

export const CAMPOS_DA_SUGESTAO = `
  id idMal status chapters episodes duration averageScore isAdult season seasonYear format
  title { english romaji native }
  synonyms description genres
  startDate { year }
  coverImage { large }
`;

// `SEARCH_MATCH` ordena por proximidade com o que foi digitado — o
// equivalente ao `order[relevance]` do MangaDex.
//
// `isAdult: false` é o mesmo portão do CLASSIFICACAO_DESCOBERTA, do outro
// lado: sem ele o AniList devolve hentai na lista de quem digitou um nome
// parecido. É argumento da consulta, e não filtro depois — o que não vem não
// gasta requisição nem chega perto da tela.
async function viaAniList(
  termo: string,
  fonte: Fonte,
  ambiente: Ambiente,
  placar?: Placar
): Promise<SugestaoComNota[]> {
  const agora = ambiente.agora ?? Date.now;
  if (porteiroAniList.barrado(agora())) {
    falhou(placar);
    return [];
  }

  try {
    const r = await buscarComPrazo(
      "https://graphql.anilist.co",
      TEMPO_LIMITE_MS,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          query: `query ($q: String, $t: MediaType, $n: Int) {
            Page(perPage: $n) {
              media(search: $q, type: $t, sort: SEARCH_MATCH, isAdult: false) { ${CAMPOS_DA_SUGESTAO} }
            }
          }`,
          variables: { q: termo, t: fonte.anilist, n: QUANTAS_SUGESTOES },
        }),
      },
      ambiente.buscar ?? fetch
    );

    // Um 429 virando lista vazia é indistinguível de "não achei nada": a
    // pessoa apaga uma letra, digita de novo, e cada tentativa empurra o
    // limite mais para a frente.
    if (r.status === 429) {
      porteiroAniList.barrar(r.headers?.get?.("Retry-After") ?? null, agora());
      falhou(placar);
      return [];
    }
    if (!r.ok) {
      falhou(placar);
      return [];
    }

    const j = (await r.json()) as { data?: { Page?: { media?: unknown[] } } };
    respondeu(placar);
    const lista = (j?.data?.Page?.media ?? []) as Record<string, unknown>[];
    // O corte por formato acontece na volta porque a consulta já gastou a
    // vaga da página; na web ele também vai no `format_in` quando dá.
    const doTipo = lista.filter((m) => combinaOFormato(m as { format?: string | null }, fonte));
    return comoSugestao(doTipo, fonte.campo, termo);
  } catch {
    falhou(placar);
    return [];
  }
}

const CAMPOS_OL = "key,title,author_name,first_publish_year,cover_i,number_of_pages_median,subject";

async function viaOpenLibrary(
  termo: string,
  ambiente: Ambiente,
  placar?: Placar
): Promise<SugestaoComNota[]> {
  const agora = ambiente.agora ?? Date.now;
  if (porteiroOpenLibrary.barrado(agora())) {
    falhou(placar);
    return [];
  }

  try {
    const url =
      "https://openlibrary.org/search.json" +
      `?q=${encodeURIComponent(termo)}&limit=${QUANTAS_SUGESTOES}&fields=${CAMPOS_OL}`;
    const r = await buscarComPrazo(url, TEMPO_LIMITE_MS, {}, ambiente.buscar ?? fetch);

    if (r.status === 429) {
      porteiroOpenLibrary.barrar(r.headers?.get?.("Retry-After") ?? null, agora());
      falhou(placar);
      return [];
    }
    if (!r.ok) {
      falhou(placar);
      return [];
    }
    const corpo: unknown = await r.json();
    respondeu(placar);
    return lerBuscaOpenLibrary(corpo, QUANTAS_SUGESTOES);
  } catch {
    falhou(placar);
    return [];
  }
}

// ---------- mangá e livro perguntam às DUAS fontes e juntam ----------
// Em cascata, se a primeira respondesse qualquer coisa a segunda nunca era
// consultada — e a lista ficava com os defeitos da primeira mesmo quando a
// outra sabia responder melhor. Medido na web: "Solo leveling" como MANGÁ
// dava capa de aviso e "sem contagem" em 3 de 4; o mesmo termo como LIVRO
// dava capa de verdade, 201 capítulos e nota.
//
// As duas em PARALELO, e não em sequência: são serviços diferentes, uma não
// depende da resposta da outra, e em série a espera seria a soma.
async function naRede(
  termo: string,
  tipo: NomeDeTipo,
  ambiente: Ambiente,
  placar?: Placar
): Promise<SugestaoComNota[]> {
  const fonte = fonteDe(tipo);

  // O MangaDex vai primeiro na mescla porque é o título dele que a pessoa
  // reconhece em manhwa e manhua.
  if (fonte.mangadex) {
    const [doMangaDex, doAniList] = await Promise.all([
      viaMangaDex(termo, ambiente, placar),
      viaAniList(termo, fonte, ambiente, placar),
    ]);
    const juntas = mesclarSugestoes([doMangaDex, doAniList], QUANTAS_SUGESTOES);
    if (juntas.length > 0) return juntas;
  }

  // A Open Library vai primeiro porque em livro é o título dela que a pessoa
  // reconhece. Sem id em comum entre os dois catálogos, a junção é por
  // título — o único parentesco que existe ali.
  if (fonte.openlibrary) {
    const [daOpenLibrary, doAniList] = await Promise.all([
      viaOpenLibrary(termo, ambiente, placar),
      viaAniList(termo, fonte, ambiente, placar),
    ]);
    const juntas = mesclarSugestoes(
      [daOpenLibrary, semContagemAlheia(doAniList, tipo)],
      QUANTAS_SUGESTOES,
      true
    );
    if (juntas.length > 0) return juntas;
  }

  // TMDB primeiro nos tipos que ele cobre; lista vazia — fonte não
  // configurada, ou nada achado — cai para o AniList.
  if (fonte.tmdb) {
    const doTmdb = await viaTmdb(termo, tipo, ambiente, placar);
    if (doTmdb.length > 0) return doTmdb.slice(0, QUANTAS_SUGESTOES);
  }

  return viaAniList(termo, fonte, ambiente, placar);
}

// ---------- o segundo portão do adulto, e por que ele fica FORA do cache ----------
// O primeiro portão é a consulta (CLASSIFICACAO_DESCOBERTA e `isAdult:
// false`). Este pega o que passou mesmo assim: a mescla junta MangaDex e
// AniList por id, e um item pode entrar pela lista de um catálogo carregando
// o `adulto` do outro; e a Open Library e o TMDB não têm portão na consulta.
//
// E, sobretudo: o cache do aparelho guarda a resposta ANTIGA. Uma versão
// futura que apertasse a regra encontraria no banco listas montadas pela
// regra velha, e o cache as devolveria sem ir à rede. Por isso o filtro
// ENVOLVE o cache em vez de morar dentro dele — e o que se guarda é a lista
// como a rede a devolveu, não a já filtrada. Dentro, a busca velha
// continuaria passando até a entrada vencer.
export async function buscarSugestoes(
  termo: string,
  tipo: NomeDeTipo,
  ambiente: Ambiente
): Promise<SugestaoComNota[]> {
  const limpo = termo.trim();
  if (limpo.length < MINIMO_DE_LETRAS) return [];

  const lista = await comCache(limpo, tipo, QUANTAS_SUGESTOES, ambiente, () =>
    naRede(limpo, tipo, ambiente)
  );
  return lista.filter((s) => s && s.adulto !== true);
}

// ---------- a mesma busca, dizendo se o catálogo respondeu ----------
// `falhou` só quando a lista veio vazia E nenhuma fonte perguntada
// respondeu. Uma fonte que respondeu "nada" basta para ser "não achei":
// é a resposta de quem olhou. E o que veio do cache respondeu por
// definição — o cache nunca guarda lista vazia.
export async function buscarSugestoesComAviso(
  termo: string,
  tipo: NomeDeTipo,
  ambiente: Ambiente
): Promise<{ lista: SugestaoComNota[]; falhou: boolean }> {
  const limpo = termo.trim();
  if (limpo.length < MINIMO_DE_LETRAS) return { lista: [], falhou: false };

  const placar = novoPlacar();
  const bruta = await comCache(limpo, tipo, QUANTAS_SUGESTOES, ambiente, () =>
    naRede(limpo, tipo, ambiente, placar)
  );
  const lista = bruta.filter((s) => s && s.adulto !== true);
  const ninguemRespondeu = placar.perguntadas > 0 && placar.falharam === placar.perguntadas;
  return { lista, falhou: bruta.length === 0 && ninguemRespondeu };
}

// O cache fica por fora da rede também: acha, devolve; não acha, deixa a
// busca de sempre acontecer com todos os portões e toda a espera de 429 que
// ela já tem.
//
// Falha do cache nunca impede uma busca: ler que estoura vira "não achei", e
// gravar que estoura vira aviso no log. O pior caso é a busca de sempre.
//
// O "Para você" (Passo 9g) guarda aqui também, com um termo que ninguém
// digita ("genero:r2:Fantasy:p1") e o limite dele: é a mesma porta da web.
export async function comCache(
  termo: string,
  tipo: NomeDeTipo,
  limite: number,
  ambiente: Ambiente,
  daRede: () => Promise<SugestaoComNota[]>
): Promise<SugestaoComNota[]> {
  const cache = ambiente.cache;
  if (!cache) return daRede();

  try {
    const guardada = await cache.ler(termo, tipo, limite);
    if (guardada) return guardada;
  } catch (erro) {
    registrar.aviso("não deu para ler o cache de busca", erro);
  }

  const lista = await daRede();
  try {
    await cache.gravar(termo, tipo, limite, lista);
  } catch (erro) {
    registrar.aviso("não deu para gravar o cache de busca", erro);
  }
  return lista;
}
