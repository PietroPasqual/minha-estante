import { ESTADO_ANILIST } from "@/nucleo/catalogo/anilist";
import { aOferecer } from "@/nucleo/generos";
import { ehPublicacao, type Publicacao } from "@/nucleo/publicacao";
import { NOMES_DE_TIPO, normalizar, type NomeDeStatus, type NomeDeTipo } from "@/nucleo/tipos";
import type { Faixa } from "@/nucleo/volumes";

// ---------- importar uma lista de fora (Passo 9i, ADR 0035) ----------
// Porte de `lib/importar.js`, conferido por vetor. Só as REGRAS: como o
// status de lá vira o daqui, o que uma entrada vira como obra, e o que já
// está na estante. Ler a fonte é do leitor (o do AniList está logo abaixo);
// gravar é do repositório.
//
// O contrato do meio, igual ao da web, para uma fonte nova (o MyAnimeList,
// o Trakt) entrar mexendo num arquivo novo e em nenhum antigo:
export type Entrada = {
  fonte: string;
  idExterno: string | null;
  titulo: string;
  titulos: string[];
  tipo?: string | null;
  statusExterno: unknown;
  progresso: unknown;
  total: unknown;
  nota: unknown;
  pub: Publicacao | null;
  capa: string | null;
  notas: string;
  generos?: readonly (string | null | undefined)[];
};

// ---------- uma tabela de status para todas as fontes ----------
// A chave é o valor da plataforma em maiúsculas, sem espaço, hífen nem
// sublinhado: "On-Hold" do MAL e "PAUSED" do AniList na mesma tabela.
// DROPPED vai para Dropado (desistir tem casa própria desde 26/09), com ou
// sem progresso.
// prettier-ignore
const MAPA_STATUS: Record<string, NomeDeStatus> = {
  CURRENT: "lendo",
  WATCHING: "lendo",
  READING: "lendo",
  REPEATING: "lendo",
  PLANNING: "comecar",
  PLANTOREAD: "comecar",
  PLANTOWATCH: "comecar",
  COMPLETED: "finalizado",
  PAUSED: "em_pausa",
  ONHOLD: "em_pausa",
  DROPPED: "dropado",
};

export const chaveDeStatus = (bruto: unknown): string =>
  String(bruto ?? "")
    .toUpperCase()
    .replace(/[\s_-]/g, "");

// Desconhecido vai para a Fila: o único destino que não afirma nada de
// errado. Descartar seria perder obra em silêncio.
export const statusDe = (bruto: unknown): NomeDeStatus =>
  MAPA_STATUS[chaveDeStatus(bruto)] ?? "comecar";

// Todos os nomes pelos quais a entrada pode já estar salva: o AniList dá
// inglês, romaji e nativo, e quem cadastrou "Kimetsu no Yaiba" à mão não
// quer um "Demon Slayer" repetido.
export function chavesDaEntrada(entrada: Pick<Entrada, "titulo" | "titulos"> | null): string[] {
  const nomes = [entrada?.titulo, ...(entrada?.titulos ?? [])];
  const vistas = new Set<string>();
  for (const n of nomes) {
    const k = normalizar(n);
    if (k) vistas.add(k);
  }
  return [...vistas];
}

// ---------- uma entrada vira uma obra ----------
export type ObraImportada = {
  name: string;
  tipo: NomeDeTipo;
  chapter: number;
  status: NomeDeStatus;
  lastChapter: number | null;
  tags: string[];
  rating?: number;
  coverUrl?: string;
  pubStatus?: Publicacao;
  // A anotação PRIVADA (`obras_notas`): o que a pessoa escreveu para si.
  nota?: string;
  // ---------- o resto da obra, quando vem de um backup (Passo 12g) ----------
  // A lista de fora (AniList) não tem estes campos; o backup do Estanty tem.
  link?: string;
  favorite?: boolean;
  primeiroCapitulo?: number | null;
  serie?: string;
  temporada?: number | null;
  volumes?: Faixa[];
  releituras?: string[];
  finalizacoes?: string[];
  resenha?: string;
  resenhaSpoiler?: boolean;
};

const inteiroPositivo = (v: unknown): number => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const tipoDaEntrada = (t: unknown): NomeDeTipo =>
  typeof t === "string" && (NOMES_DE_TIPO as string[]).includes(t) ? (t as NomeDeTipo) : "manga";

export function obraDeEntrada(entrada: Entrada | null | undefined): ObraImportada | null {
  if (!entrada?.titulo) return null;
  const status = statusDe(entrada.statusExterno);
  const total = inteiroPositivo(entrada.total);
  let chapter = inteiroPositivo(entrada.progresso);
  // Terminou lá, então terminou aqui — com o número no fim (o MAL exporta 0
  // episódio para série marcada completa sem contar).
  if (status === "finalizado" && total > 0 && chapter < total) chapter = total;
  // Progresso maior que o total: quem manda é o progresso, que é o que a
  // pessoa sabe.
  const lastChapter = total > 0 ? Math.max(total, chapter) : null;

  const obra: ObraImportada = {
    name: String(entrada.titulo).trim(),
    tipo: tipoDaEntrada(entrada.tipo),
    chapter,
    status,
    lastChapter,
    // O gênero ENTRA sozinho como tag aqui (no cadastro à mão ele é só
    // oferecido): chegam trezentas obras de uma vez, e não há tela em que
    // oferecer. Traduzido e sem repetir, pela mesma `aOferecer`.
    tags: aOferecer(entrada.generos, []),
  };
  const nota = Number(entrada.nota);
  if (Number.isFinite(nota) && nota > 0) obra.rating = Math.min(10, Math.round(nota * 10) / 10);
  if (entrada.capa) obra.coverUrl = entrada.capa;
  if (entrada.pub) obra.pubStatus = entrada.pub;
  const notas = String(entrada.notas ?? "").trim();
  if (notas) obra.nota = notas;
  return obra;
}

// ---------- a prévia ----------
// Separa o novo do que já está na estante ANTES de gravar qualquer coisa.
//
// ---------- a diferença: o nome vale junto do TIPO ----------
// A web compara só o nome, e por isso o anime de "Frieren" vira repetição
// do mangá de "Frieren" — na estante e dentro da própria lista do AniList,
// que traz os dois. No app, nome sem tipo não identifica obra (ADR 0031: o
// mangá e o anime são duas obras, com dois progressos), e a Descobrir já
// diz "＋ Fila" para o anime de quem tem o mangá. A prévia diz o mesmo.
export type ItemDaPrevia = { entrada: Entrada; obra: ObraImportada };
export type Previa<T> = {
  novas: ItemDaPrevia[];
  duplicadas: (ItemDaPrevia & { existente: T | null })[];
  invalidas: unknown[];
};

const chaveComTipo = (tipo: string, nome: string) => `${tipo}:${nome}`;

export function prepararImportacao<T extends { name?: string | null; tipo?: string | null }>(
  entradas: readonly (Entrada | null)[] | null | undefined,
  obras: readonly T[] | null | undefined
): Previa<T> {
  const naEstante = new Map<string, T>();
  for (const o of obras ?? []) {
    const k = normalizar(o?.name);
    const chave = k ? chaveComTipo(tipoDaEntrada(o?.tipo), k) : "";
    if (chave && !naEstante.has(chave)) naEstante.set(chave, o);
  }
  const previa: Previa<T> = { novas: [], duplicadas: [], invalidas: [] };
  // A lista de fora repete (o XML do MAL traz a mesma linha duas vezes).
  const jaVistas = new Set<string>();
  for (const entrada of entradas ?? []) {
    const obra = obraDeEntrada(entrada);
    if (!obra || !entrada) {
      previa.invalidas.push(entrada);
      continue;
    }
    const chaves = chavesDaEntrada(entrada).map((k) => chaveComTipo(obra.tipo, k));
    const igual = chaves.map((k) => naEstante.get(k)).find(Boolean);
    if (igual) {
      previa.duplicadas.push({ entrada, obra, existente: igual });
      continue;
    }
    if (chaves.some((k) => jaVistas.has(k))) {
      previa.duplicadas.push({ entrada, obra, existente: null });
      continue;
    }
    chaves.forEach((k) => jaVistas.add(k));
    previa.novas.push({ entrada, obra });
  }
  return previa;
}

// "X importadas · Y já estavam · Z falharam." — a frase que diz se deu certo.
export function resumoDaImportacao({
  criadas = 0,
  falhas = 0,
  duplicadas = 0,
}: { criadas?: number; falhas?: number; duplicadas?: number } = {}): string {
  const partes = [criadas === 1 ? "1 obra importada" : `${criadas} obras importadas`];
  if (duplicadas) partes.push(duplicadas === 1 ? "1 já estava" : `${duplicadas} já estavam`);
  if (falhas) partes.push(falhas === 1 ? "1 falhou" : `${falhas} falharam`);
  return partes.join(" · ") + ".";
}

// ---------- o leitor do AniList ----------
// O `entradaDe` de `services/importers/anilist.js`, que lá mora junto da
// rede e não é exportado: aqui é função pura, com teste que cita a web.
// Uma entrada da `MediaListCollection` vira o contrato do meio. ANIME é
// anime; o resto do tipo MANGA é mangá (a web também não separa a novel).
export function entradaDoAniList(e: unknown): Entrada | null {
  const bruta = (e ?? {}) as Record<string, unknown>;
  const m = (bruta.media ?? {}) as Record<string, unknown>;
  const t = (m.title ?? {}) as Record<string, unknown>;
  const nomes = [t.english, t.romaji, t.native].filter(
    (x): x is string => typeof x === "string" && x !== ""
  );
  const titulo = nomes[0];
  if (!titulo) return null;
  const tipo: NomeDeTipo = m.type === "ANIME" ? "anime" : "manga";
  const pub = ESTADO_ANILIST[String(m.status)];
  const capa = (m.coverImage as { large?: unknown } | undefined)?.large;
  return {
    fonte: "anilist",
    idExterno: m.id ? String(m.id) : null,
    titulo,
    titulos: nomes,
    tipo,
    statusExterno: bruta.status,
    progresso: bruta.progress,
    total: tipo === "anime" ? m.episodes : m.chapters,
    nota: bruta.score,
    pub: ehPublicacao(pub) ? pub : null,
    capa: typeof capa === "string" && capa ? capa : null,
    notas: typeof bruta.notes === "string" ? bruta.notes : "",
    generos: Array.isArray(m.genres)
      ? (m.genres as unknown[]).filter((g): g is string => typeof g === "string" && g !== "")
      : [],
  };
}

// As duas coleções (mangá e anime) numa lista, sem repetir o mesmo id.
export function entradasDoAniList(colecoes: readonly unknown[][]): Entrada[] {
  const vistos = new Set<string>();
  const saida: Entrada[] = [];
  for (const bruta of colecoes.flat()) {
    const entrada = entradaDoAniList(bruta);
    if (!entrada) continue;
    const chave = entrada.idExterno ?? entrada.titulo;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    saida.push(entrada);
  }
  return saida;
}
