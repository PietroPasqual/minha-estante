import { diaLocal, somarDias } from "@/nucleo/datas";

// ---------- os últimos progressos, derivados das leituras ----------
// A Pilha mostra o que andou por último: "Berserk +3 cap. · hoje". Não há
// tabela de progresso: a mesma linha que a meta da semana e a sequência
// contam (ADR 0010) já diz qual obra, quanto e quando.
//
// Agrupa por obra e por DIA local — dez toques de +1 numa noite são um
// progresso de +10, e não dez linhas. As correções (−1, que só existem no
// aparelho) entram na soma; um grupo que soma zero ou menos não é
// progresso, e não aparece.
export type LeituraComObra = { obraId: string; delta: number; createdAt: string };

export type Progresso = { obraId: string; dia: string; delta: number; ultimo: string };

export function ultimosProgressos(leituras: readonly LeituraComObra[], limite = 5): Progresso[] {
  const grupos = new Map<string, Progresso>();
  for (const l of leituras) {
    if (!Number.isFinite(l.delta) || Number.isNaN(Date.parse(l.createdAt))) continue;
    const dia = diaLocal(l.createdAt);
    const chave = `${l.obraId}|${dia}`;
    const atual = grupos.get(chave);
    if (atual) {
      atual.delta += l.delta;
      if (Date.parse(l.createdAt) > Date.parse(atual.ultimo)) atual.ultimo = l.createdAt;
    } else {
      grupos.set(chave, { obraId: l.obraId, dia, delta: l.delta, ultimo: l.createdAt });
    }
  }
  return [...grupos.values()]
    .filter((g) => g.delta > 0)
    .sort((a, b) => Date.parse(b.ultimo) - Date.parse(a.ultimo))
    .slice(0, limite);
}

// "hoje", "ontem" ou a data curta. No relógio LOCAL, como a sequência: um
// +1 às 23h de ontem é "ontem" para quem lê, e não "hoje" no UTC.
export function rotuloDoDia(dia: string, agora: number | Date = new Date()): string {
  const hoje = diaLocal(agora);
  if (dia === hoje) return "hoje";
  if (dia === somarDias(hoje, -1)) return "ontem";
  const [, mes, d] = dia.split("-");
  return `${d}/${mes}`;
}
