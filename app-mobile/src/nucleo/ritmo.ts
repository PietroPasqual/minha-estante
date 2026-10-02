import { linhasDeLeitura, type LeituraComData, type ObraDeLeitura } from "@/nucleo/releitura";

// ---------- quanto tempo uma leitura levou (Passo 12a, ADR 0037) ----------
// Porte de `lib/tempo.js`, conferido por vetor. Os pares começo-fim de cada
// leitura vêm de `linhasDeLeitura` (o mesmo do histórico da obra): parear de
// novo aqui seria uma segunda definição de "quando esta leitura começou".
//
// "Dias" são dias INTEIROS decorridos: uma obra lida numa tarde dá 0, e isso
// é resposta de verdade — é a maratona.
const DIA = 86_400_000;

export const MINIMO_DURACOES = 3;

export type ObraComRitmo = ObraDeLeitura & { id: string };

export type Duracao = { n: number; rotulo: string; dias: number; peloMenos: boolean };

const instante = (v: unknown): number | null => {
  if (!v) return null;
  const t = new Date(v as string).getTime();
  return Number.isNaN(t) ? null : t;
};

// Só leitura com as duas pontas. Começo que é TETO ("começou antes de")
// faz da duração um piso: `peloMenos`, e a tela escreve "pelo menos".
export function duracoesDe(
  obra: ObraDeLeitura,
  leituras: readonly LeituraComData[] = []
): Duracao[] {
  const saida: Duracao[] = [];
  for (const linha of linhasDeLeitura(obra, leituras)) {
    const inicio = instante(linha.quando);
    const fim = instante(linha.terminou);
    if (inicio === null || fim === null) continue;
    // Terminar antes de começar não existe (backup restaurado, relógio
    // errado): descartar é melhor que uma duração negativa na mediana.
    if (fim < inicio) continue;
    saida.push({
      n: linha.n,
      rotulo: linha.rotulo,
      dias: Math.floor((fim - inicio) / DIA),
      peloMenos: linha.exato === false,
    });
  }
  return saida.sort((a, b) => a.n - b.n);
}

// Mediana, e não média: uma obra parada dois anos puxaria a média sozinha.
export function medianaDeDias(valores: readonly number[] | null | undefined): number | null {
  const lista = (valores ?? []).filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (!lista.length) return null;
  const meio = Math.floor(lista.length / 2);
  return lista.length % 2
    ? (lista[meio] as number)
    : Math.round(((lista[meio - 1] as number) + (lista[meio] as number)) / 2);
}

export type Registro<O> = Duracao & { obra: O };

export type DuracaoDaEstante<O> = {
  n: number;
  mediana: number | null;
  maisRapida: Registro<O> | null;
  maisLenta: Registro<O> | null;
  pelaMetade: number;
  suficiente: boolean;
};

const nomeDe = (o: { name?: string | null }) => String(o.name ?? "");

// `leiturasPorObra` é opcional e por id: com as linhas de `leituras`, a 1ª
// leitura ganha precisão; sem elas, o resultado continua certo.
//
// O pódio só aceita duração MEDIDA: obra restaurada de backup vira piso de
// 0 dias, e "0 dias na mais rápida" seria dizer "li num dia só" sobre uma
// leitura de começo desconhecido. A mediana conta os pisos, e o
// `pelaMetade` avisa.
export function duracaoDaEstante<O extends ObraComRitmo>(
  obras: readonly O[] | null | undefined,
  leiturasPorObra: Readonly<Record<string, readonly LeituraComData[]>> = {}
): DuracaoDaEstante<O> {
  const registros: Registro<O>[] = [];
  for (const o of obras ?? []) {
    const leituras = (o && leiturasPorObra[o.id]) || [];
    for (const d of duracoesDe(o, leituras)) registros.push({ obra: o, ...d });
  }
  if (!registros.length) {
    return {
      n: 0,
      mediana: null,
      maisRapida: null,
      maisLenta: null,
      pelaMetade: 0,
      suficiente: false,
    };
  }
  const porDias = (a: Registro<O>, b: Registro<O>) =>
    a.dias - b.dias || nomeDe(a.obra).localeCompare(nomeDe(b.obra), "pt-BR");
  const medidos = registros.filter((r) => !r.peloMenos).sort(porDias);
  return {
    n: registros.length,
    mediana: medianaDeDias(registros.map((r) => r.dias)),
    maisRapida: medidos[0] ?? null,
    maisLenta: medidos.length ? (medidos[medidos.length - 1] as Registro<O>) : null,
    pelaMetade: registros.filter((r) => r.peloMenos).length,
    suficiente: registros.length >= MINIMO_DURACOES,
  };
}

export const faltamParaMediana = (n: unknown): number =>
  Math.max(0, MINIMO_DURACOES - (Number(n) || 0));

// ---------- ritmo ----------
// Capítulos por dia de UMA leitura. Duração zero é "no mesmo dia" e não tem
// ritmo (dividir por zero daria Infinity): `mesmoDia` liga e a tela escolhe
// outra frase.
export type Ritmo = { porDia: number | null; mesmoDia: boolean; capitulos: number };

export function ritmoDe(dias: number, capitulos: unknown): Ritmo | null {
  const caps = Number(capitulos);
  if (!Number.isFinite(dias) || dias < 0 || !Number.isFinite(caps) || caps <= 0) return null;
  if (dias === 0) return { porDia: null, mesmoDia: true, capitulos: caps };
  return { porDia: Math.round((caps / dias) * 10) / 10, mesmoDia: false, capitulos: caps };
}

// `chapter` primeiro, o total como reserva: numa obra terminada os dois são
// o total, e a diferença só aparece em dado velho.
const capitulosDe = (obra: ObraDeLeitura): number | null => {
  for (const v of [obra?.chapter, obra?.lastChapter]) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
};

export type Maratona<O> = Ritmo & { obra: O; n: number; dias: number };

// As leituras mais intensas. Quem terminou NO MESMO DIA vem na frente, por
// capítulos (não têm ritmo para comparar, e são justamente as maiores);
// depois, por capítulos por dia; o desempate é o nome. Duração que é piso
// não vira intensidade.
export function maratonas<O extends ObraComRitmo>(
  obras: readonly O[] | null | undefined,
  leiturasPorObra: Readonly<Record<string, readonly LeituraComData[]>> = {},
  limite = 3
): Maratona<O>[] {
  const linhas: Maratona<O>[] = [];
  for (const o of obras ?? []) {
    const caps = capitulosDe(o);
    if (caps === null) continue;
    const leituras = (o && leiturasPorObra[o.id]) || [];
    for (const d of duracoesDe(o, leituras)) {
      if (d.peloMenos) continue;
      const ritmo = ritmoDe(d.dias, caps);
      if (!ritmo) continue;
      linhas.push({ obra: o, n: d.n, dias: d.dias, ...ritmo });
    }
  }
  return linhas
    .sort((a, b) => {
      if (a.mesmoDia !== b.mesmoDia) return a.mesmoDia ? -1 : 1;
      const chave = a.mesmoDia
        ? b.capitulos - a.capitulos
        : (b.porDia as number) - (a.porDia as number);
      return chave || nomeDe(a.obra).localeCompare(nomeDe(b.obra), "pt-BR");
    })
    .slice(0, limite);
}

// "7" não significa nada; "você termina o que começa em cerca de uma
// semana" significa. Sem leitura bastante, nenhuma frase.
export function fraseDeTempo({
  n,
  mediana,
  suficiente,
  pelaMetade,
}: Pick<DuracaoDaEstante<unknown>, "n" | "mediana" | "suficiente" | "pelaMetade">): string | null {
  if (!suficiente || mediana === null) return null;
  const piso = pelaMetade * 2 >= n ? " (boa parte é piso: várias começaram antes do registro)" : "";
  if (mediana === 0) return `Você costuma terminar no mesmo dia em que começa${piso}.`;
  if (mediana === 1) return `Suas ${n} leituras terminadas levaram, na mediana, um dia${piso}.`;
  if (mediana <= 7) return `Você termina o que começa em ${mediana} dias, na mediana${piso}.`;
  if (mediana <= 31) {
    const semanas = Math.round(mediana / 7);
    return `Na mediana, você leva ${semanas} semana${semanas > 1 ? "s" : ""} para terminar uma obra${piso}.`;
  }
  const meses = Math.round(mediana / 30);
  return `Na mediana, uma obra sua leva ${meses} ${meses > 1 ? "meses" : "mês"} até o fim${piso}.`;
}
