// Um episódio que continua uma sessão: o anterior da MESMA obra acabou de
// ser contado, do MESMO streaming. Medido em dez/2026: O Mentalista na
// Netflix, E9 a E12 marcados sozinhos (o título batia no catálogo) e o E13
// pedindo o toque — a Netflix chama o E13 de "O quadro", e o TMDB de
// "Pinte de Vermelho". O app achou pelo "próximo episódio de uma série que
// você está vendo", que é sugestão. Com o E12 contado da Netflix horas
// antes, a sugestão vira certeza e marca sozinha.
//
// Só vale com o número publicado pelo streaming (temporada e episódio,
// ou só o episódio, na Crunchyroll): o palpite pelo título provisório
// (sem número) continua pedindo o toque.

// Uma sessão de verdade: a mesma noite, não a semana. Quanto mais larga a
// janela, maior a chance de outro programa no mesmo número (ver
// src/testes/sessaoNosStreamings.test.ts).
export const JANELA_DA_SESSAO_MS = 12 * 3_600_000;

type VistoDaSessao = {
  streaming: string;
  temporada: number | null;
  episodio: number | null;
  contadoEm: number;
};

type VistoContado = VistoDaSessao & {
  status: string;
  obraIdMarcada: string | null;
};

type AvancoDaSessao = { tipo: string; de?: number; para?: number };

export function continuaUmaSessao(
  v: VistoDaSessao,
  obraId: string,
  avanco: AvancoDaSessao,
  contados: readonly VistoContado[]
): boolean {
  if (v.episodio === null || v.episodio < 2) return false;
  // Só o próximo episódio da obra: nada de pular.
  if (avanco.tipo !== "episodio" || avanco.de === undefined || avanco.para !== avanco.de + 1) {
    return false;
  }
  return contados.some(
    (m) =>
      m.status === "marcado" &&
      m.obraIdMarcada === obraId &&
      m.streaming === v.streaming &&
      m.temporada === v.temporada &&
      m.episodio === v.episodio! - 1 &&
      v.contadoEm >= m.contadoEm &&
      v.contadoEm - m.contadoEm <= JANELA_DA_SESSAO_MS
  );
}
