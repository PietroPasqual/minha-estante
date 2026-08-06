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

// ---------- Os mesmos seis meses, em colunas ----------
// O mapa de calor responde "com que CONSTÂNCIA eu li" — e é bom nisso.
// É péssimo na outra pergunta: 182 quadradinhos em quatro tons não
// deixam comparar março com junho, porque a partir do nível 4 tudo tem
// exatamente a mesma cor. Uma coluna com altura proporcional responde
// "QUANTO eu li" e sai da mesma base (`leituras`), então as duas vistas
// se alternam no mesmo lugar em vez de se empilharem.
//
// Mês sem leitura entra com zero, de propósito. `historico.porMes` omite
// os meses vazios, o que serve para uma obra ("li em jan e em jul") mas
// mentiria aqui: um gráfico de seis meses com quatro colunas esconde
// justamente o buraco que a pessoa quer ver.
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
];

export function porMesDeLeitura(leituras, meses = 6, hoje = diaLocal()) {
  const totais = {};
  const diasDoMes = {};
  (leituras || []).forEach((l) => {
    const n = Number(l.delta);
    if (!(n > 0)) return;
    const dia = soData(l.created_at);
    const chave = dia.slice(0, 7); // "2026-03"
    totais[chave] = (totais[chave] || 0) + n;
    (diasDoMes[chave] || (diasDoMes[chave] = new Set())).add(dia);
  });

  const [ano, mes] = hoje.split("-").map(Number);
  const saida = [];
  for (let i = meses - 1; i >= 0; i--) {
    // Conta em (ano, mês) inteiros e não em Date: `setMonth(m - 1)` em
    // 31 de março cai em 3 de março, porque fevereiro não tem dia 31.
    const desloc = mes - 1 - i;
    const a = ano + Math.floor(desloc / 12);
    const m = ((desloc % 12) + 12) % 12;
    const chave = `${a}-${String(m + 1).padStart(2, "0")}`;
    saida.push({
      mes: chave,
      label: NOMES_MES[m],
      ano: a,
      total: totais[chave] || 0,
      // quantos dias daquele mês tiveram leitura — é o que separa "li
      // 300 capítulos numa virada de noite" de "li todo dia"
      dias: diasDoMes[chave] ? diasDoMes[chave].size : 0,
      atual: i === 0,
    });
  }
  return saida;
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
