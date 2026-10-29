import { BALDE_DO_TIPO, xpDe } from "./nivel";
import { HORA_DA_VIRADA, semanaAtual } from "./meta";
import { ler, escrever } from "./armazenamento";

// ---------- a meta contada em XP ----------
// Contada em unidades cruas, a meta deixava um filme de 120 minutos
// bater sozinho uma meta de 30 — o minuto vale tanto quanto o capítulo.
// Em XP, a régua é a do nível (lib/nivel.js): 1 cap = 1 XP, 1 ep = 2,
// 20 pág = 1, 12 min = 1. Quem só lê mangá vê o mesmo número nos dois
// modos.
//
// A conta sai das LEITURAS da semana (a loja guarda seis meses delas, de
// todos os aparelhos da conta) e não do contador local da meta: assim o
// modo pode ser trocado a qualquer momento, sem migrar nada, e o número
// é o mesmo em qualquer aparelho.
const CHAVE_MODO = "meta:modo";

export const modoDaMeta = () => (ler(CHAVE_MODO) === "xp" ? "xp" : "unidades");
export const definirModoDaMeta = (modo) => escrever(CHAVE_MODO, modo === "xp" ? "xp" : "unidades");

// Segunda-feira à 1h, a mesma virada da meta (`HORA_DA_VIRADA`).
export function inicioDaSemana(agora = new Date()) {
  const [a, m, d] = semanaAtual(agora).split("-").map(Number);
  return new Date(a, m - 1, d, HORA_DA_VIRADA, 0, 0, 0);
}

export function xpDaSemana(leituras, obras, agora = new Date()) {
  const desde = inicioDaSemana(agora).getTime();
  const tipoDa = new Map((obras || []).map((o) => [o.id, o.tipo || "manga"]));
  const totais = { capitulos: 0, episodios: 0, paginas: 0, minutos: 0 };
  for (const l of leituras || []) {
    const delta = Number(l.delta) || 0;
    if (delta <= 0 || new Date(l.created_at).getTime() < desde) continue;
    totais[BALDE_DO_TIPO[tipoDa.get(l.obra_id) || "manga"] || "capitulos"] += delta;
  }
  return xpDe(totais);
}
