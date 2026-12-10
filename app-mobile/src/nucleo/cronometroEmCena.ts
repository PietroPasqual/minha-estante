import type { EstadoDaSessao, Timer } from "@/nucleo/sessaoLeitura";

// ---------- qual cronômetro ocupa o cartão ----------
// Porte de `timerEmCena` (app-react/src/features/sessao/derivados.js),
// conferido por vetor (vetores/cronometro-em-cena.json, ADR 0085).
//
// A sessão tem dois cronômetros independentes — o limite de leitura (o
// Foco) e o de pausa —, mas a tela mostra UM cartão `[ Foco | Pausa ]`.
// Quem ocupa o cartão: no intervalo, a pausa que corre (ou está parada);
// fora dele, o foco ativo, e depois a pausa ativa. Sem nenhum ativo, o que
// terminou por último, para o cartão oferecer o passo seguinte ("Fazer
// pausa de 5 min"). Cancelado e inativo não entram em cena.
export type CronometroEmCena = {
  modo: "foco" | "pausa";
  timer: Timer;
  terminou?: true;
};

type SessaoEmCena = {
  estado: EstadoDaSessao;
  limiteLeitura: Timer;
  cronometroPausa: Timer;
};

// A sessão validada sempre traz os dois cronômetros (`validarSessaoLeitura`
// troca o estragado por um inativo): aqui não há cronômetro nulo.
const ativo = (timer: Timer): boolean =>
  timer.estado === "em_andamento" || timer.estado === "pausado";

export function cronometroEmCena(sessao: SessaoEmCena): CronometroEmCena | null {
  const { limiteLeitura: foco, cronometroPausa: pausa } = sessao;
  if (sessao.estado === "intervalo" && ativo(pausa)) return { modo: "pausa", timer: pausa };
  if (ativo(foco)) return { modo: "foco", timer: foco };
  if (ativo(pausa)) return { modo: "pausa", timer: pausa };
  const terminouFoco = foco.estado === "finalizado";
  const terminouPausa = pausa.estado === "finalizado";
  if (terminouFoco && terminouPausa) {
    return (Number(pausa.endsAt) || 0) > (Number(foco.endsAt) || 0)
      ? { modo: "pausa", timer: pausa, terminou: true }
      : { modo: "foco", timer: foco, terminou: true };
  }
  if (terminouFoco) return { modo: "foco", timer: foco, terminou: true };
  if (terminouPausa) return { modo: "pausa", timer: pausa, terminou: true };
  return null;
}
