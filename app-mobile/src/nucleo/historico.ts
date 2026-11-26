import { diaLocal } from "@/nucleo/datas";

export type DiaDeLeitura = { dia: string; total: number };

// ---------- o histórico é por DIA, e não por toque ----------
// Ler 12 capítulos numa tarde vira doze linhas idênticas, e a lista deixa de
// contar a história. Só os dias que somaram para cima entram: a devolução já
// se resolveu dentro do dia dela.
export function agruparPorDia(
  leituras: readonly { delta: number; created_at: string }[]
): DiaDeLeitura[] {
  const porDia = new Map<string, number>();
  for (const l of leituras) {
    const dia = diaLocal(l.created_at);
    porDia.set(dia, (porDia.get(dia) ?? 0) + Number(l.delta));
  }
  return [...porDia.entries()]
    .filter(([, total]) => total > 0)
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([dia, total]) => ({ dia, total }));
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

// O ano só aparece quando é outro: sem isso "30 de dez" numa lista de março
// passa por uma data recente.
export function porExtenso(dia: string, hoje: string = diaLocal()): string {
  if (dia === hoje) return "hoje";
  const [ano, mes, d] = dia.split("-").map(Number);
  const nome = MESES[(mes ?? 1) - 1] ?? "";
  return ano === Number(hoje.slice(0, 4)) ? `${d} de ${nome}` : `${d} de ${nome} de ${ano}`;
}

// ---------- campo vazio apaga o total, e não grava zero ----------
// "0 capítulos no total" é uma obra que não existe. Quem limpa o campo está
// dizendo "não sei o total", que é nulo. A vírgula entra porque é o que o
// teclado numérico brasileiro oferece.
export function interpretarTotal(texto: string): number | null {
  const limpo = texto.trim().replace(",", ".");
  if (limpo === "") return null;
  const n = Number(limpo);
  return Number.isFinite(n) && n > 0 ? n : null;
}
