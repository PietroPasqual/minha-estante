// ---------- o dia é o do relógio de quem está lendo ----------
// `toISOString().slice(0, 10)` devolve o dia em UTC. Quem lê no Brasil e
// abre o app às 22h já está no "amanhã" por essa conta, e o app usa o dia
// para três coisas que a pessoa vê: a sequência (ler às 20h e às 22h do dia
// seguinte virava um buraco), o mapa de calor (capítulo da noite pintava o
// quadradinho errado) e a meta da semana, que zerava na tela entre 21h e a
// meia-noite. A web já pagou por isso; o porte não repete.

const dois = (n: number): string => String(n).padStart(2, "0");

export function diaLocal(quando: Date | string | number = new Date()): string {
  const d = quando instanceof Date ? quando : new Date(quando);
  if (Number.isNaN(d.getTime())) return String(quando).slice(0, 10);
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

// A conta é ancorada ao MEIO-DIA de propósito: somar 24h em cima da
// meia-noite erra na virada do horário de verão, quando o dia tem 23 ou 25
// horas. Ao meio-dia sobra folga dos dois lados.
export function somarDias(dia: string, n: number): string {
  const [ano, mes, d] = String(dia).split("-").map(Number);
  const base = new Date(ano ?? NaN, (mes ?? 1) - 1, d ?? 1, 12, 0, 0);
  if (Number.isNaN(base.getTime())) return dia;
  base.setDate(base.getDate() + n);
  return diaLocal(base);
}

export function segundaDaSemana(quando: Date | string | number = new Date()): string {
  const d = quando instanceof Date ? new Date(quando) : new Date(quando);
  if (Number.isNaN(d.getTime())) return diaLocal();
  const dia = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dia);
  return diaLocal(d);
}
