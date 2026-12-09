import { relogioDaSessao } from "@/nucleo/ritmoDaSessao";
import {
  decorridoDaSessao,
  formatarDuracao,
  reconciliarTimer,
  restanteDoTimer,
  type Sessao,
} from "@/nucleo/sessaoLeitura";

// ---------- o que o card da Pilha diz sobre a sessão ----------
// O aceite do Passo 8 é "abrir o app e voltar a ler leva no máximo dois
// toques": a Pilha é a primeira tela, e este card é o toque. Ele só LÊ a
// sessão — reconciliar aqui é para mostrar o estado certo, e não para
// gravar; quem grava é a tela Ler (recursos/sessao/controle.ts).
//
// Qual cronômetro aparece: o que está correndo ou pausado. Durante o
// intervalo é a pausa; fora dele, o limite de leitura. Sem nenhum ativo, o
// card mostra o relógio da sessão ("18:42", o que só corre lendo): a sessão
// não parece parada só porque ninguém ligou um alarme (ADR 0085).
export type ResumoDaSessao = {
  estado: string;
  cronometro: "Leitura" | "Pausa" | null;
  restante: string | null;
  pausado: boolean;
  relogio: string;
  // o relógio só anda lendo: parado, ele aparece apagado
  lendo: boolean;
};

const ESTADOS = { lendo: "Lendo", pausado: "Sessão pausada", intervalo: "Em pausa" } as const;

export function resumoDaSessao(sessao: Sessao, agora: number): ResumoDaSessao {
  const limite = reconciliarTimer(sessao.limiteLeitura, agora);
  const pausa = reconciliarTimer(sessao.cronometroPausa, agora);
  const ativo = (estado: string) => estado === "em_andamento" || estado === "pausado";
  const [rotulo, timer] =
    sessao.estado === "intervalo" && ativo(pausa.estado)
      ? (["Pausa", pausa] as const)
      : ativo(limite.estado)
        ? (["Leitura", limite] as const)
        : ([null, null] as const);
  return {
    estado: ESTADOS[sessao.estado],
    cronometro: rotulo,
    restante: timer ? formatarDuracao(restanteDoTimer(timer, agora)) : null,
    pausado: timer?.estado === "pausado",
    relogio: relogioDaSessao(decorridoDaSessao(sessao, agora)),
    lendo: sessao.estado === "lendo",
  };
}
