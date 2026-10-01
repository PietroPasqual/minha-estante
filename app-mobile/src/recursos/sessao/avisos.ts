import { AVISO_FIM_DA_LEITURA, AVISO_FIM_DA_PAUSA, type Sessao } from "@/nucleo/sessaoLeitura";

// ---------- o fim do cronômetro, avisado pelo sistema ----------
// Nenhum timer JS roda em segundo plano: com a tela bloqueada ou o app
// morto, quem avisa que o tempo acabou é uma notificação LOCAL que o
// sistema dispara no instante `endsAt`, agendada no momento em que o
// cronômetro começou. Não sai nada do aparelho; não há servidor.
//
// O plano é uma função pura do estado da sessão: a cada mudança, a tela
// pede o plano e a porta o aplica — cancela os dois avisos e agenda de novo
// o que o plano manda. Pausar, cancelar e encerrar viram "plano vazio", e o
// aviso agendado some; +5 min vira o mesmo aviso, mais tarde.
//
// Live Activity (iOS) e a contagem viva na notificação (Android) ficaram
// para depois: exigem extensão nativa e só se julgam num aparelho (ADR 0024).
export const IDS_DOS_AVISOS = ["sessao-leitura", "sessao-pausa"] as const;

export type Aviso = {
  id: (typeof IDS_DOS_AVISOS)[number];
  quando: number;
  titulo: string;
  corpo: string;
};

export function planoDeAvisos(
  sessao: Sessao | null,
  agora: number,
  nomeDaObra: string | null
): Aviso[] {
  if (!sessao) return [];
  const plano: Aviso[] = [];
  const { limiteLeitura: limite, cronometroPausa: pausa } = sessao;
  if (limite.estado === "em_andamento" && limite.endsAt !== null && limite.endsAt > agora) {
    plano.push({
      id: "sessao-leitura",
      quando: limite.endsAt,
      titulo: nomeDaObra ? `Tempo de leitura: ${nomeDaObra}` : "Tempo de leitura",
      corpo: AVISO_FIM_DA_LEITURA,
    });
  }
  if (pausa.estado === "em_andamento" && pausa.endsAt !== null && pausa.endsAt > agora) {
    plano.push({
      id: "sessao-pausa",
      quando: pausa.endsAt,
      titulo: "Pausa",
      corpo: AVISO_FIM_DA_PAUSA,
    });
  }
  return plano;
}

// ---------- a porta ----------
// A tela fala com isto, e não com o `expo-notifications`: é o que deixa a
// dependência trocável (ver o ADR 0024 sobre o Firebase que ela traz) e a
// tela testável sem módulo nativo.
export type PortaDeAvisos = {
  // Pedida no PRIMEIRO cronômetro, e não na abertura do app (prompt,
  // Passo 10). Sem permissão, o cronômetro funciona igual; só não avisa
  // com a tela bloqueada, e a tela diz isso.
  garantirPermissao(): Promise<boolean>;
  aplicar(plano: readonly Aviso[], comSom: boolean): Promise<void>;
};

export const avisosDesligados: PortaDeAvisos = {
  async garantirPermissao() {
    return false;
  },
  async aplicar() {},
};
