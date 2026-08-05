// ---------- O dia em que a pessoa está ----------
// `new Date().toISOString().slice(0, 10)` devolve o dia em UTC, e o app
// era todo escrito assim. Quem lê no Brasil (UTC-3) e abre o app às 22h
// já está no "amanhã" segundo essa conta — e o app usa esse dia para
// três coisas que a pessoa vê:
//
//   sequência 🔥   ler às 20h de um dia e às 22h do seguinte virava um
//                  buraco (5 e 7 de agosto em UTC), e a sequência
//                  quebrava sem motivo;
//   mapa de calor  capítulo lido à noite pintava o quadradinho errado;
//   meta semanal   PIOR de todas: `semanaAtual()` achava a segunda-feira
//                  em horário LOCAL e depois formatava em UTC. Entre 21h
//                  e meia-noite a chave mudava, a meta zerava na tela, e
//                  o que fosse lido nesse intervalo era gravado numa
//                  chave que sumia na manhã seguinte.
//
// Aqui o dia é sempre o do relógio de quem está usando.

const dois = (n) => String(n).padStart(2, "0");

export function diaLocal(quando = new Date()) {
  const d = quando instanceof Date ? quando : new Date(quando);
  // Data impossível de ler (linha estranha, backup antigo): devolve os
  // dez primeiros caracteres, que é o que o app fazia antes. Melhor um
  // palpite do que "NaN-aN-aN" na tela.
  if (isNaN(d.getTime())) return String(quando).slice(0, 10);
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

// Soma (ou subtrai) dias de uma chave "AAAA-MM-DD".
//
// A conta é ancorada ao MEIO-DIA de propósito: somar 24h em cima da
// meia-noite erra na virada do horário de verão, quando o dia tem 23 ou
// 25 horas. Ao meio-dia sobra folga dos dois lados.
export function somarDias(dia, n) {
  const [ano, mes, d] = String(dia).split("-").map(Number);
  const base = new Date(ano, (mes || 1) - 1, d || 1, 12, 0, 0);
  if (isNaN(base.getTime())) return dia;
  base.setDate(base.getDate() + n);
  return diaLocal(base);
}

// A segunda-feira da semana de um dia — a semana do app começa na
// segunda.
export function segundaDaSemana(quando = new Date()) {
  const d = quando instanceof Date ? new Date(quando) : new Date(quando);
  if (isNaN(d.getTime())) return diaLocal();
  const dia = (d.getDay() + 6) % 7;      // 0 = segunda
  d.setDate(d.getDate() - dia);
  return diaLocal(d);
}
