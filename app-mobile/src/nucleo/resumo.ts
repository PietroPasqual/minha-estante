import { diaLocal } from "@/nucleo/datas";
import { diasParaVirar, semanaAtual } from "@/nucleo/meta";
import { calcularStreak, type Leitura } from "@/nucleo/streak";

// A Pilha é reaberta o tempo todo. Sem espaçamento, cada volta à aba faria
// uma consulta ao servidor por uma história que muda poucas vezes por dia.
export const ESPACAMENTO_DA_RECARGA_MS = 5 * 60_000;

const ultima = new Map<string, number>();

// ---------- o alvo da semana, lembrado (ADR 0085) ----------
// O alvo chega do servidor junto com a recarga da história, que é espaçada
// (acima). O recibo da aba Ler mostra a meta da semana sem pedir outra
// recarga: usa o último alvo que o servidor deu a esta conta. Alvo que não
// é um número positivo não apaga o lembrado — "não sei" não é "zero".
const alvos = new Map<string, number>();

export function lembrarAlvo(userId: string, alvo: unknown): void {
  const n = Number(alvo);
  if (Number.isFinite(n) && n > 0) alvos.set(userId, n);
}

export const alvoLembrado = (userId: string): number | null => alvos.get(userId) ?? null;

export function esquecerRecargas(): void {
  ultima.clear();
  alvos.clear();
}

// Por conta: trocar de conta não herda a espera da outra, pela mesma razão
// que o espaçamento da fila é por conta.
export function valeRecarregar(
  userId: string,
  agora: number,
  espacamento = ESPACAMENTO_DA_RECARGA_MS
): boolean {
  const antes = ultima.get(userId);
  return antes === undefined || agora - antes >= espacamento;
}

export function marcarRecarga(userId: string, agora: number): void {
  ultima.set(userId, agora);
}

export type Resumo = {
  lidos: number;
  semana: string;
  diasParaVirar: number;
  streak: number;
  hojeLido: boolean;
};

// ---------- o número é DERIVADO, e não um contador ----------
// A web guarda um contador semanal separado porque não tem as leituras no
// navegador, e o dono relatou o custo: `+1` seguido de `−1` deixava +1 na
// barra da semana para sempre. Aqui a soma sai das linhas, então não há o
// que sair de sincronia — devolver um capítulo é uma linha a menos na conta.
//
// Uma leitura pertence à semana que `semanaAtual` dá para o CARIMBO dela, e
// não a um recorte por data. É o mesmo cálculo que a web faz na hora de
// gravar — inclusive a virada à 1h, que põe a leitura das 00:30 de segunda
// na semana que está acabando, e não na que começa.
export function resumirSemana(historia: readonly Leitura[], agora = new Date()): Resumo {
  const semana = semanaAtual(agora);
  // ---------- a barra soma TUDO da semana; a sequência, só o que subiu ----------
  // São perguntas diferentes. "Quanto li nesta semana" tem de responder ao
  // `−`: sem isso, colocar e tirar deixa +1 na barra para sempre, que é o
  // defeito que o dono relatou na web. "Em quantos dias seguidos eu li" não
  // pode: corrigir um engano às 23h não inventa um dia de leitura. O piso em
  // zero fecha o caso de uma devolução maior do que o que a semana tem.
  const lidos = historia
    .filter((l) => semanaAtual(new Date(l.created_at)) === semana)
    .reduce((soma, l) => soma + Number(l.delta), 0);
  const { atual, hojeLido } = calcularStreak(historia, diaLocal(agora));
  return {
    lidos: Math.max(0, lidos),
    semana,
    diasParaVirar: diasParaVirar(agora),
    streak: atual,
    hojeLido,
  };
}
