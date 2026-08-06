// ---------- Sequência de leitura (streak) e mapa do ano ----------
// Funções puras sobre a lista de leituras vinda do banco.
// Cada leitura é { delta, created_at }.

import { diaLocal, somarDias } from "./datas";

// O dia é o do relógio de quem está usando, e não o de UTC: ler às 20h
// de um dia e às 22h do seguinte virava um buraco (5 e 7 de agosto),
// e a sequência quebrava sem motivo. Ver lib/datas.js.
const soData = (iso) => diaLocal(iso);

const diaSeguinte = (data) => somarDias(data, 1);

// Conjunto dos dias em que houve leitura (só incrementos contam).
export function diasComLeitura(leituras) {
  const dias = new Set();
  (leituras || []).forEach((l) => {
    if (Number(l.delta) > 0) dias.add(soData(l.created_at));
  });
  return dias;
}

// Sequência de dias seguidos lendo, contando de hoje para trás.
// Ler ontem mas não hoje mantém a sequência viva (você ainda tem o dia
// de hoje para continuar) — por isso a contagem pode começar em ontem.
export function calcularStreak(leituras, hoje = diaLocal()) {
  const dias = diasComLeitura(leituras);
  if (!dias.size) return { atual: 0, hojeLido: false };

  const ontem = somarDias(hoje, -1);

  const hojeLido = dias.has(hoje);
  let cursor = hojeLido ? hoje : dias.has(ontem) ? ontem : null;
  if (!cursor) return { atual: 0, hojeLido: false };

  let atual = 0;
  while (dias.has(cursor)) {
    atual++;
    cursor = somarDias(cursor, -1);
  }
  return { atual, hojeLido };
}

// Maior sequência já alcançada (para comparar com a atual).
export function melhorStreak(leituras) {
  const dias = [...diasComLeitura(leituras)].sort();
  if (!dias.length) return 0;

  let melhor = 1;
  let corrente = 1;
  for (let i = 1; i < dias.length; i++) {
    if (dias[i] === diaSeguinte(dias[i - 1])) corrente++;
    else corrente = 1;
    if (corrente > melhor) melhor = corrente;
  }
  return melhor;
}

// Dados do mapa de calor: um valor por dia nos últimos N dias.
// Devolve [{ dia, total, nivel }] onde nível vai de 0 a 4.
export function mapaDeCalor(leituras, dias = 182, hoje = diaLocal()) {
  const porDia = {};
  (leituras || []).forEach((l) => {
    const n = Number(l.delta);
    if (n > 0) {
      const d = soData(l.created_at);
      porDia[d] = (porDia[d] || 0) + n;
    }
  });

  const saida = [];
  for (let i = dias - 1; i >= 0; i--) {
    const chave = somarDias(hoje, -i);
    saida.push({ dia: chave, total: porDia[chave] || 0, nivel: 0 });
  }

  // níveis por faixa, calculados sobre o próprio histórico da pessoa
  const totais = saida
    .map((x) => x.total)
    .filter((n) => n > 0)
    .sort((a, b) => a - b);
  if (totais.length) {
    const p = (f) => totais[Math.min(totais.length - 1, Math.floor(totais.length * f))];
    const [a, b, c] = [p(0.25), p(0.5), p(0.75)];
    saida.forEach((x) => {
      if (x.total === 0) x.nivel = 0;
      else if (x.total <= a) x.nivel = 1;
      else if (x.total <= b) x.nivel = 2;
      else if (x.total <= c) x.nivel = 3;
      else x.nivel = 4;
    });
  }
  return saida;
}
