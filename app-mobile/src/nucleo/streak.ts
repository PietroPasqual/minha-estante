import { diaLocal, somarDias } from "@/nucleo/datas";

export type Leitura = { delta: number; created_at: string };

const soData = (iso: string): string => diaLocal(iso);

// Só incremento conta. Corrigir um engano com um `−` não pode inventar um
// dia na sequência.
export function diasComLeitura(leituras: readonly Leitura[] | null | undefined): Set<string> {
  const dias = new Set<string>();
  for (const l of leituras ?? []) {
    if (Number(l.delta) > 0) dias.add(soData(l.created_at));
  }
  return dias;
}

// Ler ontem e ainda não hoje mantém a sequência viva — o dia de hoje ainda
// está de pé —, por isso a contagem pode começar em ontem.
export function calcularStreak(
  leituras: readonly Leitura[] | null | undefined,
  hoje: string = diaLocal()
): { atual: number; hojeLido: boolean } {
  const dias = diasComLeitura(leituras);
  if (dias.size === 0) return { atual: 0, hojeLido: false };

  const ontem = somarDias(hoje, -1);
  const hojeLido = dias.has(hoje);
  let cursor = hojeLido ? hoje : dias.has(ontem) ? ontem : null;
  if (cursor === null) return { atual: 0, hojeLido: false };

  let atual = 0;
  while (dias.has(cursor)) {
    atual += 1;
    cursor = somarDias(cursor, -1);
  }
  return { atual, hojeLido };
}

export function melhorStreak(leituras: readonly Leitura[] | null | undefined): number {
  const dias = [...diasComLeitura(leituras)].sort();
  if (dias.length === 0) return 0;

  let melhor = 1;
  let corrente = 1;
  for (let i = 1; i < dias.length; i += 1) {
    if (dias[i] === somarDias(dias[i - 1] as string, 1)) corrente += 1;
    else corrente = 1;
    if (corrente > melhor) melhor = corrente;
  }
  return melhor;
}

const NOMES_MES = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
] as const;

export type Mes = {
  mes: string;
  label: string;
  ano: number;
  total: number;
  dias: number;
  atual: boolean;
};

// Mês sem leitura entra com zero, de propósito: um gráfico de seis meses
// com quatro colunas esconde justamente o buraco que a pessoa quer ver.
//
// A conta é em (ano, mês) inteiros e não em Date: `setMonth(m - 1)` em 31
// de março cai em 3 de março, porque fevereiro não tem dia 31.
export function porMesDeLeitura(
  leituras: readonly Leitura[] | null | undefined,
  meses = 6,
  hoje: string = diaLocal()
): Mes[] {
  const totais: Record<string, number> = {};
  const diasDoMes: Record<string, Set<string>> = {};
  for (const l of leituras ?? []) {
    const n = Number(l.delta);
    if (!(n > 0)) continue;
    const dia = soData(l.created_at);
    const chave = dia.slice(0, 7);
    totais[chave] = (totais[chave] ?? 0) + n;
    (diasDoMes[chave] ??= new Set()).add(dia);
  }

  const [ano, mes] = hoje.split("-").map(Number);
  const saida: Mes[] = [];
  for (let i = meses - 1; i >= 0; i -= 1) {
    const desloc = (mes ?? 1) - 1 - i;
    const a = (ano ?? 0) + Math.floor(desloc / 12);
    const m = ((desloc % 12) + 12) % 12;
    const chave = `${a}-${String(m + 1).padStart(2, "0")}`;
    saida.push({
      mes: chave,
      label: NOMES_MES[m] as string,
      ano: a,
      total: totais[chave] ?? 0,
      dias: diasDoMes[chave]?.size ?? 0,
      atual: i === 0,
    });
  }
  return saida;
}
