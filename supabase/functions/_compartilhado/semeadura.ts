// ============================================================
//  Semeadura do índice global de episódios — a parte testável
//
//  POR QUE
//  A busca reversa (título do episódio -> série) só acha o que está em
//  `midias_episodios`, e até aqui uma temporada só entrava lá quando
//  ALGUÉM a baixava pelo app. A primeira pessoa a ver uma série na
//  Netflix ou no Crunchyroll nunca era achada: o índice não a conhecia.
//
//  A semeadura enche o índice ANTES, com o que está nos quatro
//  streamings no Brasil: o `/discover/tv` do TMDB filtrado pelo
//  provedor (`with_watch_providers`, `watch_region=BR`), pelo mais
//  popular. Cada chamada faz UMA fatia (um provedor, uma página de 20
//  séries); o agendamento gira as fatias, e em ~2 dias o catálogo
//  popular dos quatro está no índice. Depois disso, cada volta só
//  rebaixa a temporada que está saindo e a que ainda não estava lá.
//
//  Sem `Deno` e sem rede própria: ambiente, rede e relógio chegam por
//  parâmetro, para a suíte do projeto (semeadura.test.ts) rodar isto.
// ============================================================

import {
  chaveDoAmbiente,
  episodiosDasRespostas,
  gravarNoIndice,
  linhasDoIndice,
  serieDoDetalhe,
  type Ambiente,
  type Rede,
} from "./episodios.ts";

const API = "https://api.themoviedb.org/3";
const ESPERA_MS = 8000;

// Os ids de provedor do TMDB (o JustWatch por trás dele) no Brasil. O
// HBO Max mudou de id quando virou "Max" e voltou a se chamar HBO Max;
// os dois entram, com "|" (OU).
export const PROVEDORES = {
  netflix: "8",
  max: "1899|384",
  disney: "337",
  crunchyroll: "283",
} as const;

export type Provedor = keyof typeof PROVEDORES;
const NOMES = Object.keys(PROVEDORES) as Provedor[];

// 10 páginas de 20: as 200 séries mais populares de cada streaming. É o
// que cobre quase tudo o que alguém está vendo, sem varrer o catálogo
// inteiro (o TMDB serve até 500 páginas, e a cauda é de série esquecida).
export const PAGINAS_POR_PROVEDOR = 10;

// Teto por chamada, para caber no tempo de uma Edge Function com folga:
// cada temporada são 2 chamadas ao TMDB (pt-BR e en-US). O que sobrar
// fica para a próxima volta — não está fresco, então é pego de novo.
export const MAX_TEMPORADAS_POR_RODADA = 60;
const PARALELAS = 4;

// Temporada antiga muda pouco (um título corrigido, uma duração): 45
// dias. A última temporada de série em produção muda toda semana.
export const FRESCA_DIAS = 45;
export const FRESCA_DIAS_EM_PRODUCAO = 3;

export type Fatia = { provedor: Provedor; pagina: number };

// Sem pedido explícito, a fatia sai da hora: um agendamento de hora em
// hora percorre as 40 fatias em 40 horas, sem guardar estado nenhum.
export function fatiaDaHora(instanteMs: number): Fatia {
  const total = NOMES.length * PAGINAS_POR_PROVEDOR;
  const i = Math.floor(instanteMs / 3_600_000) % total;
  return {
    provedor: NOMES[i % NOMES.length]!,
    pagina: Math.floor(i / NOMES.length) + 1,
  };
}

// `{ provedor, pagina }` vindos de quem chamou (a execução à mão). Fora
// da lista ou da faixa é recusa, e não "a fatia da hora": quem pediu uma
// fatia e recebeu outra não descobriria o engano.
export function fatiaDoPedido(
  dados: Record<string, unknown>,
  instanteMs: number,
): Fatia | { invalido: true } {
  if (dados.provedor === undefined && dados.pagina === undefined) {
    return fatiaDaHora(instanteMs);
  }
  const provedor = dados.provedor;
  const pagina = Number(dados.pagina ?? 1);
  if (
    typeof provedor !== "string" ||
    !(NOMES as string[]).includes(provedor) ||
    !Number.isInteger(pagina) ||
    pagina < 1 ||
    pagina > 50
  ) {
    return { invalido: true };
  }
  return { provedor: provedor as Provedor, pagina };
}

export function urlDaDescoberta(chave: string, fatia: Fatia): string {
  const q = new URLSearchParams({
    api_key: chave,
    language: "pt-BR",
    watch_region: "BR",
    with_watch_providers: PROVEDORES[fatia.provedor],
    sort_by: "popularity.desc",
    page: String(fatia.pagina),
  });
  return `${API}/discover/tv?${q}`;
}

export function idsDaDescoberta(dados: unknown): string[] {
  const lista = (dados as { results?: unknown } | null)?.results;
  if (!Array.isArray(lista)) return [];
  const ids: string[] = [];
  for (const r of lista as Record<string, unknown>[]) {
    const id = r?.id;
    if (
      (typeof id === "number" || typeof id === "string") &&
      /^\d{1,10}$/.test(String(id))
    ) {
      ids.push(String(id));
    }
  }
  return [...new Set(ids)];
}

// Quando cada temporada de cada série entrou no índice: o episódio 1 de
// cada uma basta como marca (a temporada é gravada inteira de uma vez).
export type MarcasDoIndice = Map<string, number>; // "tmdbId:temporada" -> ms

export function marcasDasLinhas(linhas: unknown): MarcasDoIndice {
  const marcas: MarcasDoIndice = new Map();
  if (!Array.isArray(linhas)) return marcas;
  for (const l of linhas as Record<string, unknown>[]) {
    const id = typeof l?.tmdb_id === "string" ? l.tmdb_id : null;
    const temporada = Number(l?.temporada);
    const quando = Date.parse(String(l?.atualizado_em ?? ""));
    if (!id || !Number.isInteger(temporada) || !Number.isFinite(quando))
      continue;
    const chave = `${id}:${temporada}`;
    marcas.set(chave, Math.max(marcas.get(chave) ?? 0, quando));
  }
  return marcas;
}

// Quais temporadas desta série baixar agora. Especiais (temporada 0) e
// temporada sem episódio anunciado ficam de fora; a última de série em
// produção vence em dias, as outras em semanas.
export function temporadasParaSemear(
  tmdbId: string,
  detalhe: unknown,
  marcas: MarcasDoIndice,
  agoraMs: number,
): number[] {
  const d = (detalhe ?? {}) as Record<string, unknown>;
  const lista = Array.isArray(d.seasons)
    ? (d.seasons as Record<string, unknown>[])
    : [];
  const numeros = lista
    .filter((s) => Number(s?.episode_count) > 0)
    .map((s) => Number(s?.season_number))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 99)
    .sort((a, b) => a - b);
  if (numeros.length === 0) return [];
  const ultima = numeros[numeros.length - 1]!;
  const emProducao = d.in_production === true;
  const dia = 86_400_000;
  const saida: number[] = [];
  // A última primeiro: é a que alguém está vendo esta semana.
  for (const n of [ultima, ...numeros.slice(0, -1).reverse()]) {
    const marca = marcas.get(`${tmdbId}:${n}`);
    const validade =
      (n === ultima && emProducao ? FRESCA_DIAS_EM_PRODUCAO : FRESCA_DIAS) *
      dia;
    if (marca === undefined || agoraMs - marca >= validade) saida.push(n);
  }
  return saida;
}

export type Relatorio = {
  fatia: Fatia;
  series: number;
  temporadasGravadas: number;
  temporadasComFalha: number;
  adiadas: number;
  semChave?: true;
  semBanco?: true;
  limiteDoTmdb?: true;
};

async function lerJson(
  rede: Rede,
  url: string,
): Promise<{ status: number; dados: unknown }> {
  try {
    const res = await rede(url, {
      signal: AbortSignal.timeout(ESPERA_MS),
      redirect: "error",
    });
    if (!res.ok) return { status: res.status, dados: null };
    return { status: res.status, dados: await res.json() };
  } catch {
    return { status: 0, dados: null };
  }
}

async function lerMarcas(
  env: Ambiente,
  rede: Rede,
  ids: readonly string[],
): Promise<MarcasDoIndice | null> {
  const url = env.get("SUPABASE_URL")?.replace(/\/$/, "");
  const segredo = chaveDoAmbiente(
    env,
    "SUPABASE_SECRET_KEYS",
    "SUPABASE_SERVICE_ROLE_KEY",
  );
  if (!url || !segredo) return null;
  if (ids.length === 0) return new Map();
  const headers: Record<string, string> = { apikey: segredo };
  if (!segredo.startsWith("sb_")) headers.Authorization = `Bearer ${segredo}`;
  const q = new URLSearchParams({
    select: "tmdb_id,temporada,atualizado_em",
    tmdb_id: `in.(${ids.join(",")})`,
    episodio: "eq.1",
  });
  try {
    const res = await rede(`${url}/rest/v1/midias_episodios?${q}`, {
      headers,
      signal: AbortSignal.timeout(ESPERA_MS),
      redirect: "error",
    });
    if (!res.ok) return null;
    return marcasDasLinhas(await res.json());
  } catch {
    return null;
  }
}

// Roda `tarefas` com no máximo `n` ao mesmo tempo.
async function emLotes<T>(
  itens: readonly T[],
  n: number,
  tarefa: (item: T) => Promise<void>,
) {
  let proximo = 0;
  const trabalhadores = Array.from(
    { length: Math.min(n, itens.length) },
    async () => {
      while (proximo < itens.length) {
        const item = itens[proximo++]!;
        await tarefa(item);
      }
    },
  );
  await Promise.all(trabalhadores);
}

// Uma fatia, de ponta a ponta: descobrir, ver o que já está fresco,
// baixar o resto (até o teto) e gravar com a `service_role`.
export async function semear(
  env: Ambiente,
  rede: Rede,
  fatia: Fatia,
  agoraMs: number,
): Promise<Relatorio> {
  const relatorio: Relatorio = {
    fatia,
    series: 0,
    temporadasGravadas: 0,
    temporadasComFalha: 0,
    adiadas: 0,
  };
  const chave = env.get("TMDB_KEY");
  if (!chave) return { ...relatorio, semChave: true };

  const descoberta = await lerJson(rede, urlDaDescoberta(chave, fatia));
  if (descoberta.status === 429) return { ...relatorio, limiteDoTmdb: true };
  const ids = idsDaDescoberta(descoberta.dados);
  relatorio.series = ids.length;
  if (ids.length === 0) return relatorio;

  const marcas = await lerMarcas(env, rede, ids);
  if (!marcas) return { ...relatorio, semBanco: true };

  // Detalhe de cada série: nome (pt-BR e en), tipo e a lista de temporadas.
  const detalhes = new Map<string, unknown>();
  await emLotes(ids, PARALELAS, async (id) => {
    const r = await lerJson(
      rede,
      `${API}/tv/${id}?api_key=${chave}&language=pt-BR&append_to_response=translations`,
    );
    if (r.dados) detalhes.set(id, r.dados);
  });

  // Na ordem da popularidade: se o teto cortar, corta a cauda.
  const fila: { id: string; temporada: number }[] = [];
  for (const id of ids) {
    const detalhe = detalhes.get(id);
    if (!detalhe) continue;
    for (const temporada of temporadasParaSemear(
      id,
      detalhe,
      marcas,
      agoraMs,
    )) {
      fila.push({ id, temporada });
    }
  }
  const agora = fila.slice(0, MAX_TEMPORADAS_POR_RODADA);
  relatorio.adiadas = fila.length - agora.length;

  const instante = new Date(agoraMs);
  await emLotes(agora, PARALELAS, async ({ id, temporada }) => {
    const serie = serieDoDetalhe(detalhes.get(id));
    if (!serie) {
      relatorio.temporadasComFalha += 1;
      return;
    }
    const base = `${API}/tv/${id}/season/${temporada}?api_key=${chave}`;
    const [pt, en] = await Promise.all([
      lerJson(rede, `${base}&language=pt-BR`),
      lerJson(rede, `${base}&language=en-US`),
    ]);
    const episodios = episodiosDasRespostas(pt.dados, en.dados);
    const linhas = linhasDoIndice(id, temporada, serie, episodios, instante);
    if (linhas.length > 0 && (await gravarNoIndice(env, rede, linhas))) {
      relatorio.temporadasGravadas += 1;
    } else {
      relatorio.temporadasComFalha += 1;
    }
  });

  return relatorio;
}
