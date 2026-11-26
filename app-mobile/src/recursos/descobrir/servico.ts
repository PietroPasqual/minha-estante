import { selecao } from "@/dados/esquema";
import { ehUuid } from "@/nucleo/ids";
import { ehPublicacao, type Publicacao } from "@/nucleo/publicacao";
import { idsParaVincular } from "@/nucleo/vinculo";
import type { NotaDaComunidade } from "@/nucleo/comunidade";

// ---------- a Descobrir fala com o servidor por aqui (Passo 9e, ADR 0031) ----------
// Quatro leituras e uma escrita, todas por uma `FonteDaDescoberta` que o
// teste troca por uma de mentira:
//
// - `em_alta_agora()` e `populares_de_sempre()`: as duas listas prontas do
//   banco (`security definer`, só para quem tem conta, com o mínimo de três
//   pessoas DENTRO da função — ver em-alta.sql e populares-de-sempre.sql);
// - a linha de `midias` para a ficha, com as colunas escritas por extenso
//   (regra 3);
// - `notas_da_comunidade(midias)`, a média dos outros;
// - e o vínculo: os ids da sugestão escolhida vão para a Edge Function
//   `catalogo-verificado`, que confere na fonte e devolve o `midia_id`.
export type Resposta = { data: unknown; error: { code?: string; message?: string } | null };

export type FonteDaDescoberta = {
  rpc(nome: string, args: Record<string, unknown>): Promise<Resposta>;
  midia(id: string, colunas: string): Promise<Resposta>;
  // várias linhas de `midias` de uma vez (o "Para você", Passo 9g)
  midias(ids: readonly string[], colunas: string): Promise<Resposta>;
  invocar(nome: string, corpo: Record<string, unknown>): Promise<Resposta>;
};

export type ItemDaDescoberta = {
  midia_id: string;
  titulo: string;
  capa_url: string | null;
  tipo: string;
  n_pessoas: number;
  // a mediana de `last_chapter` entre quem tem a obra; só nas populares
  total: number | null;
};

export type FichaDaMidia = {
  id: string;
  tipo: string;
  titulo: string;
  titulo_alt: string[];
  sinopse: string | null;
  capa_url: string | null;
  generos: string[];
  ano: number | null;
  adulto: boolean;
  total: number | null;
  pub: Publicacao | null;
};

type Bruta = Record<string, unknown>;

const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const textos = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : [];
const numero = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

// ---------- a função que ainda não existe é ausência, e não erro ----------
// A tolerância da web (`feedService`): antes de o SQL rodar, a função não
// existe, e a lista some em vez de virar erro. Em produção as duas existem
// (01/10); a guarda é para o banco de quem instala do zero.
const semFuncao = (erro: Resposta["error"]): boolean =>
  Boolean(erro) &&
  (erro?.code === "42883" ||
    erro?.code === "PGRST202" ||
    /could not find|schema cache/i.test(erro?.message ?? ""));

// O que chega é dado, e não promessa: item sem `midia_id` uuid ou sem
// título não tem o que desenhar nem para onde levar.
export function peneirarItens(linhas: unknown): ItemDaDescoberta[] {
  if (!Array.isArray(linhas)) return [];
  const saida: ItemDaDescoberta[] = [];
  for (const l of linhas as Bruta[]) {
    if (!l || !ehUuid(l.midia_id)) continue;
    const titulo = texto(l.titulo);
    if (!titulo) continue;
    saida.push({
      midia_id: l.midia_id as string,
      titulo: titulo.trim(),
      capa_url: texto(l.capa_url),
      tipo: texto(l.tipo) ?? "manga",
      n_pessoas: Math.max(0, numero(l.n_pessoas) ?? 0),
      total: numero(l.total),
    });
  }
  return saida;
}

async function lista(fonte: FonteDaDescoberta, nome: string): Promise<ItemDaDescoberta[]> {
  const { data, error } = await fonte.rpc(nome, {});
  if (error) {
    if (semFuncao(error)) return [];
    throw Object.assign(new Error(error.message ?? "erro"), { code: error.code });
  }
  return peneirarItens(data);
}

// Sem argumento nas duas: o teto (50 e 10) é do arquivo SQL, e repetir o
// número aqui criaria um segundo lugar para mudá-lo.
export const emAlta = (fonte: FonteDaDescoberta) => lista(fonte, "em_alta_agora");
export const populares = (fonte: FonteDaDescoberta) => lista(fonte, "populares_de_sempre");

// ---------- a ficha ERRA, ao contrário do vínculo ----------
// Falha aqui tem consequência visível — "sem sinopse" para uma obra que tem
// sinopse —, e a tela precisa saber a diferença para oferecer "Tentar de
// novo". `null` é a mídia que não existe mais.
export async function ficha(fonte: FonteDaDescoberta, id: string): Promise<FichaDaMidia | null> {
  if (!ehUuid(id)) return null;
  const { data, error } = await fonte.midia(id, selecao("midias", "publicas"));
  if (error) throw Object.assign(new Error(error.message ?? "erro"), { code: error.code });
  const l = data as Bruta | null;
  if (!l || !ehUuid(l.id)) return null;
  return {
    id: l.id as string,
    tipo: texto(l.tipo) ?? "manga",
    titulo: (texto(l.titulo) ?? "").trim(),
    titulo_alt: textos(l.titulo_alt),
    sinopse: texto(l.sinopse),
    capa_url: texto(l.capa_url),
    generos: textos(l.generos),
    ano: numero(l.ano),
    adulto: l.adulto === true,
    total: numero(l.total),
    pub: ehPublicacao(l.pub) ? l.pub : null,
  };
}

// ---------- a ficha de uma SUGESTÃO do catálogo (Passo 9g, ADR 0033) ----------
// O `midiaDaSugestao` da web: um resultado do AniList ou do TMDB não tem
// linha em `midias`, e traz consigo sinopse, gêneros, ano e nota. Não há o
// que perguntar ao banco — perguntar por um id que não existe daria "sem
// descrição" para uma obra que tem uma à vista.
export function fichaDaSugestao(
  sug: {
    titulo: string;
    capa: string | null;
    altTitles?: unknown;
    sinopse?: unknown;
    generos?: unknown;
    ano?: unknown;
    adulto?: unknown;
    total?: unknown;
    pub?: unknown;
  },
  tipo: string
): FichaDaMidia {
  const total = numero(sug.total);
  const ano = numero(sug.ano);
  return {
    id: "",
    tipo,
    titulo: sug.titulo,
    titulo_alt: textos(sug.altTitles),
    sinopse: texto(sug.sinopse),
    capa_url: sug.capa,
    generos: textos(sug.generos),
    ano: ano && ano > 0 ? ano : null,
    adulto: sug.adulto === true,
    total: total && total > 0 ? total : null,
    pub: ehPublicacao(sug.pub) ? sug.pub : null,
  };
}

// ---------- a nota dos outros ----------
// O teto de 50 por chamada mora DENTRO da função (`midias[1:50]`): pedir
// mais seria pedir o que ela corta calada. Fatia aqui.
export const TETO_POR_CHAMADA = 50;

export async function notasDaComunidade(
  fonte: FonteDaDescoberta,
  ids: readonly string[]
): Promise<Record<string, NotaDaComunidade>> {
  const validos = [...new Set(ids.filter((id) => ehUuid(id)))];
  const saida: Record<string, NotaDaComunidade> = {};
  for (let i = 0; i < validos.length; i += TETO_POR_CHAMADA) {
    const fatia = validos.slice(i, i + TETO_POR_CHAMADA);
    const { data, error } = await fonte.rpc("notas_da_comunidade", { midias: fatia });
    if (error) throw Object.assign(new Error(error.message ?? "erro"), { code: error.code });
    for (const l of Array.isArray(data) ? (data as Bruta[]) : []) {
      if (l && ehUuid(l.midia_id)) saida[l.midia_id as string] = { media: l.media, n: l.n };
    }
  }
  return saida;
}

// ---------- o vínculo nunca impede de salvar ----------
// A regra do `midiasService` da web: vínculo é enfeite, e TODA falha —
// sem rede, função fora do ar, cota estourada, resposta estranha — vira
// `null`, e a obra salva sem ele, como 769 das 1.029 de hoje. Por isso
// não lança. O prazo existe porque uma requisição pendurada deixaria a
// promessa viva para sempre.
export const ESPERA_DO_VINCULO_MS = 8_000;

export async function vincular(
  fonte: FonteDaDescoberta,
  sugestao: { titulo?: unknown; ids?: unknown } | null | undefined,
  tipo: string,
  espera = ESPERA_DO_VINCULO_MS
): Promise<string | null> {
  const ids = idsParaVincular(sugestao);
  if (!ids) return null;
  let relogio: ReturnType<typeof setTimeout> | undefined;
  try {
    const demorou = new Promise<"demorou">((resolver) => {
      relogio = setTimeout(() => resolver("demorou"), espera);
    });
    const r = await Promise.race([fonte.invocar("catalogo-verificado", { ids, tipo }), demorou]);
    if (r === "demorou" || r.error) return null;
    const id = (r.data as Bruta | null)?.midia_id;
    return ehUuid(id) ? (id as string) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(relogio);
  }
}
