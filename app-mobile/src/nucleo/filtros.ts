import type { NomeDeAba } from "@/nucleo/tipos";

// ---------- o que a estante mostra, e em que ordem ----------
// Porte de três arquivos da web: `lib/filtros.js`, `lib/arquivo.js` e
// `lib/ordem-estavel.js`. A web é a fonte: o teste compara este porte com
// o que ela responde (vetores/filtros.json, ADR 0007 e 0027). Mudou lá?
// Regenere o vetor, e este arquivo segue.
//
// Uma diferença de forma, e nenhuma de regra: aqui a obra tem o formato do
// app (`lastChapter`, `atualizadaEm` em milissegundos), e não o do banco.
export type ObraFiltravel = {
  id: string;
  name: string;
  status: string;
  tipo: string | null;
  favorite: boolean;
  rating: number | null;
  tags: readonly string[];
  serie: string | null;
  chapter: number;
  lastChapter: number | null;
  atualizadaEm: number;
};

export type Ordem = "recent" | "az" | "nota" | "behind";
export type ModoTag = "e" | "ou";

export type Criterios = {
  aba?: NomeDeAba;
  busca?: string;
  tipo?: string;
  tags?: readonly string[];
  modoTag?: ModoTag;
  notaMin?: number;
  ordem?: Ordem;
  mostrarArquivadas?: boolean;
};

// Os rótulos são os da camada de filtros da web (FiltrosCamada.jsx).
export const ORDENS: readonly { id: Ordem; rotulo: string }[] = [
  { id: "recent", rotulo: "Recentes" },
  { id: "behind", rotulo: "Atrasados" },
  { id: "az", rotulo: "A–Z" },
  { id: "nota", rotulo: "Nota" },
];

export const NOTAS_MINIMAS = [6, 7, 8, 9, 10] as const;

// ---------- arquivar é uma tag reservada ----------
// A web arquiva sem coluna nova: a obra ganha a tag `_arquivada`, some da
// estante e dos números, e a tag nunca aparece na interface.
export const TAG_ARQUIVO = "_arquivada";

export const estaArquivada = (obra: { tags: readonly string[] }) => obra.tags.includes(TAG_ARQUIVO);

export const tagsVisiveis = (obra: { tags: readonly string[] }) =>
  obra.tags.filter((t) => t !== TAG_ARQUIVO);

export function alternarArquivo(obra: { tags: readonly string[] }): string[] {
  return estaArquivada(obra)
    ? obra.tags.filter((t) => t !== TAG_ARQUIVO)
    : [...obra.tags, TAG_ARQUIVO];
}

const texto = (s: unknown) => String(s ?? "").toLowerCase();

// `#alguma` procura a tag EXATA; sem `#`, procura pedaço do nome, de uma
// tag ou da pasta (`serie`), sem ligar para acento.
const semAcento = (s: unknown) =>
  texto(s)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export function combinaComBusca(obra: ObraFiltravel, busca: string): boolean {
  const q = texto(busca).trim();
  if (!q) return true;
  const soTag = q.startsWith("#") ? q.slice(1) : null;
  if (soTag !== null) return obra.tags.some((t) => texto(t) === soTag);
  const termo = semAcento(q);
  return (
    semAcento(obra.name).includes(termo) ||
    obra.tags.some((t) => semAcento(t).includes(termo)) ||
    semAcento(obra.serie).includes(termo)
  );
}

export function toleranciaDaBusca(busca: string): number {
  const q = texto(busca).trim();
  if (q.startsWith("#") || q.length < 5) return 0;
  return q.length < 9 ? 1 : 2;
}

export function distanciaNoTrecho(termo: string, alvo: string): number {
  const n = termo.length;
  let antes: number[] | null = null;
  let ant = Array.from({ length: n + 1 }, (_, i) => i);
  let melhor = ant[n]!;
  for (let j = 1; j <= alvo.length; j++) {
    const atual = [0];
    for (let i = 1; i <= n; i++) {
      const igual = termo[i - 1] === alvo[j - 1];
      let custo = Math.min(ant[i]! + 1, atual[i - 1]! + 1, ant[i - 1]! + (igual ? 0 : 1));
      if (antes && i > 1 && j > 1 && termo[i - 1] === alvo[j - 2] && termo[i - 2] === alvo[j - 1])
        custo = Math.min(custo, antes[i - 2]! + 1);
      atual[i] = custo;
    }
    melhor = Math.min(melhor, atual[n]!);
    antes = ant;
    ant = atual;
  }
  return melhor;
}

export function quaseCombina(obra: ObraFiltravel, busca: string): boolean {
  const limite = toleranciaDaBusca(busca);
  if (!limite) return false;
  const termo = semAcento(busca).trim();
  return [obra.name, obra.serie].some(
    (campo) => !!campo && distanciaNoTrecho(termo, semAcento(campo)) <= limite
  );
}

export function filtrarPorBusca<T extends ObraFiltravel>(obras: readonly T[], busca: string): T[] {
  if (!texto(busca).trim()) return [...obras];
  const exatas = obras.filter((o) => combinaComBusca(o, busca));
  if (exatas.length || !toleranciaDaBusca(busca)) return exatas;
  return obras.filter((o) => quaseCombina(o, busca));
}

// ---------- empate decide pela ordem de entrada ----------
// A web confia no `sort` estável do navegador. Aqui o desempate é
// explícito, pela posição de entrada, para a resposta não depender do
// motor (Hermes no aparelho, V8 no teste). Quem chama entrega as obras na
// ordem em que a web as carrega: `updated_at` decrescente e depois `id`.
function ordenarEstavel<T>(lista: T[], comparar: (a: T, b: T) => number): T[] {
  return lista
    .map((item, i) => ({ item, i }))
    .sort((a, b) => comparar(a.item, b.item) || a.i - b.i)
    .map(({ item }) => item);
}

const atraso = (o: ObraFiltravel) => (o.lastChapter ? o.lastChapter - (o.chapter || 0) : -1);

export function filtrarObras<T extends ObraFiltravel>(
  obras: readonly T[],
  criterios: Criterios = {}
): T[] {
  const {
    aba = "todos",
    busca = "",
    tipo = "",
    tags = [],
    modoTag = "e",
    notaMin = 0,
    ordem = "recent",
    mostrarArquivadas = false,
  } = criterios;

  // Arquivadas ficam fora, a não ser que você peça para ver — e aí só elas.
  let r = obras.filter((o) => estaArquivada(o) === mostrarArquivadas);

  if (aba === "favoritos") r = r.filter((o) => o.favorite);
  else if (aba !== "todos") r = r.filter((o) => o.status === aba);

  if (tipo) r = r.filter((o) => (o.tipo || "manga") === tipo);

  if (tags.length) {
    const pedidas = tags.map(texto);
    r = r.filter((o) => {
      const dela = o.tags.map(texto);
      return modoTag === "ou"
        ? pedidas.some((t) => dela.includes(t))
        : pedidas.every((t) => dela.includes(t));
    });
  }

  if (notaMin > 0) r = r.filter((o) => Number(o.rating) >= notaMin);

  r = filtrarPorBusca(r, busca);

  if (ordem === "az") return ordenarEstavel(r, (a, b) => a.name.localeCompare(b.name, "pt-BR"));
  if (ordem === "nota")
    return ordenarEstavel(r, (a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
  if (ordem === "behind") return ordenarEstavel(r, (a, b) => atraso(b) - atraso(a));
  // "Recentes": a estrela é o único critério que sobe, e só nesta ordem —
  // as outras três são ordens que a pessoa PEDE, e quem escolhe A–Z quer o
  // alfabeto (pedido do dono, registrado em lib/filtros.js).
  const estrela = (o: ObraFiltravel) => (o.favorite ? 1 : 0);
  return ordenarEstavel(r, (a, b) => estrela(b) - estrela(a) || b.atualizadaEm - a.atualizadaEm);
}

// Quantos critérios estão ativos, para o "Filtros (n)" e o "Limpar".
export function contarFiltros({
  tipo = "",
  tags = [],
  notaMin = 0,
  busca = "",
}: Pick<Criterios, "tipo" | "tags" | "notaMin" | "busca"> = {}): number {
  return (tipo ? 1 : 0) + tags.length + (notaMin > 0 ? 1 : 0) + (busca.trim() ? 1 : 0);
}

// ---------- a lista que não pula embaixo do dedo ----------
// Marcar um capítulo carimba a obra, e em "Recentes" ela subia para o
// topo com o dedo ainda em cima — o próximo toque caía em outra obra. O
// retrato guarda a ordem em que a lista foi montada e a mantém enquanto o
// CONTEXTO (aba, busca, filtros, ordem) e o CONJUNTO de obras forem os
// mesmos. Só a posição congela; o conteúdo do card continua vivo.
//
// Na web o retrato é do módulo, porque três componentes leem a mesma
// lista. No app só a Estante lê, então ele é uma instância que a tela cria
// e esquece quando sai de foco.
export function chaveDoContexto({
  aba = "todos",
  busca = "",
  tipo = "",
  tags = [],
  modoTag = "e",
  notaMin = 0,
  ordem = "recent",
  mostrarArquivadas = false,
}: Criterios = {}): string {
  return JSON.stringify([
    aba,
    busca,
    tipo,
    [...tags].sort(),
    modoTag,
    notaMin,
    ordem,
    mostrarArquivadas,
  ]);
}

export function criarOrdemEstavel() {
  let retrato: { chave: string; ids: string[] } | null = null;

  const mesmoConjunto = (a: readonly string[], b: readonly string[]) => {
    if (a.length !== b.length) return false;
    const dela = new Set(a);
    return b.every((id) => dela.has(id));
  };

  function aplicar<T extends { id: string }>(lista: readonly T[], chave: string): T[] {
    const ids = lista.map((o) => o.id);
    if (!retrato || retrato.chave !== chave || !mesmoConjunto(retrato.ids, ids)) {
      retrato = { chave, ids };
      return [...lista];
    }
    const posicao = new Map(retrato.ids.map((id, i) => [id, i]));
    return [...lista].sort((a, b) => (posicao.get(a.id) ?? 0) - (posicao.get(b.id) ?? 0));
  }

  function esquecer() {
    retrato = null;
  }

  return { aplicar, esquecer };
}
