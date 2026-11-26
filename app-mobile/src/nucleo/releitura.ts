import { tipoDe } from "@/nucleo/tipos";

// ---------- o fim de uma leitura e o começo da próxima ----------
// Porte de `lib/releitura.js` da web, conferido contra o que ela responde
// (vetores/releitura.json, ADR 0007 e 0028). Mudou lá? Regenere o vetor.
//
// As regras, todas puras:
//   chegouAoFim          bater no último capítulo finaliza a obra sozinha
//   limitarAoTotal       o + não passa do total — e nunca rebaixa quem já passou
//   capTravado           obra finalizada não mexe mais no capítulo
//   statusTravado        quem ACABOU os capítulos não troca de status à mão
//   carimbarFim          atravessar para "Finalizado" guarda a data
//   completarProgresso   marcar "Finalizado" leva o capítulo até o total
//   reler                volta ao começo e guarda a data do recomeço
//
// A obra aqui tem a forma do app (`lastChapter`, `primeiroCapitulo`,
// `criadaEm`). As listas chegam como `unknown` de propósito: o porte trata
// lista ausente ou suja como a web trata, e não confia no tipo.
export type ObraDeLeitura = {
  name: string;
  tipo: string | null;
  status: string;
  chapter: number;
  lastChapter: number | null;
  primeiroCapitulo?: number | null;
  releituras?: unknown;
  finalizacoes?: unknown;
  criadaEm?: string | null;
};

export type CamposDeFim = {
  status?: string;
  chapter?: number | null;
  finalizacoes?: string[];
};

// O teto das duas listas é o do CHECK do banco (releituras.sql e
// finalizacoes.sql). Bater nele é clique preso; parar de carimbar é
// melhor do que ver a gravação inteira recusada.
export const LIMITE_DE_DATAS = 100;

const datas = (bruto: unknown): string[] =>
  Array.isArray(bruto)
    ? bruto.filter((d): d is string => typeof d === "string" && d.trim() !== "")
    : [];

export const datasDeReleitura = (obra: Pick<ObraDeLeitura, "releituras"> | null | undefined) =>
  datas(obra?.releituras);

export const vezesRelida = (obra: ObraDeLeitura | null | undefined) =>
  datasDeReleitura(obra).length;

// `finalizacoes[i]` é o fim da leitura i+1.
export const datasDeFim = (obra: Pick<ObraDeLeitura, "finalizacoes"> | null | undefined) =>
  datas(obra?.finalizacoes);

const carimbo = (quando: string | Date): string => {
  const d = quando instanceof Date ? quando : new Date(quando);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
};

// Só na TRAVESSIA: quem já estava em "Finalizado" e é marcado de novo não
// terminou nada agora, e ganharia uma data falsa a cada toque.
export function carimbarFim<C extends CamposDeFim>(
  obra: ObraDeLeitura | null | undefined,
  campos: C,
  quando: string | Date
): C & CamposDeFim;
export function carimbarFim(
  obra: ObraDeLeitura | null | undefined,
  campos: null | undefined,
  quando: string | Date
): null | undefined;
export function carimbarFim(
  obra: ObraDeLeitura | null | undefined,
  campos: CamposDeFim | null | undefined,
  quando: string | Date
): CamposDeFim | null | undefined;
export function carimbarFim(
  obra: ObraDeLeitura | null | undefined,
  campos: CamposDeFim | null | undefined,
  quando: string | Date
): CamposDeFim | null | undefined {
  if (!campos || campos.status !== "finalizado") return campos;
  if (obra && obra.status === "finalizado") return campos;
  return {
    ...campos,
    finalizacoes: [...datasDeFim(obra), carimbo(quando)].slice(-LIMITE_DE_DATAS),
  };
}

// O par do carimbo, para o Desfazer: volta a ser EXATAMENTE o que era.
export const semCarimbo = (obra: ObraDeLeitura, status: string) => ({
  status,
  finalizacoes: datasDeFim(obra),
});

export const leituraAtual = (obra: ObraDeLeitura) => vezesRelida(obra) + 1;

export const ordinal = (n: unknown) => `${Math.max(1, Math.floor(Number(n) || 1))}ª`;

// Nulo na primeira leitura: "1ª vez" em toda obra seria ruído.
export function seloDeReleitura(obra: ObraDeLeitura): string | null {
  const n = leituraAtual(obra);
  return n > 1 ? `${ordinal(n)} vez` : null;
}

// Precisa ATRAVESSAR a linha, e só quem tem total conhecido tem linha.
export function chegouAoFim(obra: ObraDeLeitura | null | undefined, novoCap: number): boolean {
  if (!obra || obra.status === "finalizado") return false;
  const fim = Number(obra.lastChapter);
  if (!(fim > 0)) return false;
  const atual = Number(obra.chapter) || 0;
  const novo = Number(novoCap);
  if (!Number.isFinite(novo)) return false;
  return novo >= fim && atual < fim;
}

// As quatro guardas da web: só na travessia, só sem capítulo junto, só com
// total conhecido, nunca rebaixa. E não mexe na meta nem no histórico de
// leituras — catalogar uma obra terminada em 2019 não é ler esta semana.
export function completarProgresso<C extends CamposDeFim>(
  obra: ObraDeLeitura | null | undefined,
  campos: C
): C & CamposDeFim;
export function completarProgresso(
  obra: ObraDeLeitura | null | undefined,
  campos: null | undefined
): null | undefined;
export function completarProgresso(
  obra: ObraDeLeitura | null | undefined,
  campos: CamposDeFim | null | undefined
): CamposDeFim | null | undefined;
export function completarProgresso(
  obra: ObraDeLeitura | null | undefined,
  campos: CamposDeFim | null | undefined
): CamposDeFim | null | undefined {
  if (!campos || campos.status !== "finalizado") return campos;
  if (obra && obra.status === "finalizado") return campos;
  if (campos.chapter !== null && campos.chapter !== undefined) return campos;
  const fim = Number(obra?.lastChapter);
  if (!(fim > 0)) return campos;
  const atual = Number(obra?.chapter) || 0;
  if (atual >= fim) return campos;
  return { ...campos, chapter: fim };
}

// O teto é `max(total, atual)`: quem já está acima do total fica onde
// está, e só não sobe mais. Sem total, não há teto.
export function limitarAoTotal(obra: ObraDeLeitura, valor: number): number {
  const pedido = Number(valor);
  if (!Number.isFinite(pedido)) return valor;
  const fim = Number(obra.lastChapter);
  if (!(fim > 0)) return pedido;
  return Math.min(pedido, Math.max(fim, Number(obra.chapter) || 0));
}

export function avisoDeTeto(obra: ObraDeLeitura): string {
  const t = tipoDe(obra);
  return `Você já está no total cadastrado (${obra.lastChapter} ${t.unidadeLonga.toLowerCase()}s). Aumente o total ao editar a obra.`;
}

export const capTravado = (obra: ObraDeLeitura | null | undefined) =>
  !!obra && obra.status === "finalizado";

// Só trava quem terminou porque ACABARAM os capítulos. Marcada à mão (sem
// total, ou abaixo dele) continua livre: uma trava que obrigasse a mentir
// pelo Reler sujaria o histórico. Reler e capítulo novo destravam pela
// mesma conta.
export function statusTravado(obra: ObraDeLeitura | null | undefined): boolean {
  if (!obra || obra.status !== "finalizado") return false;
  const fim = Number(obra.lastChapter);
  if (!(fim > 0)) return false;
  return (Number(obra.chapter) || 0) >= fim;
}

export function avisoDeStatusTravado(obra: ObraDeLeitura): string {
  const t = tipoDe(obra);
  return `Você chegou ao fim — use ${t.reVerbo} para começar de novo, ou espere sair ${t.unidade} novo.`;
}

// O capítulo volta para ANTES do primeiro: `primeiroCapitulo - 1`, ou 0.
export function reler(
  obra: ObraDeLeitura,
  quando: string | Date
): { chapter: number; status: "lendo"; releituras: string[] } {
  const inicio = Number(obra.primeiroCapitulo);
  return {
    chapter: inicio > 0 ? inicio - 1 : 0,
    status: "lendo",
    releituras: [...datasDeReleitura(obra), carimbo(quando)].slice(-LIMITE_DE_DATAS),
  };
}

// ---------- quando a 1ª leitura começou ----------
// O MENOR instante que se conhece da obra. O registro (`created_at`) vale
// quando nada o contradiz; se uma releitura, um término ou uma leitura é
// anterior a ele (backup restaurado, obra criada offline), a data é só um
// teto, e `exato` é falso — a tela diz "começou antes de".
export type LeituraComData = { created_at?: string | null };

const instante = (v: unknown): number | null => {
  if (!v) return null;
  const t = new Date(v as string).getTime();
  return Number.isNaN(t) ? null : t;
};

export function inicioDaPrimeira(
  obra: ObraDeLeitura,
  leituras: readonly LeituraComData[] = []
): { quando: string; exato: boolean } | null {
  const registro = instante(obra.criadaEm);
  const anteriores: number[] = [];
  for (const d of [...datasDeReleitura(obra), ...datasDeFim(obra)]) {
    const t = instante(d);
    if (t !== null) anteriores.push(t);
  }
  for (const l of leituras) {
    const t = instante(l?.created_at);
    if (t !== null) anteriores.push(t);
  }
  const menorEvento = anteriores.length ? Math.min(...anteriores) : null;
  if (registro === null && menorEvento === null) return null;
  if (registro !== null && (menorEvento === null || registro <= menorEvento)) {
    return { quando: new Date(registro).toISOString(), exato: true };
  }
  return { quando: new Date(menorEvento as number).toISOString(), exato: false };
}

export type LinhaDeLeitura = {
  n: number;
  rotulo: string;
  quando: string | null;
  exato: boolean;
  terminou: string | null;
};

// Uma linha por leitura, da mais recente para a mais antiga. "3ª leitura"
// num dorama está errado: o substantivo vem do tipo ("3ª vez").
export function linhasDeLeitura(
  obra: ObraDeLeitura,
  leituras: readonly LeituraComData[] = []
): LinhaDeLeitura[] {
  const fins = datasDeFim(obra);
  const inicio = inicioDaPrimeira(obra, leituras);
  const fimDe = (n: number) => fins[n - 1] || null;
  const nome = tipoDe(obra).reNome;
  const linhas: LinhaDeLeitura[] = datasDeReleitura(obra)
    .map((quando, i) => ({
      n: i + 2,
      rotulo: `${ordinal(i + 2)} ${nome}`,
      quando,
      exato: true,
      terminou: fimDe(i + 2),
    }))
    .reverse();
  linhas.push({
    n: 1,
    rotulo: `1ª ${nome}`,
    terminou: fimDe(1),
    quando: inicio ? inicio.quando : null,
    exato: inicio ? inicio.exato : true,
  });
  return linhas;
}

// ---------- as releituras de um grupo de obras (o cartão do acervo) ----------
// Quantas vezes, somando todas, e em quantas obras: "Releu 3 obras · 6
// vezes" no Perfil (Passo 16e, ADR 0060). A mais relida vem em seguida,
// para o cartão ter o que mostrar além do número; o desempate é o nome.
export function totaisDeReleitura(obras: readonly ObraDeLeitura[] | null | undefined) {
  let vezes = 0;
  let quantas = 0;
  for (const o of Array.isArray(obras) ? obras : []) {
    const n = vezesRelida(o);
    if (n > 0) {
      vezes += n;
      quantas++;
    }
  }
  return { vezes, obras: quantas };
}

export function maisRelidas<T extends ObraDeLeitura>(
  obras: readonly T[] | null | undefined,
  limite = 3
): { obra: T; vezes: number }[] {
  return (Array.isArray(obras) ? obras : [])
    .map((o) => ({ obra: o, vezes: vezesRelida(o) }))
    .filter((x) => x.vezes > 0)
    .sort(
      (a, b) =>
        b.vezes - a.vezes || String(a.obra.name || "").localeCompare(String(b.obra.name || ""))
    )
    .slice(0, limite);
}
