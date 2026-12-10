// ---------- casamento inteligente via catálogo (ADR 0076) ----------
// Resolve automaticamente os casos em que o streaming omite parte dos dados:
// - HBO Max: tem a série e o título do episódio, mas não publica temporada/número;
// - Netflix: tem temporada, número e título do episódio, mas não publica a série;
// - Crunchyroll: só publica título do episódio, duração e MEDIA_ID;
// - Futuros streamings: qualquer subconjunto acima, sem lógica duplicada por app.
//
// Módulo 100% puro: recebe a leitura, a estante e o índice local de episódios,
// sem tocar em rede nem em banco.

import {
  avancoDe,
  casarComEstante,
  episodioNaObra,
  normalizarTituloStreaming,
  temporadaFixaDe,
  type Casamento,
  type ContextoDeCasamento,
  type ObraParaCasar,
  type OQueTocou,
  type VinculoDeStreaming,
} from "@/nucleo/casarComEstante";
import { normalizar, type NomeDeTipo } from "@/nucleo/tipos";

export type EpisodioCatalogo = {
  tmdbId: string;
  temporada: number;
  episodio: number;
  nomePt: string;
  nomePtNorm: string;
  nomeEn: string | null;
  nomeEnNorm: string | null;
  duracaoMin: number | null;
};

export type ObraComCatalogo<O extends ObraParaCasar = ObraParaCasar> = O & {
  tmdbId: string | null;
  aliases?: readonly string[];
};

export type CertezaDoCatalogo = "catalogo-exato" | "catalogo-provavel" | "vinculo-salvo";

export type ResolucaoDeCatalogo<O extends ObraParaCasar = ObraParaCasar> =
  | {
      situacao: "resolvido";
      obra: O;
      temporada: number | null;
      episodio: number | null;
      certeza: CertezaDoCatalogo;
      motivo: string;
    }
  | { situacao: "varias"; obras: O[] }
  | { situacao: "nao-encontrado" };

export const TOLERANCIA_EXATA_MS = 3 * 60_000; // ±3 min para desempate
export const TOLERANCIA_APROXIMADA_MS = 2 * 60_000; // ±2 min para match aproximado
export const TOLERANCIA_CRUNCHYROLL_MS = 4 * 60_000; // ±4 min para validação no Crunchyroll
// Alias mantido para compatibilidade com importações existentes.
export const TOLERANCIA_DURACAO_MS = TOLERANCIA_EXATA_MS;

const JACCARD_MINIMO = 0.6;

const MOTIVO_SEM_TRADUCAO = "Próximo episódio (o catálogo ainda não traduziu o título)";

export function duracaoCompativel(
  duracaoMs: number | null | undefined,
  duracaoMin: number | null | undefined,
  toleranciaMs: number
): boolean {
  if (
    duracaoMs === null ||
    duracaoMs === undefined ||
    duracaoMin === null ||
    duracaoMin === undefined
  ) {
    return false;
  }
  if (duracaoMin <= 0) return false;
  return Math.abs(duracaoMs - duracaoMin * 60_000) <= toleranciaMs;
}

function tokensDe(textoNorm: string): Set<string> {
  const conjunto = new Set<string>();
  for (const palavra of textoNorm.split(" ")) {
    if (palavra.length >= 3) conjunto.add(palavra);
  }
  return conjunto;
}

export function jaccardTokens(aNorm: string, bNorm: string): number {
  const ta = tokensDe(aNorm);
  const tb = tokensDe(bNorm);
  if (ta.size === 0 || tb.size === 0) return 0;
  let intersecao = 0;
  for (const t of ta) {
    if (tb.has(t)) intersecao += 1;
  }
  const uniao = ta.size + tb.size - intersecao;
  return uniao === 0 ? 0 : intersecao / uniao;
}

function tituloBateExato(alvo: string, ep: EpisodioCatalogo): boolean {
  return ep.nomePtNorm === alvo || (ep.nomeEnNorm !== null && ep.nomeEnNorm === alvo);
}

function bateAproximadoTexto(alvo: string, candidato: string): boolean {
  const j = jaccardTokens(alvo, candidato);
  if (j >= JACCARD_MINIMO) return true;
  // Títulos curtos de 2 palavras (ex.: "Velhos Conhecidos" vs "Velhos Amigos")
  // têm Jaccard 1/3 mesmo compartilhando metade das palavras; exigem duração ±2 min
  // e unicidade na temporada atual no chamador.
  const ta = tokensDe(alvo);
  const tb = tokensDe(candidato);
  if (ta.size === 2 && tb.size === 2) {
    for (const t of ta) {
      if (tb.has(t)) return true;
    }
  }
  return false;
}

function tituloBateAproximado(alvo: string, ep: EpisodioCatalogo): boolean {
  return (
    bateAproximadoTexto(alvo, ep.nomePtNorm) ||
    (ep.nomeEnNorm !== null && bateAproximadoTexto(alvo, ep.nomeEnNorm))
  );
}

// ---------- temporadas de anime cadastradas separadas ----------
// O AniList (de onde vêm os animes da estante) separa cada temporada numa
// obra: "Solo Leveling" (12 eps) e "Solo Leveling Season 2 -Arise from the
// Shadow-" (13). No TMDB as duas são a MESMA série — e, nesse caso, numa
// temporada só: o 2º episódio da Season 2 é o T1:E14 de lá. O episódio da
// Crunchyroll batia nas duas obras e o app perguntava "2 obras com esse
// nome" (medido em dez/2026). Em outras séries o TMDB separa (Frieren T2).
//
// A ordem das partes sai do nome ("Season 2", "2nd Season", "2ª Temporada",
// "Temporada 2", "S2"; sem marca, a primeira) ou da temporada gravada. A
// partir da parte que tem a temporada do TMDB, o número do episódio passa
// para a parte seguinte enquanto excede o total da atual: T1:E14 com 12 na
// primeira é o ep. 2 da segunda. "Part 2" e "Cour 2" não contam como
// temporada: são partes de uma, e o total já as encadeia.
const MARCAS_DE_TEMPORADA = [
  /\b(?:season|temporada|saison|staffel)\s*(\d{1,2})\b/i,
  /\b(\d{1,2})(?:st|nd|rd|th)\s+season\b/i,
  /\b(\d{1,2})\s*(?:ª|a)\s+temporada\b/i,
  /\bS(\d{1,2})\b/,
];

export function temporadaDoNome(nome: string): number | null {
  for (const marca of MARCAS_DE_TEMPORADA) {
    const achado = marca.exec(nome);
    const n = achado ? Number(achado[1]) : NaN;
    if (Number.isInteger(n) && n >= 1 && n <= 50) return n;
  }
  return null;
}

// O nome da série sem a marca de temporada, e sem o que vem depois dela:
// "Solo Leveling Season 2 -Arise from the Shadow-" → "Solo Leveling",
// "Frieren: Beyond Journey’s End Season 2" → "Frieren: Beyond Journey’s
// End". É o que a busca do TMDB acha (com o "Season 2" ela volta vazia,
// medido em dez/2026) e o que junta as partes da mesma série na estante.
export function nomeBaseDaSerie(nome: string): string {
  let corte = nome.length;
  for (const marca of MARCAS_DE_TEMPORADA) {
    const achado = marca.exec(nome);
    if (achado && achado.index < corte) corte = achado.index;
  }
  const base = nome
    .slice(0, corte)
    .replace(/(?:\s+[-–—]|[\s:;,(])+$/u, "")
    .trim();
  return base.length >= 3 ? base : nome.trim();
}

const ordemDaParte = (obra: ObraParaCasar): number =>
  temporadaFixaDe(obra) ?? temporadaDoNome(obra.name) ?? 1;

// Cada par (obra, episódio do TMDB) vai para a parte da série onde o
// episódio cai, contado nela. As partes são os animes da estante com o
// mesmo TMDB — todos, não só o lote: quem vê a Season 2 já terminou a
// primeira, e o T1:E14 só se conta sabendo que ela tem 12. Sem como
// decidir (partes sem ordem, total desconhecido, episódio além de todas),
// o par fica como estava.
function desempatarPelaTemporada<O extends ObraParaCasar>(
  pares: { obra: O; ep: EpisodioCatalogo }[],
  estante: readonly O[]
): { obra: O; ep: EpisodioCatalogo }[] {
  const saida = new Map<string, { obra: O; ep: EpisodioCatalogo }>();
  for (const par of pares) {
    const movido = parteDoEpisodio(par, estante) ?? soNaPropriaTemporada(par);
    if (!movido) continue;
    // Um par por obra e episódio do TMDB: dois episódios do catálogo que
    // caem na mesma obra continuam dois (ambíguo), e o mesmo episódio
    // movido de duas obras para uma só vira um.
    const chave = `${movido.obra.id}:${par.ep.tmdbId}:${par.ep.temporada}:${par.ep.episodio}`;
    if (!saida.has(chave)) saida.set(chave, movido);
  }
  return [...saida.values()];
}

// Sem partes para encadear, a obra com temporada gravada só aceita o
// episódio dessa temporada. Anime sem temporada nem mapa (uma obra do
// AniList = uma parte) casado com a T2 ou além do TMDB conta o episódio
// nela mesma, quando cabe: "BLEACH: Thousand-Year Blood War" é a T2 do
// "Bleach" no TMDB, e o T2:E7 é o ep. 7 dela.
function soNaPropriaTemporada<O extends ObraParaCasar>(par: {
  obra: O;
  ep: EpisodioCatalogo;
}): { obra: O; ep: EpisodioCatalogo } | null {
  const { obra, ep } = par;
  const fixa = temporadaFixaDe(obra);
  if (fixa !== null) return fixa === ep.temporada ? par : null;
  const parteUnica =
    obra.tipo === "anime" &&
    obra.volumes.length === 0 &&
    ep.temporada > 1 &&
    (obra.lastChapter === null || ep.episodio <= obra.lastChapter);
  return parteUnica ? { obra, ep: { ...ep, temporada: 1 } } : par;
}

function parteDoEpisodio<O extends ObraParaCasar>(
  { obra, ep }: { obra: O; ep: EpisodioCatalogo },
  estante: readonly O[]
): { obra: O; ep: EpisodioCatalogo } | null {
  if (obra.tipo !== "anime") return null;
  // As partes: os animes com o mesmo TMDB e os com o mesmo nome de série —
  // a primeira temporada, já finalizada, costuma não ter o TMDB resolvido.
  const base = normalizar(nomeBaseDaSerie(obra.name));
  const daMesmaSerie = (o: O) =>
    o.tipo === "anime" &&
    (o.tmdbId === ep.tmdbId || (!o.tmdbId && normalizar(nomeBaseDaSerie(o.name)) === base));
  const partes = [
    ...new Map([obra, ...estante.filter(daMesmaSerie)].map((o) => [o.id, o])).values(),
  ].sort((x, y) => ordemDaParte(x) - ordemDaParte(y));
  if (partes.length < 2) return null;
  // Duas partes sem ordem entre si (nenhuma marca no nome) ou nenhuma parte
  // com a temporada do TMDB: não há como encadear.
  if (new Set(partes.map(ordemDaParte)).size < partes.length) return null;
  let i = partes.findIndex((o) => ordemDaParte(o) === ep.temporada);
  if (i < 0) return null;
  let numero = ep.episodio;
  while (i < partes.length - 1) {
    const total = partes[i]!.lastChapter;
    // Sem o total desta parte, não dá para saber se o episódio passa dela.
    if (total === null) return null;
    if (numero <= total) break;
    numero -= total;
    i += 1;
  }
  const escolhida = partes[i]!;
  if (escolhida.lastChapter !== null && numero > escolhida.lastChapter) return null;
  const fixa = temporadaFixaDe(escolhida);
  // Contado na obra: a temporada fixa dela, ou a 1 (que, sem mapa de
  // temporadas, conta corrido).
  return { obra: escolhida, ep: { ...ep, temporada: fixa ?? 1, episodio: numero } };
}

// O TMDB publica o episódio novo de anime com o título em pt-BR provisório
// ("Episódio 11") semanas antes da tradução — e é justamente o episódio que
// a pessoa está vendo no streaming, com o título já traduzido. Um título
// provisório não desmente nada: só não confirma.
function tituloAindaSemTraducao(ep: EpisodioCatalogo): boolean {
  return ehTituloGenerico(ep.nomePtNorm);
}

// Determina a temporada provável de uma obra a partir de `temporadaFixaDe`,
// `obra.volumes` e `obra.chapter + 1`.
export function temporadaAtualDaObra(
  obra: Pick<ObraParaCasar, "temporada" | "volumes" | "chapter">
): number {
  const fixa = temporadaFixaDe(obra);
  if (fixa !== null) return fixa;
  if (obra.volumes.length > 0) {
    const ordenadas = [...obra.volumes].sort((a, b) => a.v - b.v);
    const proximo = obra.chapter + 1;
    const faixaProximo = ordenadas.find((f) => proximo >= f.de && proximo <= f.ate);
    if (faixaProximo) return faixaProximo.v;
    const faixaAtual = ordenadas.find((f) => obra.chapter >= f.de && obra.chapter <= f.ate);
    if (faixaAtual) return faixaAtual.v;
    const primeiraDepois = ordenadas.find((f) => proximo < f.de);
    if (primeiraDepois) return primeiraDepois.v;
    return ordenadas[ordenadas.length - 1]!.v;
  }
  return 1;
}

// Calcula quais temporadas buscar no TMDB em ordem econômica:
// a temporada provável primeiro e, se estiver no fim da faixa e ela existir no
// mapa, a próxima (evita pedir temporada futura/inexistente em séries encerradas).
export function temporadasParaCache(
  obra: Pick<ObraParaCasar, "temporada" | "volumes" | "chapter"> & { tipo?: string }
): number[] {
  const fixa = temporadaFixaDe(obra);
  // Anime gravado como T2, T3...: o TMDB costuma juntar as temporadas de
  // anime na 1 (Frieren: 28 + 10 na T1; Re:ZERO: 85 episódios na T1). A
  // T1 vai junto, e o encadeamento das partes acha o episódio nela.
  if (fixa !== null) return obra.tipo === "anime" && fixa > 1 ? [fixa, 1] : [fixa];
  if (obra.volumes.length > 0) {
    const ordenadas = [...obra.volumes].sort((a, b) => a.v - b.v);
    const atualNum = temporadaAtualDaObra(obra);
    const atual = ordenadas.find((f) => f.v === atualNum) ?? ordenadas[ordenadas.length - 1]!;
    const resultado = [atual.v];
    if (atual.ate - obra.chapter <= 2 && ordenadas.some((f) => f.v === atual.v + 1)) {
      resultado.push(atual.v + 1);
    }
    return resultado;
  }
  return [1];
}

// Lista todas as temporadas candidatas para busca progressiva (HBO Max):
// primeiro a provável, depois a próxima (se existir), depois as demais em `obra.volumes`.
export function temporadasEmOrdemDeBusca(
  obra: Pick<ObraParaCasar, "temporada" | "volumes" | "chapter">
): number[] {
  const iniciais = temporadasParaCache(obra);
  const vistas = new Set(iniciais);
  const todas = [...iniciais];
  if (temporadaFixaDe(obra) === null && obra.volumes.length > 0) {
    for (const f of [...obra.volumes].sort((a, b) => a.v - b.v)) {
      if (f.v >= 1 && !vistas.has(f.v)) {
        vistas.add(f.v);
        todas.push(f.v);
      }
    }
  }
  return todas;
}

function episodioEsperadoNaTemporada(
  obra: Pick<ObraParaCasar, "temporada" | "volumes" | "chapter">,
  temporada: number
): number {
  const proximo = obra.chapter + 1;
  if (temporadaFixaDe(obra) !== null || obra.volumes.length === 0) return proximo;
  const faixa = obra.volumes.find((f) => f.v === temporada);
  if (!faixa) return proximo;
  return proximo - faixa.de + 1;
}

// Caso A — HBO Max e qualquer app com `serie` sem `T:E`.
export function resolverEpisodioDaObra<O extends ObraParaCasar>(
  a: OQueTocou,
  obra: O,
  episodios: readonly EpisodioCatalogo[]
): ResolucaoDeCatalogo<O> {
  const tmdbId = obra.tmdbId ?? null;
  const fixa = temporadaFixaDe(obra);
  const temporadaAtual = temporadaAtualDaObra(obra);
  const epsDaObra = tmdbId
    ? episodios.filter((ep) => ep.tmdbId === tmdbId && (fixa === null || ep.temporada === fixa))
    : [];

  const alvo = a.tituloDoEpisodio ? normalizar(a.tituloDoEpisodio) : "";

  // Nível 1 — Match exato de título (PT-BR ou EN-US)
  if (alvo && epsDaObra.length > 0) {
    let exatos = epsDaObra.filter((ep) => tituloBateExato(alvo, ep));
    if (exatos.length === 1) {
      const ep = exatos[0]!;
      return {
        situacao: "resolvido",
        obra,
        temporada: ep.temporada,
        episodio: ep.episodio,
        certeza: "catalogo-exato",
        motivo: "Título exato no catálogo",
      };
    }
    if (exatos.length > 1) {
      const naAtual = exatos.filter((ep) => ep.temporada === temporadaAtual);
      if (naAtual.length >= 1) exatos = naAtual;
      if (exatos.length === 1) {
        const ep = exatos[0]!;
        return {
          situacao: "resolvido",
          obra,
          temporada: ep.temporada,
          episodio: ep.episodio,
          certeza: "catalogo-exato",
          motivo: "Título exato na temporada atual",
        };
      }
      const porDuracao = exatos.filter((ep) =>
        duracaoCompativel(a.duracaoMs, ep.duracaoMin, TOLERANCIA_EXATA_MS)
      );
      if (porDuracao.length === 1) {
        const ep = porDuracao[0]!;
        return {
          situacao: "resolvido",
          obra,
          temporada: ep.temporada,
          episodio: ep.episodio,
          certeza: "catalogo-exato",
          motivo: "Título exato desempatado pela duração",
        };
      }
    }
  }

  const epsDaTemporadaAtual = epsDaObra.filter((ep) => ep.temporada === temporadaAtual);

  // Nível 2 — Match aproximado (tradução divergente) + duração (±2 min) na temporada atual
  if (alvo && epsDaTemporadaAtual.length > 0 && a.duracaoMs !== null && a.duracaoMs !== undefined) {
    const aproximados = epsDaTemporadaAtual.filter(
      (ep) =>
        tituloBateAproximado(alvo, ep) &&
        duracaoCompativel(a.duracaoMs, ep.duracaoMin, TOLERANCIA_APROXIMADA_MS)
    );
    if (aproximados.length === 1) {
      const ep = aproximados[0]!;
      return {
        situacao: "resolvido",
        obra,
        temporada: ep.temporada,
        episodio: ep.episodio,
        certeza: "catalogo-provavel",
        motivo: "Sugestão pelo título e duração",
      };
    }
  }

  // Nível 3a — Episódio genérico ("Episódio 1") sem temporada em série multi-temporada
  if (a.episodio !== null && a.temporada === null && fixa === null && obra.volumes.length > 1) {
    const faixaAtual = obra.volumes.find((f) => f.v === temporadaAtual);
    const totalNaFaixa = faixaAtual ? faixaAtual.ate - faixaAtual.de + 1 : null;
    const epCatalogo = epsDaTemporadaAtual.find((ep) => ep.episodio === a.episodio);
    const cabeNaFaixa =
      epCatalogo !== undefined ||
      (totalNaFaixa !== null && a.episodio >= 1 && a.episodio <= totalNaFaixa);
    const duracaoOk =
      !epCatalogo ||
      epCatalogo.duracaoMin === null ||
      a.duracaoMs === null ||
      a.duracaoMs === undefined ||
      duracaoCompativel(a.duracaoMs, epCatalogo.duracaoMin, TOLERANCIA_EXATA_MS);
    if (cabeNaFaixa && duracaoOk) {
      return {
        situacao: "resolvido",
        obra,
        temporada: temporadaAtual,
        episodio: a.episodio,
        certeza: "catalogo-provavel",
        motivo: "Temporada provável pelo progresso",
      };
    }
  }

  // Nível 3b — Nenhum título bateu e sem número: próximo episódio esperado com duração única (±2 min)
  if (
    a.episodio === null &&
    epsDaTemporadaAtual.length > 0 &&
    a.duracaoMs !== null &&
    a.duracaoMs !== undefined
  ) {
    const esperado = episodioEsperadoNaTemporada(obra, temporadaAtual);
    const comDuracaoCompativel = epsDaTemporadaAtual.filter((ep) =>
      duracaoCompativel(a.duracaoMs, ep.duracaoMin, TOLERANCIA_APROXIMADA_MS)
    );
    if (comDuracaoCompativel.length === 1 && comDuracaoCompativel[0]!.episodio === esperado) {
      const ep = comDuracaoCompativel[0]!;
      return {
        situacao: "resolvido",
        obra,
        temporada: ep.temporada,
        episodio: ep.episodio,
        certeza: "catalogo-provavel",
        motivo: "Próximo episódio provável",
      };
    }
    // Anime tem todo episódio com a mesma duração, então ela sozinha não
    // separa nada. Mas quando o esperado ainda está com o título provisório
    // no catálogo, a divergência de título é a esperada: sugere o próximo.
    const proximo = epsDaTemporadaAtual.find((ep) => ep.episodio === esperado);
    if (
      proximo &&
      tituloAindaSemTraducao(proximo) &&
      (obra.lastChapter === null || obra.chapter < obra.lastChapter) &&
      duracaoCompativel(a.duracaoMs, proximo.duracaoMin, TOLERANCIA_APROXIMADA_MS)
    ) {
      return {
        situacao: "resolvido",
        obra,
        temporada: proximo.temporada,
        episodio: proximo.episodio,
        certeza: "catalogo-provavel",
        motivo: MOTIVO_SEM_TRADUCAO,
      };
    }
  }

  return { situacao: "nao-encontrado" };
}

function podeTerTemporada(obra: ObraParaCasar, temporada: number): boolean {
  const fixa = temporadaFixaDe(obra);
  if (fixa !== null && fixa !== temporada) return false;
  if (obra.volumes.length > 0) {
    const maior = Math.max(...obra.volumes.map((f) => f.v));
    if (maior < temporada) return false;
  }
  return true;
}

function resolverLotePorEpisodioExato<O extends ObraParaCasar>(
  a: OQueTocou,
  candidatas: readonly O[],
  episodios: readonly EpisodioCatalogo[],
  alvo: string
): ResolucaoDeCatalogo<O> | null {
  if (candidatas.length === 0 || a.temporada === null || a.episodio === null) return null;

  const porTmdb = new Map<string, O[]>();
  for (const o of candidatas) {
    if (!o.tmdbId || !podeTerTemporada(o, a.temporada)) continue;
    const lista = porTmdb.get(o.tmdbId) ?? [];
    lista.push(o);
    porTmdb.set(o.tmdbId, lista);
  }
  if (porTmdb.size === 0) return null;

  const pares: { obra: O; ep: EpisodioCatalogo }[] = [];
  for (const ep of episodios) {
    if (ep.temporada !== a.temporada || ep.episodio !== a.episodio) continue;
    if (!tituloBateExato(alvo, ep)) continue;
    const obrasDoTmdb = porTmdb.get(ep.tmdbId);
    if (!obrasDoTmdb) continue;
    for (const obra of obrasDoTmdb) {
      pares.push({ obra, ep });
    }
  }

  if (pares.length === 0) return null;
  if (pares.length === 1) {
    const { obra, ep } = pares[0]!;
    return {
      situacao: "resolvido",
      obra,
      temporada: ep.temporada,
      episodio: ep.episodio,
      certeza: "catalogo-exato",
      motivo: "Episódio único no catálogo",
    };
  }

  if (a.duracaoMs !== null && a.duracaoMs !== undefined) {
    const porDuracao = pares.filter(({ ep }) =>
      duracaoCompativel(a.duracaoMs, ep.duracaoMin, TOLERANCIA_EXATA_MS)
    );
    if (porDuracao.length === 1) {
      const { obra, ep } = porDuracao[0]!;
      return {
        situacao: "resolvido",
        obra,
        temporada: ep.temporada,
        episodio: ep.episodio,
        certeza: "catalogo-exato",
        motivo: "Episódio desempatado pela duração",
      };
    }
    if (porDuracao.length > 1) {
      const unicas = [...new Map(porDuracao.map((p) => [p.obra.id, p.obra])).values()];
      return unicas.length === 1
        ? {
            situacao: "resolvido",
            obra: unicas[0]!,
            temporada: a.temporada,
            episodio: a.episodio,
            certeza: "catalogo-exato",
            motivo: "Episódio desempatado pela duração",
          }
        : { situacao: "varias", obras: unicas };
    }
  }

  const unicas = [...new Map(pares.map((p) => [p.obra.id, p.obra])).values()];
  return unicas.length === 1
    ? {
        situacao: "resolvido",
        obra: unicas[0]!,
        temporada: a.temporada,
        episodio: a.episodio,
        certeza: "catalogo-exato",
        motivo: "Episódio único no catálogo",
      }
    : { situacao: "varias", obras: unicas };
}

// Continuidade (apenas "lendo"): o `T:E` que toca é EXATAMENTE o próximo
// episódio de uma única série que a pessoa está vendo, o catálogo confirma que
// a temporada tem esse episódio e a duração não desmente (±3 min). É o caso
// comum da Netflix: a tradução do título no app e no TMDB diverge, mas a
// pessoa está seguindo a série em ordem. Nunca marca sozinho
// (`catalogo-provavel`): o banner pergunta "É esta?".
export function resolverPorContinuidade<O extends ObraParaCasar>(
  a: OQueTocou,
  lendo: readonly O[],
  episodios: readonly EpisodioCatalogo[]
): ResolucaoDeCatalogo<O> | null {
  if (a.temporada === null || a.episodio === null) return null;
  const temDuracao = a.duracaoMs !== null && a.duracaoMs !== undefined && a.duracaoMs > 0;
  const achadas = new Map<string, { obra: O; ep: EpisodioCatalogo }>();
  for (const obra of lendo) {
    if (!obra.tmdbId || !podeTerTemporada(obra, a.temporada)) continue;
    if (obra.lastChapter !== null && obra.chapter >= obra.lastChapter) continue;
    if (episodioNaObra(obra, a.temporada, a.episodio) !== obra.chapter + 1) continue;
    const ep = episodios.find(
      (e) => e.tmdbId === obra.tmdbId && e.temporada === a.temporada && e.episodio === a.episodio
    );
    if (!ep) continue;
    if (
      temDuracao &&
      ep.duracaoMin !== null &&
      !duracaoCompativel(a.duracaoMs, ep.duracaoMin, TOLERANCIA_EXATA_MS)
    ) {
      continue;
    }
    achadas.set(obra.id, { obra, ep });
  }
  if (achadas.size !== 1) return null;
  const { obra, ep } = [...achadas.values()][0]!;
  return {
    situacao: "resolvido",
    obra,
    temporada: ep.temporada,
    episodio: ep.episodio,
    certeza: "catalogo-provavel",
    motivo: "Próximo episódio de uma série que você está vendo",
  };
}

// Caso B — Netflix e qualquer app com `T:E` sem `serie`.
export function resolverObraPorEpisodio<O extends ObraParaCasar>(
  a: OQueTocou,
  obras: readonly O[],
  episodios: readonly EpisodioCatalogo[]
): ResolucaoDeCatalogo<O> {
  if (a.temporada === null || a.episodio === null) {
    return { situacao: "nao-encontrado" };
  }

  const tiposEpisodio = (o: O) => o.tipo === "serie" || o.tipo === "anime" || o.tipo === "dorama";
  const lendo = obras.filter((o) => o.status === "lendo" && tiposEpisodio(o));

  const alvo = a.tituloDoEpisodio ? normalizar(a.tituloDoEpisodio) : "";
  if (!alvo) {
    return resolverPorContinuidade(a, lendo, episodios) ?? { situacao: "nao-encontrado" };
  }

  const emLendo = resolverLotePorEpisodioExato(a, lendo, episodios, alvo);
  if (emLendo) return emLendo;

  const filaOuPausa = obras.filter(
    (o) => (o.status === "comecar" || o.status === "em_pausa") && tiposEpisodio(o)
  );
  const emFila = resolverLotePorEpisodioExato(a, filaOuPausa, episodios, alvo);
  if (emFila) return emFila;

  // Fallback aproximado (apenas em "lendo"): (T, E) + Jaccard >= 0.6 + duração (±2 min)
  if (a.duracaoMs !== null && a.duracaoMs !== undefined && lendo.length > 0) {
    const porTmdb = new Map<string, O[]>();
    for (const o of lendo) {
      if (!o.tmdbId || !podeTerTemporada(o, a.temporada)) continue;
      const lista = porTmdb.get(o.tmdbId) ?? [];
      lista.push(o);
      porTmdb.set(o.tmdbId, lista);
    }

    const aproximados: { obra: O; ep: EpisodioCatalogo }[] = [];
    for (const ep of episodios) {
      if (ep.temporada !== a.temporada || ep.episodio !== a.episodio) continue;
      if (!tituloBateAproximado(alvo, ep)) continue;
      if (!duracaoCompativel(a.duracaoMs, ep.duracaoMin, TOLERANCIA_APROXIMADA_MS)) continue;
      const obrasDoTmdb = porTmdb.get(ep.tmdbId);
      if (!obrasDoTmdb) continue;
      for (const obra of obrasDoTmdb) {
        aproximados.push({ obra, ep });
      }
    }

    const unicas = [...new Map(aproximados.map((p) => [p.obra.id, p])).values()];
    if (unicas.length === 1) {
      const { obra, ep } = unicas[0]!;
      return {
        situacao: "resolvido",
        obra,
        temporada: ep.temporada,
        episodio: ep.episodio,
        certeza: "catalogo-provavel",
        motivo: "Sugestão pelo título e duração",
      };
    }
  }

  return resolverPorContinuidade(a, lendo, episodios) ?? { situacao: "nao-encontrado" };
}

function agruparPorTmdb<O extends ObraParaCasar>(obras: readonly O[]): Map<string, O[]> {
  const porTmdb = new Map<string, O[]>();
  for (const o of obras) {
    if (!o.tmdbId) continue;
    const lista = porTmdb.get(o.tmdbId) ?? [];
    lista.push(o);
    porTmdb.set(o.tmdbId, lista);
  }
  return porTmdb;
}

// Título exato + duração (±4 min, quando as duas são conhecidas) num lote de
// animes. `null` quando o lote não tem nenhum par: quem chama tenta o próximo.
function resolverCrunchyrollExato<O extends ObraParaCasar>(
  a: OQueTocou,
  animes: readonly O[],
  episodios: readonly EpisodioCatalogo[],
  alvo: string,
  estante: readonly O[]
): ResolucaoDeCatalogo<O> | null {
  const porTmdb = agruparPorTmdb(animes);
  if (porTmdb.size === 0) return null;

  const pares: { obra: O; ep: EpisodioCatalogo }[] = [];
  for (const ep of episodios) {
    if (!tituloBateExato(alvo, ep)) continue;
    if (
      ep.duracaoMin !== null &&
      a.duracaoMs !== null &&
      a.duracaoMs !== undefined &&
      !duracaoCompativel(a.duracaoMs, ep.duracaoMin, TOLERANCIA_CRUNCHYROLL_MS)
    ) {
      continue;
    }
    const obrasDoTmdb = porTmdb.get(ep.tmdbId);
    if (!obrasDoTmdb) continue;
    for (const obra of obrasDoTmdb) pares.push({ obra, ep });
  }

  pares.splice(0, pares.length, ...desempatarPelaTemporada(pares, estante));
  if (pares.length === 0) return null;
  if (pares.length === 1) {
    const { obra, ep } = pares[0]!;
    return {
      situacao: "resolvido",
      obra,
      temporada: ep.temporada,
      episodio: ep.episodio,
      certeza: "catalogo-exato",
      motivo: "Episódio encontrado no catálogo de animes",
    };
  }

  if (a.duracaoMs !== null && a.duracaoMs !== undefined) {
    const porDuracao = pares.filter(({ ep }) =>
      duracaoCompativel(a.duracaoMs, ep.duracaoMin, TOLERANCIA_EXATA_MS)
    );
    if (porDuracao.length === 1) {
      const { obra, ep } = porDuracao[0]!;
      return {
        situacao: "resolvido",
        obra,
        temporada: ep.temporada,
        episodio: ep.episodio,
        certeza: "catalogo-exato",
        motivo: "Episódio desempatado pela duração",
      };
    }
  }

  const unicas = [...new Map(pares.map((p) => [p.obra.id, p.obra])).values()];
  return unicas.length === 1
    ? {
        situacao: "resolvido",
        obra: unicas[0]!,
        temporada: pares[0]!.ep.temporada,
        episodio: pares[0]!.ep.episodio,
        certeza: "catalogo-exato",
        motivo: "Episódio encontrado no catálogo de animes",
      }
    : { situacao: "varias", obras: unicas };
}

// Tradução PT-BR do Crunchyroll levemente diferente da do TMDB: Jaccard
// (>= 0.6) + duração ±2 min, e só com UM par (obra, episódio) em todo o
// lote. Nunca é exato: pede o toque de confirmação.
function resolverCrunchyrollAproximado<O extends ObraParaCasar>(
  a: OQueTocou,
  animes: readonly O[],
  episodios: readonly EpisodioCatalogo[],
  alvo: string,
  estante: readonly O[]
): ResolucaoDeCatalogo<O> | null {
  if (a.duracaoMs === null || a.duracaoMs === undefined) return null;
  const porTmdb = agruparPorTmdb(animes);
  if (porTmdb.size === 0) return null;

  const pares: { obra: O; ep: EpisodioCatalogo }[] = [];
  for (const ep of episodios) {
    if (!tituloBateAproximado(alvo, ep)) continue;
    if (!duracaoCompativel(a.duracaoMs, ep.duracaoMin, TOLERANCIA_APROXIMADA_MS)) continue;
    const obrasDoTmdb = porTmdb.get(ep.tmdbId);
    if (!obrasDoTmdb) continue;
    for (const obra of obrasDoTmdb) pares.push({ obra, ep });
  }
  pares.splice(0, pares.length, ...desempatarPelaTemporada(pares, estante));
  if (pares.length !== 1) return null;
  const { obra, ep } = pares[0]!;
  return {
    situacao: "resolvido",
    obra,
    temporada: ep.temporada,
    episodio: ep.episodio,
    certeza: "catalogo-provavel",
    motivo: "Sugestão pelo título e duração",
  };
}

// Sem série, sem número e sem título que bata: o próximo episódio de UM
// anime em "lendo" cujo título no catálogo ainda é o provisório ("Episódio
// 11"), com a duração batendo (±2 min). É o caso do anime em lançamento na
// Crunchyroll: o episódio da semana já tem título traduzido lá e ainda não
// no TMDB. Nunca marca sozinho (`catalogo-provavel`): o banner pergunta.
function resolverCrunchyrollProximo<O extends ObraParaCasar>(
  a: OQueTocou,
  animes: readonly O[],
  episodios: readonly EpisodioCatalogo[],
  emPausa: readonly O[]
): ResolucaoDeCatalogo<O> | null {
  if (a.duracaoMs === null || a.duracaoMs === undefined || a.duracaoMs <= 0) return null;
  // O título veio e não bateu em nada: só é o próximo do anime em "Lendo" se
  // nenhum outro anime acompanhado pudesse ser. Um em "Lendo" ou "Em pausa"
  // sem episódios no catálogo pode ser o dono do título — e então não se
  // chuta. Medido em dez/2026: Frieren T2 em pausa, sem catálogo, tocando o
  // ep. 3, e o app sugeria o ep. 11 do Overgeared.
  const semCatalogo = (o: O) => !o.tmdbId || !episodios.some((e) => e.tmdbId === o.tmdbId);
  if ([...animes, ...emPausa].some(semCatalogo)) return null;
  const achadas = new Map<string, { obra: O; ep: EpisodioCatalogo }>();
  for (const obra of animes) {
    if (!obra.tmdbId) continue;
    if (obra.lastChapter !== null && obra.chapter >= obra.lastChapter) continue;
    const temporada = temporadaAtualDaObra(obra);
    const esperado = episodioEsperadoNaTemporada(obra, temporada);
    const ep = episodios.find(
      (e) => e.tmdbId === obra.tmdbId && e.temporada === temporada && e.episodio === esperado
    );
    if (!ep || !tituloAindaSemTraducao(ep)) continue;
    if (!duracaoCompativel(a.duracaoMs, ep.duracaoMin, TOLERANCIA_APROXIMADA_MS)) continue;
    achadas.set(obra.id, { obra, ep });
  }
  if (achadas.size !== 1) return null;
  const { obra, ep } = [...achadas.values()][0]!;
  return {
    situacao: "resolvido",
    obra,
    temporada: ep.temporada,
    episodio: ep.episodio,
    certeza: "catalogo-provavel",
    motivo: MOTIVO_SEM_TRADUCAO,
  };
}

// Sem série e sem temporada, mas com o NÚMERO do episódio: a Crunchyroll
// publica "Episódio 11" no TITLE enquanto não tem a tradução (medido em
// dez/2026, Overgeared: TITLE e DISPLAY_TITLE "Episódio 11", MEDIA_ID,
// DURATION — e mais nada). Vale quando esse número é exatamente o próximo
// episódio de UM anime em "Lendo" que ainda não terminou; se o catálogo
// tem o episódio, a duração não pode desmentir (±3 min). Dois ou mais
// animes no mesmo ponto: a pessoa escolhe. Nunca marca sozinho.
function resolverPeloProximoNumero<O extends ObraParaCasar>(
  a: OQueTocou,
  animes: readonly O[],
  episodios: readonly EpisodioCatalogo[]
): ResolucaoDeCatalogo<O> | null {
  if (a.serie || a.temporada !== null || a.episodio === null) return null;
  const numero = a.episodio;
  const temDuracao = a.duracaoMs !== null && a.duracaoMs !== undefined && a.duracaoMs > 0;
  const achadas: { obra: O; temporada: number | null }[] = [];
  for (const obra of animes) {
    if (obra.lastChapter !== null && obra.chapter >= obra.lastChapter) continue;
    const proximo = obra.chapter + 1;
    const atual = temporadaAtualDaObra(obra);
    // O número contado do começo (obra de uma temporada só, ou temporada
    // fixa) ou contado dentro da temporada atual (obra com mapa).
    let temporada: number | null;
    if (episodioNaObra(obra, null, numero) === proximo) temporada = null;
    else if (obra.volumes.length > 1 && episodioNaObra(obra, atual, numero) === proximo) {
      temporada = atual;
    } else continue;
    if (obra.lastChapter !== null && proximo > obra.lastChapter) continue;
    if (obra.tmdbId && temDuracao) {
      const ep = episodios.find(
        (e) =>
          e.tmdbId === obra.tmdbId &&
          e.temporada === (temporada ?? temporadaFixaDe(obra) ?? 1) &&
          e.episodio === numero
      );
      if (ep && !duracaoCompativel(a.duracaoMs, ep.duracaoMin, TOLERANCIA_EXATA_MS)) continue;
    }
    achadas.push({ obra, temporada });
  }
  if (achadas.length === 0) return null;
  if (achadas.length > 1) return { situacao: "varias", obras: achadas.map((x) => x.obra) };
  const { obra, temporada } = achadas[0]!;
  return {
    situacao: "resolvido",
    obra,
    temporada,
    episodio: numero,
    certeza: "catalogo-provavel",
    motivo: "Próximo episódio de um anime que você está vendo",
  };
}

// Caso C — Crunchyroll e apps só com `tituloDoEpisodio` + `idNoStreaming`.
// Prioridades: 1) vínculo salvo por `idNoStreaming`; 2) título exato em
// animes "lendo"; 3) título exato em animes na fila ou em pausa; 4) título
// aproximado + duração em animes "lendo" (catalogo-provavel); 5) o número
// publicado ("Episódio 11") sendo o próximo de um anime "lendo"; 6) o
// próximo episódio de um anime "lendo" com título ainda provisório no
// catálogo.
export function resolverCrunchyroll<O extends ObraParaCasar>(
  a: OQueTocou,
  obras: readonly O[],
  episodios: readonly EpisodioCatalogo[],
  vinculos: readonly VinculoDeStreaming[] = []
): ResolucaoDeCatalogo<O> {
  // 1. Vínculo salvo por idNoStreaming
  if (a.idNoStreaming && vinculos.length > 0) {
    const chaveId = `id:${a.idNoStreaming}`;
    const vinculo = vinculos.find(
      (v) =>
        v.streaming === a.streaming &&
        (v.chaveRemota === chaveId || v.chaveRemota === a.idNoStreaming)
    );
    if (vinculo) {
      const obra = obras.find((o) => o.id === vinculo.obraId);
      if (obra) {
        return {
          situacao: "resolvido",
          obra,
          temporada: vinculo.temporada ?? a.temporada,
          episodio: vinculo.episodio ?? a.episodio,
          certeza: "vinculo-salvo",
          motivo: "Vínculo salvo",
        };
      }
    }
  }

  const animesLendo = obras.filter((o) => o.status === "lendo" && o.tipo === "anime");
  const animesNaFila = obras.filter(
    (o) => (o.status === "comecar" || o.status === "em_pausa") && o.tipo === "anime"
  );
  const alvo = a.tituloDoEpisodio ? normalizar(a.tituloDoEpisodio) : "";

  const peloTitulo = alvo
    ? (resolverCrunchyrollExato(a, animesLendo, episodios, alvo, obras) ??
      resolverCrunchyrollExato(a, animesNaFila, episodios, alvo, obras) ??
      resolverCrunchyrollAproximado(a, animesLendo, episodios, alvo, obras))
    : null;
  return (
    peloTitulo ??
    resolverPeloProximoNumero(a, animesLendo, episodios) ??
    (alvo
      ? resolverCrunchyrollProximo(
          a,
          animesLendo,
          episodios,
          animesNaFila.filter((o) => o.status === "em_pausa")
        )
      : null) ?? {
      situacao: "nao-encontrado",
    }
  );
}

function paraCasamento<O extends ObraParaCasar>(
  a: OQueTocou,
  resolucao: ResolucaoDeCatalogo<O>,
  fallback: Casamento<O>
): Casamento<O> {
  if (resolucao.situacao === "varias") {
    return { situacao: "varias", obras: resolucao.obras };
  }
  if (resolucao.situacao === "nao-encontrado") {
    return fallback;
  }
  const enriquecido: OQueTocou = {
    ...a,
    temporada: resolucao.temporada ?? a.temporada,
    episodio: resolucao.episodio ?? a.episodio,
  };
  return {
    situacao: "casou",
    obra: resolucao.obra,
    certeza: resolucao.certeza,
    avanco: avancoDe(enriquecido, resolucao.obra),
    motivoCatalogo: resolucao.motivo,
  };
}

export function casarPorCatalogo<O extends ObraParaCasar>(
  a: OQueTocou,
  obras: readonly O[],
  episodiosLocais: readonly EpisodioCatalogo[],
  contexto?: ContextoDeCasamento
): Casamento<O> {
  const base = casarComEstante(a, obras, contexto);

  // Estágio 1 já resolveu com número (ou filme, ou já está, ou travada) → pronto,
  // exceto quando a série é multi-temporada e o streaming omitiu a temporada.
  if (base.situacao === "casou") {
    const semTemporadaEmMulti =
      a.temporada === null &&
      a.episodio !== null &&
      temporadaFixaDe(base.obra) === null &&
      base.obra.volumes.length > 1;
    const precisaDeNumero =
      base.avanco.tipo === "sem-numero" &&
      base.avanco.razao !== "temporada-fixa" &&
      base.avanco.razao !== "sem-mapa";
    if (precisaDeNumero || semTemporadaEmMulti) {
      const res = resolverEpisodioDaObra(a, base.obra, episodiosLocais);
      return paraCasamento(a, res, base);
    }
    return base;
  }

  // Com uma série que não bate em nada da estante, mas com temporada e
  // episódio: a série pode ter vindo errada. Medido na Netflix (dez/2026):
  // a notificação do player ainda trazia o título do episódio ANTERIOR
  // ("Casanova escarlate") no E15 do Mentalista, e ele virou a "série".
  // O caminho do T:E decide pelo catálogo das obras da estante; se não
  // achar, fica o "não está na estante" de antes.
  if (base.situacao === "fora-da-estante" && a.temporada !== null && a.episodio !== null) {
    const res = resolverObraPorEpisodio(a, obras, episodiosLocais);
    return res.situacao === "resolvido" ? paraCasamento(a, res, base) : base;
  }

  if (base.situacao !== "sem-nome") {
    return base;
  }

  // Sem série, mas com temporada e episódio (Netflix e futuros streamings equivalentes)
  if (!a.serie && a.temporada !== null && a.episodio !== null) {
    const res = resolverObraPorEpisodio(a, obras, episodiosLocais);
    return paraCasamento(a, res, base);
  }

  // Sem série nem T:E (Crunchyroll e apps só com título do episódio / idNoStreaming)
  if (!a.serie && (a.tituloDoEpisodio || a.idNoStreaming || a.episodio !== null)) {
    const res = resolverCrunchyroll(a, obras, episodiosLocais, contexto?.vinculos ?? []);
    return paraCasamento(a, res, base);
  }

  return base;
}

// ---------- busca reversa global (Camadas 2 e 3) ----------
// Quando a estante local não resolve um episódio sem o nome da série
// (Netflix, Crunchyroll), o app pergunta ao índice global `midias_episodios`
// (via `buscar-tmdb`, modo `reversa`) e, em último caso, ao Trakt
// (`buscar-trakt`, modo `episodio`, confirmado no TMDB). A rede mora em
// `recursos/assistindo/catalogo.ts`; a DECISÃO — aceitar, recusar, dizer
// "fora da estante" — mora aqui, pura.

export type TipoDeSerieGlobal = "serie" | "anime" | "dorama";

export type CandidatoGlobal = {
  tmdbId: string;
  serieNomePt: string;
  serieNomeEn: string | null;
  serieTipo: TipoDeSerieGlobal;
  temporada: number;
  episodio: number;
  nomePt: string;
  nomeEn: string | null;
  duracaoMin: number | null;
  // Só nos candidatos da busca APROXIMADA do índice (trigramas, 0 a 1).
  // Ausente: o título bateu exato.
  semelhanca?: number;
};

// Piso da semelhança para um título parecido valer — e ele só vale com
// temporada, episódio e duração publicados, batendo numa série só.
export const SEMELHANCA_MINIMA = 0.4;

// O que o Trakt devolve em `/search/episode`, já enxuto pela Edge Function.
export type CandidatoExterno = {
  tmdbId: string;
  showTitle: string | null;
  showYear: number | null;
  season: number;
  number: number;
  episodeTitle: string | null;
  runtime: number | null;
};

const TIPOS_DE_EPISODIO: readonly NomeDeTipo[] = ["serie", "anime", "dorama"];

// Títulos que dezenas de séries repetem ("Piloto", "Episódio 1", "Parte 2"):
// sozinhos, não identificam série nenhuma.
const TITULOS_GENERICOS = new Set([
  "piloto",
  "pilot",
  "o piloto",
  "the pilot",
  "episodio piloto",
  "final",
  "finale",
  "o final",
  "the finale",
  "especial",
  "special",
  "trailer",
  "recap",
  "resumo",
]);
const GENERICO_NUMERADO =
  /^(?:episodio|episode|ep|capitulo|chapter|parte|part|cap|temporada|season)?\s*\d+$/;

export function ehTituloGenerico(tituloNorm: string): boolean {
  const t = tituloNorm.trim();
  return TITULOS_GENERICOS.has(t) || GENERICO_NUMERADO.test(t);
}

// Filtro puro dos candidatos do Trakt antes de gastar uma consulta ao TMDB
// para confirmar: temporada/episódio iguais quando o streaming os publicou e
// duração compatível (±3 min) quando as duas são conhecidas.
export function filtrarCandidatosExternos(
  a: OQueTocou,
  candidatos: readonly CandidatoExterno[]
): CandidatoExterno[] {
  return candidatos.filter((c) => {
    if (a.temporada !== null && c.season !== a.temporada) return false;
    if (a.episodio !== null && c.number !== a.episodio) return false;
    if (a.duracaoMs !== null && a.duracaoMs !== undefined && c.runtime !== null) {
      return duracaoCompativel(a.duracaoMs, c.runtime, TOLERANCIA_EXATA_MS);
    }
    return true;
  });
}

function bateNomeDaSerie(obra: ObraParaCasar, nomes: readonly string[]): boolean {
  const alvos = new Set(nomes.map(normalizarTituloStreaming).filter(Boolean));
  if (alvos.size === 0) return false;
  if (alvos.has(normalizarTituloStreaming(obra.name))) return true;
  return Boolean(obra.aliases?.some((al) => alvos.has(normalizarTituloStreaming(al))));
}

const SEM_NOME_GLOBAL = "o episódio não identifica uma única série";

export function avaliarCandidatosGlobais<O extends ObraParaCasar>(
  a: OQueTocou,
  candidatos: readonly CandidatoGlobal[],
  obras: readonly O[]
): Casamento<O> {
  const semNome: Casamento<O> = { situacao: "sem-nome", motivo: SEM_NOME_GLOBAL };
  const alvo = normalizar(a.tituloDoEpisodio);
  if (!alvo || candidatos.length === 0) return semNome;

  const temDuracao = a.duracaoMs !== null && a.duracaoMs !== undefined;
  let validos = candidatos.filter(
    (c) =>
      c.semelhanca === undefined &&
      (normalizar(c.nomePt) === alvo || normalizar(c.nomeEn) === alvo) &&
      (a.temporada === null || c.temporada === a.temporada) &&
      (a.episodio === null || c.episodio === a.episodio)
  );
  let aproximado = false;

  // Nenhum título exato: o PARECIDO (busca aproximada do índice) vale só
  // com a posição publicada (T:E), a duração conhecida e batendo (±2 min)
  // dos dois lados, e título que não seja genérico. A série única é
  // conferida adiante, como para o exato.
  if (validos.length === 0) {
    if (a.temporada === null || a.episodio === null || !temDuracao || ehTituloGenerico(alvo)) {
      return semNome;
    }
    validos = candidatos.filter(
      (c) =>
        c.semelhanca !== undefined &&
        c.semelhanca >= SEMELHANCA_MINIMA &&
        c.temporada === a.temporada &&
        c.episodio === a.episodio &&
        c.duracaoMin !== null &&
        duracaoCompativel(a.duracaoMs, c.duracaoMin, TOLERANCIA_APROXIMADA_MS)
    );
    if (validos.length === 0) return semNome;
    aproximado = true;
  }

  if (temDuracao) {
    validos = validos.filter(
      (c) =>
        c.duracaoMin === null || duracaoCompativel(a.duracaoMs, c.duracaoMin, TOLERANCIA_EXATA_MS)
    );
  }

  // Proteção contra falso positivo: título genérico só vale com T:E publicado,
  // duração conhecida e batendo (±2 min) em UM candidato só.
  if (ehTituloGenerico(alvo)) {
    if (a.temporada === null || a.episodio === null || !temDuracao) return semNome;
    validos = validos.filter((c) =>
      duracaoCompativel(a.duracaoMs, c.duracaoMin, TOLERANCIA_APROXIMADA_MS)
    );
    if (validos.length !== 1) return semNome;
  }

  const series = new Set(validos.map((c) => c.tmdbId));
  if (series.size !== 1) return semNome;

  const escolhido = validos[0]!;
  const mesmoEpisodio = validos.every(
    (c) => c.temporada === escolhido.temporada && c.episodio === escolhido.episodio
  );
  const enriquecido: OQueTocou = {
    ...a,
    temporada: mesmoEpisodio ? escolhido.temporada : a.temporada,
    episodio: mesmoEpisodio ? escolhido.episodio : a.episodio,
  };

  const nomes = [escolhido.serieNomePt, escolhido.serieNomeEn ?? ""];
  const naEstante = obras.filter(
    (o) =>
      TIPOS_DE_EPISODIO.includes(o.tipo) &&
      (o.tmdbId ? o.tmdbId === escolhido.tmdbId : bateNomeDaSerie(o, nomes))
  );

  if (naEstante.length === 0) {
    return {
      situacao: "fora-da-estante",
      nome: escolhido.serieNomePt,
      tipos: [escolhido.serieTipo],
    };
  }
  if (naEstante.length > 1) return { situacao: "varias", obras: naEstante };

  const obra = naEstante[0]!;
  return {
    situacao: "casou",
    obra,
    certeza: "catalogo-provavel",
    avanco: avancoDe(enriquecido, obra),
    motivoCatalogo: aproximado
      ? "Episódio de título parecido no catálogo global"
      : "Episódio achado no catálogo global",
  };
}
