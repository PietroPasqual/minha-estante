import { normalizar } from "@/nucleo/tipos";

// ---------- só as REGRAS, puras ----------
// Quem guarda de fato é `src/recursos/catalogo/cache.ts`, e quem vai à rede
// continua sendo o `buscar.ts` — este arquivo não sabe de nenhum dos dois.
//
// O cache fica POR FORA: acha, devolve; não acha, deixa a busca de sempre
// acontecer com todos os portões e toda a espera de 429 que ela já tem. Um
// cache que mexesse nesses dois estaria trocando um problema resolvido por
// dois.

// 24 horas. O catálogo externo muda — capítulo novo sai, a publicação vira
// "finalizada" —, mas não de hora em hora. E o preço de um dado velho aqui é
// pequeno: a sugestão mostra um total defasado que a pessoa corrige no campo.
export const VALIDADE = 24 * 3600 * 1000;

// O mesmo mínimo do `buscarSugestoes`. Guardar resultado de uma ou duas
// letras seria guardar "o catálogo inteiro", que é o que aquelas buscas
// devolvem e ninguém usa.
export const MINIMO = 3;

// Teto de entradas. Cada uma guarda até cinco sugestões com sinopse; 60 dá
// alguns poucos KB e cobre mais buscas do que alguém faz num dia.
export const MAXIMO = 60;

// ---------- a chave ----------
// `normalizar` é o mesmo que a mescla usa para decidir se duas obras são a
// mesma. Aqui ele faz "Solo Leveling", "solo leveling" e "Solo  Leveling!"
// caírem na mesma entrada — são a mesma pergunta.
//
// O TIPO entra porque a resposta depende dele: o mesmo nome procurado como
// anime e como mangá vai a fontes diferentes e devolve totais diferentes.
// Foi assim que a web um dia gravou contagem de capítulo como total de
// episódios.
//
// O LIMITE também: pedir 5 e pedir 20 são perguntas diferentes, e devolver
// as 5 guardadas para quem pediu 20 seria devolver menos, em silêncio.
//
// Devolve null para termo que não sobrevive à normalização — e isso inclui
// título só em coreano ou chinês, que não tem cache nenhum. É a mesma
// limitação do `melhorTitulo`, e vem da mesma função.
export function chaveDeBusca(
  nome: string,
  tipo = "manga",
  limite: string | number = 5
): string | null {
  const termo = normalizar(nome);
  if (!termo) return null;
  return `${termo}|${tipo || "manga"}|${limite}`;
}

export const valeCachear = (nome: string | null | undefined): boolean =>
  String(nome ?? "").trim().length >= MINIMO;

export type Entrada = { em: number; lista: unknown[] };

// ---------- entrada sem carimbo conta como vencida ----------
// De propósito: uma versão anterior do app pode ter gravado em outro
// formato, e tratar o desconhecido como velho faz a busca acontecer de novo
// — que é sempre o pior caso aceitável. O contrário serviria um dado de
// forma indefinida.
export function venceu(
  entrada: { em?: unknown } | null | undefined,
  agora: number = Date.now(),
  validade = VALIDADE
): boolean {
  if (!entrada || typeof entrada !== "object") return true;
  const em = Number(entrada.em);
  if (!Number.isFinite(em) || em <= 0) return true;
  // Carimbo no FUTURO também vence. Acontece de verdade: o relógio do
  // aparelho volta (fuso, correção automática), e sem isto a entrada ficaria
  // válida por 24h a partir de uma data que ainda não chegou.
  if (em > agora) return true;
  return agora - em > validade;
}

// ---------- o que jogar fora quando encher ----------
// Mais velho primeiro. Numa lista de buscas o que se repete é o que se
// acabou de digitar (apagar e redigitar o mesmo nome), então a entrada
// recente vale mais que a antiga.
//
// Devolve as CHAVES a remover, e não a lista podada: quem chama guarda num
// mapa e precisa saber o que apagar.
export function podar(
  entradas: Record<string, { em?: unknown } | null> | null | undefined,
  maximo = MAXIMO
): string[] {
  const lista = Object.entries(entradas ?? {}).filter(
    (par): par is [string, { em?: unknown }] => Boolean(par[1]) && typeof par[1] === "object"
  );
  if (lista.length <= maximo) return [];
  return lista
    .sort((a, b) => (Number(a[1].em) || 0) - (Number(b[1].em) || 0))
    .slice(0, lista.length - maximo)
    .map(([k]) => k);
}
