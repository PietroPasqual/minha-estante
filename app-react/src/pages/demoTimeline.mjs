export const PALCO_L = 1080;
export const PALCO_A = 1350;
export const ATOS = Object.freeze({
  pretoAte: 4.7,
  pilha: [4.7, 6.4],
  grade: [6.4, 8.4],
  pausa: [8.4, 11.6],
  lendo: [11.6, 13.6],
  foco: [13.6, 16.2],
  meta: [16.2, 18.6],
  recuo: [18.6, 19.9],
  fim: 19.9,
  duracao: 27,
});
export const suave = (t) =>
  t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const fatia = (t, [a, b]) => suave((t - a) / (b - a));
export const mistura = (a, b, p) => a + (b - a) * p;
export function ruido(i) {
  const x = Math.sin(i * 127.1) * 43758.5453;
  return x - Math.floor(x);
}
const numero = (n, reserva = 0) =>
  n !== null && n !== "" && Number.isFinite(Number(n)) ? Number(n) : reserva;
export function normalizarObras(obras = []) {
  const ids = new Set();
  return obras.map((o) => {
    if (o.id == null || ids.has(o.id)) throw new Error("Cada obra precisa de um id único.");
    ids.add(o.id);
    return {
      ...o,
      original: { ...(o.original || o) },
      nome: o.nome ?? o.name ?? "",
      capa: o.capa ?? o.cover_url ?? "",
      status: o.status === "em_pausa" ? "em-pausa" : o.status,
      capituloAtual: Math.max(0, numero(o.capituloAtual ?? o.chapter)),
      capituloTotal: numero(o.capituloTotal ?? o.last_chapter, null),
    };
  });
}
export function grade(indice, total) {
  if (total < 1) return { x: 0, y: 0, l: 0, a: 0 };
  const cols = total > 30 ? Math.ceil(Math.sqrt(total * 1.42)) : total > 8 ? 4 : Math.min(3, total);
  const vao = cols > 4 ? 14 : 22,
    linhas = Math.ceil(total / cols);
  const l = Math.min((952 - vao * (cols - 1)) / cols, (930 - vao * (linhas - 1)) / (linhas * 1.72));
  const a = l * 1.72,
    largura = cols * l + (cols - 1) * vao,
    altura = linhas * a + (linhas - 1) * vao;
  return {
    x: (PALCO_L - largura) / 2 + (indice % cols) * (l + vao),
    y: 170 + (930 - altura) / 2 + Math.floor(indice / cols) * (a + vao),
    l,
    a,
  };
}
export function progressoVisual(obra, t, metaInicial, metaTotal, simular = true) {
  const atual = obra?.capituloAtual ?? 0,
    total = obra?.capituloTotal;
  const pode = !!obra && (total == null || atual < total);
  const delta = simular && pode && t >= 15 ? 1 : 0;
  const capitulo = total == null ? atual + delta : Math.min(total, atual + delta);
  const meta = Math.max(0, numero(metaInicial)) + (delta && t >= 16.9 ? capitulo - atual : 0);
  const alvo = Math.max(0, numero(metaTotal));
  return { capitulo, meta, pct: alvo > 0 ? Math.max(0, Math.min(100, (meta / alvo) * 100)) : 0 };
}
