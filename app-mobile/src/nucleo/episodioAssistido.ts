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
  // fração da duração a partir da qual um filme (ou vídeo >= 75 min) conta.
  fracaoFilme?: number;
  // fração da duração que precisa ter sido assistida de verdade.
  assistidoMinimo: number;
};

const DURACAO_DE_FILME_LONGO_MS = 75 * 60_000;
const FRACAO_FILME_PADRAO = 0.88;

export const LIMITES_PADRAO: Limites = {
  fracao: 0.8,
  fracaoFilme: FRACAO_FILME_PADRAO,
  assistidoMinimo: 0.25,
};

export type Acompanhado = {
  chave: string;
  posicaoMs: number | null;
  instante: number;
  tocando: boolean;
  assistidoMs: number;
  contado: boolean;
  ultimo: Assistindo;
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
  contadoEm: number;
};

type Identificavel = Pick<
  Assistindo,
  "streaming" | "idNoStreaming" | "filme" | "serie" | "temporada" | "episodio" | "tituloDoEpisodio"
>;

function clampVelocidade(velocidade: number | undefined): number {
  const base =
    Number.isFinite(velocidade) && (velocidade as number) > 0 ? (velocidade as number) : 1;
  return Math.min(2, Math.max(0.5, base));
}

export function fracaoLimiteDe(
  a: Pick<Assistindo, "tipo" | "duracaoMs">,
  limites: Limites = LIMITES_PADRAO
): number {
  const ehFilme =
    a.tipo === "filme" || (a.duracaoMs !== null && a.duracaoMs >= DURACAO_DE_FILME_LONGO_MS);
  return ehFilme ? (limites.fracaoFilme ?? FRACAO_FILME_PADRAO) : limites.fracao;
}

function criarEpisodioVisto(
  a: Assistindo,
  duracaoMs: number,
  assistidoMs: number,
  contadoEm: number
): EpisodioVisto {
  return {
    streaming: a.streaming,
    tipo: a.tipo,
    filme: a.filme,
    serie: a.serie,
    temporada: a.temporada,
    episodio: a.episodio,
    tituloDoEpisodio: a.tituloDoEpisodio,
    idNoStreaming: a.idNoStreaming,
    duracaoMs,
    assistidoMs,
    contadoEm,
  };
}

// O que identifica o episódio dentro do app. O id do streaming, quando há;
// senão, tudo o que ele publicou. Sem nada que identifique, não há chave.
export function chaveDoEpisodio(a: Identificavel): string | null {
  if (a.idNoStreaming) return `${a.streaming}#${a.idNoStreaming}`;
  if (a.filme) return `${a.streaming}|filme|${a.filme}`;
  const partes = [a.serie, a.temporada, a.episodio, a.tituloDoEpisodio];
  if (partes.every((p) => p === null)) return null;
  return `${a.streaming}|${partes.map((p) => p ?? "").join("|")}`;
}

function fecharAnterior(
  anterior: Acompanhado,
  agora: number,
  limites: Limites,
  vistos: EpisodioVisto[]
): void {
  if (
    !anterior.tocando ||
    anterior.contado ||
    anterior.ultimo.duracaoMs === null ||
    anterior.posicaoMs === null ||
    agora <= anterior.instante
  ) {
    return;
  }
  const duracaoMs = anterior.ultimo.duracaoMs;
  const deltaRelogio = agora - anterior.instante;
  const vel = clampVelocidade(anterior.ultimo.velocidade);
  const posicaoProjetada = Math.min(duracaoMs, anterior.posicaoMs + deltaRelogio * vel);
  const assistidoFinal =
    anterior.assistidoMs +
    Math.min(deltaRelogio * vel, Math.max(0, posicaoProjetada - anterior.posicaoMs));
  const fracaoFinal = posicaoProjetada / duracaoMs;
  const limiteFracao = fracaoLimiteDe(anterior.ultimo, limites);
  if (fracaoFinal >= limiteFracao && assistidoFinal >= limites.assistidoMinimo * duracaoMs) {
    vistos.push(criarEpisodioVisto(anterior.ultimo, duracaoMs, assistidoFinal, agora));
  }
}

export type ProgressoSalvo = {
  assistidoMs: number;
  contado: boolean;
};

export function acompanhar(
  antes: Acompanhamento,
  leituras: Assistindo[],
  agora: number,
  limites: Limites = LIMITES_PADRAO,
  memorias?: ReadonlyMap<string, ProgressoSalvo>
): { acompanhamento: Acompanhamento; vistos: EpisodioVisto[] } {
  const depois: Acompanhamento = {};
  const vistos: EpisodioVisto[] = [];
  const fechados = new Set<Streaming>();

  for (const a of leituras) {
    const chave = chaveDoEpisodio(a);
    if (chave === null) continue;

    const anterior = antes[a.streaming];
    if (anterior && anterior.chave !== chave && !fechados.has(a.streaming)) {
      fecharAnterior(anterior, agora, limites, vistos);
      fechados.add(a.streaming);
    }

    const mesmo = anterior?.chave === chave ? anterior : undefined;
    const memoria = !mesmo ? memorias?.get(chave) : undefined;

    let assistidoMs = mesmo?.assistidoMs ?? memoria?.assistidoMs ?? 0;
    if (
      mesmo &&
      mesmo.tocando &&
      a.posicaoMs !== null &&
      mesmo.posicaoMs !== null &&
      agora > mesmo.instante
    ) {
      const andouPosicao = Math.max(0, a.posicaoMs - mesmo.posicaoMs);
      const vel = clampVelocidade(
        a.estado === "tocando" ? a.velocidade : mesmo.ultimo.velocidade || a.velocidade
      );
      assistidoMs += Math.min((agora - mesmo.instante) * vel, andouPosicao);
    }

    let contado = mesmo?.contado ?? memoria?.contado ?? false;
    const limiteFracao = fracaoLimiteDe(a, limites);
    if (
      !contado &&
      a.duracaoMs !== null &&
      a.fracao !== null &&
      a.fracao >= limiteFracao &&
      assistidoMs >= limites.assistidoMinimo * a.duracaoMs
    ) {
      contado = true;
      vistos.push(criarEpisodioVisto(a, a.duracaoMs, assistidoMs, agora));
    }

    depois[a.streaming] = {
      chave,
      posicaoMs: a.posicaoMs,
      instante: agora,
      tocando: a.estado === "tocando",
      assistidoMs,
      contado,
      ultimo: a,
    };
  }

  // Um streaming que sumiu das leituras fechou a sessão: antes de descartar,
  // projeta o último trecho tocando para não perder quem fechou o player no fim.
  for (const [streaming, anterior] of Object.entries(antes) as [Streaming, Acompanhado][]) {
    if (!anterior || depois[streaming] || fechados.has(streaming)) continue;
    fecharAnterior(anterior, agora, limites, vistos);
  }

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
      // Em tempo real: quando está tocando, divide o que falta na mídia pelo
      // ritmo atual (1.25x, 1.5x, 2x); pausado, mostra a 1x.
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
  const limiteMs = Math.round(fracaoLimiteDe(a, limites) * a.duracaoMs);
  const faltaMidiaMs = Math.max(0, limiteMs - (a.posicaoMs ?? 0), necessarioMs - assistidoMs);
  const vel = a.estado === "tocando" ? clampVelocidade(a.velocidade) : 1;
  const faltaMs = Math.round(faltaMidiaMs / vel);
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
