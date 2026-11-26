import { diaLocal } from "@/nucleo/datas";
import {
  datasDeFim,
  datasDeReleitura,
  inicioDaPrimeira,
  ordinal,
  type ObraDeLeitura,
} from "@/nucleo/releitura";
import { tipoDe } from "@/nucleo/tipos";

// ---------- o diário de leitura ----------
// Porte de `lib/diario.js` da web (Passo 16e, ADR 0060), conferido contra o
// que ela responde (vetores/vitrine.json). Mudou lá? Regenere o vetor.
//
// A pergunta que atravessa a estante e o histórico de cada obra: o que eu
// andei lendo? Começos e términos de todas as obras, do mais recente para
// o mais antigo, por mês. Sai tudo das obras do aparelho:
//   começou     `inicioDaPrimeira`, que concilia o registro com as datas
//               que o contradizem
//   recomeçou   `releituras[i]`
//   terminou    `finalizacoes[i]`
// Nenhum evento é inventado: o que o banco não sabe não vira linha.

// prettier-ignore
const MESES = [
  "janeiro", "fevereiro", "março",    "abril",   "maio",     "junho",
  "julho",   "agosto",    "setembro", "outubro", "novembro", "dezembro",
];

export function nomeDoMes(chave: string): string {
  const [ano, mes] = String(chave).split("-");
  const nome = MESES[Number(mes) - 1];
  return nome ? `${nome} de ${ano}` : String(chave);
}

const instante = (iso: string): number | null => {
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? null : t;
};

export type ObraDoDiario = ObraDeLeitura & { id: string };

export type EventoDoDiario<T extends ObraDoDiario> = {
  tipo: "comecou" | "recomecou" | "terminou";
  obra: T;
  n: number;
  quando: string;
  t: number;
  exato: boolean;
};

// Quem está na Fila (ou dropou) sem ter passado do primeiro capítulo, sem
// término e sem releitura não começou: adicionar quarenta obras numa tarde
// não pode encher o diário de quarenta "começou a ler".
function nuncaComecou(obra: ObraDoDiario): boolean {
  if (obra.status !== "comecar" && obra.status !== "dropado") return false;
  if (datasDeFim(obra).length || datasDeReleitura(obra).length) return false;
  const primeiro = Number(obra.primeiroCapitulo);
  const base = primeiro > 0 ? primeiro - 1 : 0;
  return !(Number(obra.chapter) > base);
}

// A ordem dos fatos DENTRO de uma obra, que nenhum relógio contradiz:
// começou → terminou → recomeçou (2ª) → terminou (2ª) → …
function ordemNaObra(ev: { tipo: string; n: number }): number {
  if (ev.tipo === "comecou") return 0;
  if (ev.tipo === "terminou") return 2 * ev.n - 1;
  return 2 * ev.n - 2;
}

export function eventosDoDiario<T extends ObraDoDiario>(
  obras: readonly (T | null | undefined)[] | null | undefined
): EventoDoDiario<T>[] {
  const eventos: EventoDoDiario<T>[] = [];
  for (const obra of Array.isArray(obras) ? obras : []) {
    if (!obra) continue;
    if (!nuncaComecou(obra)) {
      const inicio = inicioDaPrimeira(obra);
      const t = inicio ? instante(inicio.quando) : null;
      if (inicio && t !== null) {
        eventos.push({
          tipo: "comecou",
          obra,
          n: 1,
          quando: inicio.quando,
          t,
          exato: inicio.exato,
        });
      }
    }
    datasDeReleitura(obra).forEach((quando, i) => {
      const t = instante(quando);
      if (t !== null) eventos.push({ tipo: "recomecou", obra, n: i + 2, quando, t, exato: true });
    });
    datasDeFim(obra).forEach((quando, i) => {
      const t = instante(quando);
      if (t !== null) eventos.push({ tipo: "terminou", obra, n: i + 1, quando, t, exato: true });
    });
  }
  // Do mais recente para o mais antigo; na mesma obra, a ordem dos fatos;
  // entre obras empatadas, o nome — para a lista não trocar de ordem
  // entre dois carregamentos.
  eventos.sort(
    (a, b) =>
      b.t - a.t ||
      (a.obra.id === b.obra.id ? ordemNaObra(b) - ordemNaObra(a) : 0) ||
      String(a.obra.name).localeCompare(String(b.obra.name))
  );
  return eventos;
}

// O que vem ANTES do nome da obra na linha. "de" entra quando a frase
// termina em substantivo ("terminou a 2ª leitura de Berserk").
export function fraseDoEvento(ev: { tipo: string; n: number; obra: { tipo?: string | null } }) {
  const t = tipoDe(ev.obra);
  if (ev.tipo === "terminou") {
    return ev.n > 1 ? `terminou a ${ordinal(ev.n)} ${t.reNome} de` : "terminou";
  }
  if (ev.tipo === "recomecou") return `começou a ${ordinal(ev.n)} ${t.reNome} de`;
  return `começou a ${t.infinitivo}`;
}

// O título descreve o diário inteiro: "lendo", "vendo" ou os dois.
export function tituloDoDiario(
  eventos: readonly { obra: { tipo?: string | null } | null }[] | null | undefined
): string {
  let le = false;
  let ve = false;
  for (const ev of eventos ?? []) {
    if (tipoDe(ev?.obra).infinitivo === "ler") le = true;
    else ve = true;
  }
  if (le && ve) return "O que você andou lendo e vendo";
  if (ve) return "O que você andou vendo";
  return "O que você andou lendo";
}

export type MesDoDiario<T extends ObraDoDiario> = {
  mes: string;
  label: string;
  eventos: EventoDoDiario<T>[];
};

// O mês é o do relógio de quem usa, e não o de UTC: um término às 22h de
// 31 de julho no Brasil é julho.
export function diarioPorMes<T extends ObraDoDiario>(
  obras: readonly (T | null | undefined)[] | null | undefined,
  limiteDeMeses = 0
): MesDoDiario<T>[] {
  const meses: MesDoDiario<T>[] = [];
  let atual: MesDoDiario<T> | null = null;
  for (const ev of eventosDoDiario(obras)) {
    const chave = diaLocal(ev.quando).slice(0, 7);
    if (!atual || atual.mes !== chave) {
      if (limiteDeMeses > 0 && meses.length >= limiteDeMeses) break;
      atual = { mes: chave, label: nomeDoMes(chave), eventos: [] };
      meses.push(atual);
    }
    atual.eventos.push(ev);
  }
  return meses;
}

// "3 começos · 2 terminadas": a forma de um mês, na rolagem.
export function resumoDoMes(eventos: readonly { tipo: string }[] | null | undefined): string {
  const conta: Record<string, number> = { comecou: 0, recomecou: 0, terminou: 0 };
  for (const ev of eventos ?? []) conta[ev.tipo] = (conta[ev.tipo] ?? 0) + 1;
  const partes: string[] = [];
  const comecos = (conta.comecou ?? 0) + (conta.recomecou ?? 0);
  if (comecos) partes.push(`${comecos} ${comecos === 1 ? "começo" : "começos"}`);
  const fins = conta.terminou ?? 0;
  if (fins) partes.push(`${fins} terminada${fins === 1 ? "" : "s"}`);
  return partes.join(" · ");
}
