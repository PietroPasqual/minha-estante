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

// ---------- o mapa de calor dos seis meses (Passo 12a, ADR 0037) ----------
// Um valor por dia nos últimos N dias, com o nível de 0 a 4 calculado
// sobre o próprio histórico da pessoa: os quartis dos dias em que ela leu.
// Quem lê 2 por dia e quem lê 40 veem o mesmo mapa cheio nos dias bons.
export type DiaDoMapa = { dia: string; total: number; nivel: number };

export function mapaDeCalor(
  leituras: readonly Leitura[] | null | undefined,
  dias = 182,
  hoje: string = diaLocal()
): DiaDoMapa[] {
  const porDia: Record<string, number> = {};
  for (const l of leituras ?? []) {
    const n = Number(l.delta);
    if (n > 0) {
      const d = soData(l.created_at);
      porDia[d] = (porDia[d] ?? 0) + n;
    }
  }

  const saida: DiaDoMapa[] = [];
  for (let i = dias - 1; i >= 0; i -= 1) {
    const chave = somarDias(hoje, -i);
    saida.push({ dia: chave, total: porDia[chave] ?? 0, nivel: 0 });
  }

  const totais = saida
    .map((x) => x.total)
    .filter((n) => n > 0)
    .sort((a, b) => a - b);
  if (totais.length) {
    const p = (f: number) =>
      totais[Math.min(totais.length - 1, Math.floor(totais.length * f))] as number;
    const [a, b, c] = [p(0.25), p(0.5), p(0.75)];
    for (const x of saida) {
      if (x.total === 0) x.nivel = 0;
      else if (x.total <= a) x.nivel = 1;
      else if (x.total <= b) x.nivel = 2;
      else if (x.total <= c) x.nivel = 3;
      else x.nivel = 4;
    }
  }
  return saida;
}

// ---------- as últimas oito semanas ----------
// O `leiturasPorSemana` da web (`services/statsService.js`), sem o banco: as
// leituras dos últimos 182 dias já estão no aparelho, inclusive as que ainda
// não subiram. A semana começa na segunda à meia-noite LOCAL.
//
// Ao contrário do mapa e dos meses, aqui o `−` CONTA: o gráfico é o saldo da
// semana, como na web — corrigir um engano tira da semana o que foi posto
// nela. Saldo negativo vira zero, e o resto arredonda para um décimo.
const SEMANA_MS = 7 * 86_400_000;

export function inicioSemana(d: Date | string | number): Date {
  const x = new Date(d);
  const dia = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - dia);
  x.setHours(0, 0, 0, 0);
  return x;
}

export type Semanas = { inicios: number[]; valores: number[] };

export function porSemana(
  leituras: readonly Leitura[] | null | undefined,
  agora: Date = new Date()
): Semanas {
  const atual = inicioSemana(agora).getTime();
  const inicios = Array.from({ length: 8 }, (_, i) => atual - (7 - i) * SEMANA_MS);
  const valores = new Array<number>(8).fill(0);
  const primeiro = inicios[0] as number;
  // A web pede ao banco só o que vem depois da primeira segunda; aqui o
  // índice faz o mesmo corte: leitura anterior cai em semana negativa.
  for (const l of leituras ?? []) {
    const i = Math.floor((inicioSemana(new Date(l.created_at)).getTime() - primeiro) / SEMANA_MS);
    if (i >= 0 && i < 8) valores[i] = (valores[i] as number) + Number(l.delta);
  }
  return { inicios, valores: valores.map((v) => Math.max(0, Math.round(v * 10) / 10)) };
}
