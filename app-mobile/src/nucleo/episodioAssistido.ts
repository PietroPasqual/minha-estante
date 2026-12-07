// ---------- quando um episódio conta como assistido (ADR 0076) ----------
// Recebe leituras sucessivas de `interpretar` e diz quando um episódio
// passou do limite. Puro: quem chama guarda o estado e passa o relógio.
// Não grava nada na estante; só aponta o episódio.
//
// Duas regras:
// - a fração da duração chega ao limite (80% por padrão). Sem duração, o
//   episódio nunca conta: o núcleo não inventa;
// - e houve tempo real assistido (um quarto da duração, por padrão). Pular
//   a barra até o fim não conta; continuar de onde parou conta, porque o
//   tempo que falta ainda é assistido.
//
// O tempo real entre duas leituras é o menor entre o que o relógio andou e
// o que a posição andou. Pausado, a posição não anda; avançando a barra, o
// relógio quase não anda; voltando, a posição anda para trás e soma zero.
// Só soma o intervalo que começou tocando: é a leitura anterior que diz se
// o app estava tocando desde então. Assim o trecho que termina numa pausa
// conta (os apps avisam na pausa), e o que começou pausado não — avançar a
// barra pausado e dar play não vira tempo assistido.

import type { Assistindo, Streaming } from "@/nucleo/assistindo";

export type Limites = {
  // fração da duração a partir da qual o episódio conta.
  fracao: number;
  // fração da duração que precisa ter sido assistida de verdade.
  assistidoMinimo: number;
};

export const LIMITES_PADRAO: Limites = { fracao: 0.8, assistidoMinimo: 0.25 };

type Acompanhado = {
  chave: string;
  posicaoMs: number | null;
  instante: number;
  tocando: boolean;
  assistidoMs: number;
  contado: boolean;
};

// Um por streaming: cada app toca um episódio por vez.
export type Acompanhamento = Partial<Record<Streaming, Acompanhado>>;

export type EpisodioVisto = {
  streaming: Streaming;
  tipo: Assistindo["tipo"];
  filme: string | null;
  serie: string | null;
  temporada: number | null;
  episodio: number | null;
  tituloDoEpisodio: string | null;
  idNoStreaming: string | null;
  duracaoMs: number;
  assistidoMs: number;
};

// O que identifica o episódio dentro do app. O id do streaming, quando há;
// senão, tudo o que ele publicou. Sem nada que identifique, não há chave.
export function chaveDoEpisodio(a: Assistindo): string | null {
  if (a.idNoStreaming) return `${a.streaming}#${a.idNoStreaming}`;
  if (a.filme) return `${a.streaming}|filme|${a.filme}`;
  const partes = [a.serie, a.temporada, a.episodio, a.tituloDoEpisodio];
  if (partes.every((p) => p === null)) return null;
  return `${a.streaming}|${partes.map((p) => p ?? "").join("|")}`;
}

export function acompanhar(
  antes: Acompanhamento,
  leituras: Assistindo[],
  agora: number,
  limites: Limites = LIMITES_PADRAO
): { acompanhamento: Acompanhamento; vistos: EpisodioVisto[] } {
  const depois: Acompanhamento = {};
  const vistos: EpisodioVisto[] = [];

  for (const a of leituras) {
    const chave = chaveDoEpisodio(a);
    if (chave === null) continue;

    const anterior = antes[a.streaming];
    const mesmo = anterior?.chave === chave ? anterior : undefined;

    let assistidoMs = mesmo?.assistidoMs ?? 0;
    if (
      mesmo &&
      mesmo.tocando &&
      a.posicaoMs !== null &&
      mesmo.posicaoMs !== null &&
      agora > mesmo.instante
    ) {
      const andouPosicao = Math.max(0, a.posicaoMs - mesmo.posicaoMs);
      assistidoMs += Math.min(agora - mesmo.instante, andouPosicao);
    }

    let contado = mesmo?.contado ?? false;
    if (
      !contado &&
      a.duracaoMs !== null &&
      a.fracao !== null &&
      a.fracao >= limites.fracao &&
      assistidoMs >= limites.assistidoMinimo * a.duracaoMs
    ) {
      contado = true;
      vistos.push({
        streaming: a.streaming,
        tipo: a.tipo,
        filme: a.filme,
        serie: a.serie,
        temporada: a.temporada,
        episodio: a.episodio,
        tituloDoEpisodio: a.tituloDoEpisodio,
        idNoStreaming: a.idNoStreaming,
        duracaoMs: a.duracaoMs,
        assistidoMs,
      });
    }

    depois[a.streaming] = {
      chave,
      posicaoMs: a.posicaoMs,
      instante: agora,
      tocando: a.estado === "tocando",
      assistidoMs,
      contado,
    };
  }

  // Um streaming que sumiu das leituras fechou a sessão: o acompanhamento
  // dele vai junto, e o mesmo episódio volta do zero se for reaberto.
  return { acompanhamento: depois, vistos };
}

// ---------- para a tela: quanto falta para contar ----------
export type Contagem =
  | { situacao: "sem-duracao" }
  | { situacao: "sem-identificacao" }
  | {
      // "nao-alcanca": o que resta do episódio não basta para o tempo
      // assistido (quem retomou perto do fim).
      situacao: "contado" | "falta" | "nao-alcanca";
      assistidoMs: number;
      necessarioMs: number;
      limiteMs: number;
      // Tocando a 1x, quanto ainda falta para contar: a posição e o tempo
      // assistido andam juntos, então falta o maior dos dois.
      faltaMs: number;
    };

export function contagemDe(
  a: Assistindo,
  acompanhamento: Acompanhamento,
  limites: Limites = LIMITES_PADRAO
): Contagem {
  if (a.duracaoMs === null) return { situacao: "sem-duracao" };
  const chave = chaveDoEpisodio(a);
  if (chave === null) return { situacao: "sem-identificacao" };
  const acompanhado = acompanhamento[a.streaming];
  const mesmo = acompanhado?.chave === chave ? acompanhado : undefined;
  const assistidoMs = mesmo?.assistidoMs ?? 0;
  const necessarioMs = Math.round(limites.assistidoMinimo * a.duracaoMs);
  const limiteMs = Math.round(limites.fracao * a.duracaoMs);
  const faltaMs = Math.max(0, limiteMs - (a.posicaoMs ?? 0), necessarioMs - assistidoMs);
  const restaMs = Math.max(0, a.duracaoMs - (a.posicaoMs ?? 0));
  const situacao = mesmo?.contado
    ? "contado"
    : necessarioMs - assistidoMs > restaMs
      ? "nao-alcanca"
      : "falta";
  return {
    situacao,
    assistidoMs,
    necessarioMs,
    limiteMs,
    faltaMs,
  };
}
