// ---------- Histórico e ritmo de leitura por obra ----------
// A tabela `leituras` já guardava obra_id, quantidade e data desde sempre,
// mas nada no app usava isso. Aqui viram sessões, ritmo e previsão.

import { diaLocal } from "./datas";

// dia do relógio de quem usa, não o de UTC — ver lib/datas.js
const soData = (iso) => diaLocal(iso);

const nomeMes = (chave) => {
  const [ano, mes] = chave.split("-");
  const meses = [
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
  return `${meses[Number(mes) - 1]}/${ano.slice(2)}`;
};

// Agrupa as leituras de uma obra por mês: [{ mes, total, label }]
export function porMes(leituras) {
  const mapa = {};
  (leituras || []).forEach((l) => {
    const n = Number(l.delta);
    if (n <= 0) return;
    const chave = soData(l.created_at).slice(0, 7); // "2026-03"
    mapa[chave] = (mapa[chave] || 0) + n;
  });
  return Object.keys(mapa)
    .sort()
    .map((mes) => ({
      mes,
      total: mapa[mes],
      label: nomeMes(mes),
    }));
}

// Junta leituras próximas numa "sessão": dias seguidos de leitura viram
// um período só. Devolve o mais recente primeiro.
export function sessoes(leituras, folgaDias = 2) {
  const dias = {};
  (leituras || []).forEach((l) => {
    const n = Number(l.delta);
    if (n > 0) {
      const d = soData(l.created_at);
      dias[d] = (dias[d] || 0) + n;
    }
  });

  const ordenados = Object.keys(dias).sort();
  if (!ordenados.length) return [];

  const grupos = [];
  let atual = { inicio: ordenados[0], fim: ordenados[0], total: dias[ordenados[0]], dias: 1 };

  for (let i = 1; i < ordenados.length; i++) {
    const anterior = new Date(atual.fim + "T12:00:00Z");
    const agora = new Date(ordenados[i] + "T12:00:00Z");
    const distancia = Math.round((agora - anterior) / 86400000);

    if (distancia <= folgaDias) {
      atual.fim = ordenados[i];
      atual.total += dias[ordenados[i]];
      atual.dias++;
    } else {
      grupos.push(atual);
      atual = { inicio: ordenados[i], fim: ordenados[i], total: dias[ordenados[i]], dias: 1 };
    }
  }
  grupos.push(atual);
  return grupos.reverse();
}

// Ritmo em capítulos por dia, olhando os últimos N dias com atividade.
export function ritmoDe(leituras, janelaDias = 30, hoje = Date.now()) {
  const corte = hoje - janelaDias * 86400000;
  const recentes = (leituras || []).filter(
    (l) => Number(l.delta) > 0 && new Date(l.created_at).getTime() >= corte
  );
  if (!recentes.length) return null;

  const total = recentes.reduce((s, l) => s + Number(l.delta), 0);
  const diasDistintos = new Set(recentes.map((l) => soData(l.created_at))).size;

  return {
    total,
    diasAtivos: diasDistintos,
    porDia: total / janelaDias, // média diluída no período
    porDiaAtivo: total / diasDistintos, // média nos dias em que leu
  };
}

// Previsão de quando termina, com base no ritmo e no que falta.
export function previsaoDe(obra, leituras) {
  if (obra.last_chapter == null) return null;

  const faltam = Number(obra.last_chapter) - Number(obra.chapter || 0);
  if (faltam <= 0) return { faltam: 0, emDia: true };

  const ritmo = ritmoDe(leituras);
  if (!ritmo || ritmo.porDia <= 0) return { faltam, dias: null };

  const dias = Math.ceil(faltam / ritmo.porDia);
  const semanas = Math.round(dias / 7);
  const meses = Math.round(dias / 30);
  return {
    faltam,
    dias,
    texto:
      dias <= 1
        ? "hoje mesmo"
        : dias <= 13
          ? `em ${dias} dias`
          : dias <= 60
            ? `em ${semanas} semanas`
            : meses <= 1
              ? "em cerca de um mês"
              : `em ${meses} meses`,
  };
}
