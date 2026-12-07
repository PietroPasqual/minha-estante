// ---------- quando um episódio conta como assistido (ADR 0076) ----------
// Recebe leituras sucessivas de `interpretar` e diz quando um episódio
// passou do limite. Puro: quem chama guarda o estado e passa o relógio.
// Não grava nada na estante; só aponta o episódio.
//
// Duas regras:
// - a posição chega ao limite. No episódio, 80% da duração. No filme, quando
//   falta pouco para o fim: o maior entre 8 min e 8% da duração, sem nunca
//   passar de 20% (um curta não conta antes de 80%). Sem duração, nada
//   conta: o núcleo não inventa;
// - e houve tempo real assistido (um quarto da duração, por padrão). Pular
//   a barra até o fim não conta; continuar de onde parou conta, porque o
//   tempo que falta ainda é assistido.
//
// O tempo assistido entre duas leituras é o menor entre o que a posição
// andou e o que o relógio andou vezes a velocidade (a 2x, um minuto de
// relógio são dois de episódio). Pausado, a posição não anda; avançando a barra, o
// relógio quase não anda; voltando, a posição anda para trás e soma zero.
// Só soma o intervalo que começou tocando: é a leitura anterior que diz se
// o app estava tocando desde então. Assim o trecho que termina numa pausa
// conta (os apps avisam na pausa), e o que começou pausado não — avançar a
// barra pausado e dar play não vira tempo assistido.
//
// Quando o app troca de episódio, o anterior ainda ganha o trecho entre a
// última leitura dele e agora, se for curto (até 5 s): é o autoplay que
// pula os créditos. Acima disso não se sabe o que houve. Quando o streaming
// some das leituras (a pessoa fechou), não se projeta nada.

import type { Assistindo, Streaming } from "@/nucleo/assistindo";

export type Limites = {
  // fração da duração a partir da qual o episódio conta.
  fracao: number;
  // fração da duração que precisa ter sido assistida de verdade.
  assistidoMinimo: number;
  // o filme conta quando o que falta cabe no maior entre `restaMs` e
  // `restaFracao`, nunca passando de `restaTeto` da duração.
  filme: { restaMs: number; restaFracao: number; restaTeto: number };
};

export const LIMITES_PADRAO: Limites = {
  fracao: 0.8,
  assistidoMinimo: 0.25,
  filme: { restaMs: 8 * 60_000, restaFracao: 0.08, restaTeto: 0.2 },
};

const TETO_DA_PROJECAO_MS = 5_000;

// A posição a partir da qual conta. Só quem o app diz que é filme usa a
// regra de filme: o do Crunchyroll chega sem tipo e conta como episódio.
export function limiteDePosicao(
  tipo: Assistindo["tipo"],
  duracaoMs: number,
  limites: Limites = LIMITES_PADRAO
): number {
  if (tipo !== "filme") return Math.round(limites.fracao * duracaoMs);
  const { restaMs, restaFracao, restaTeto } = limites.filme;
  const resta = Math.min(restaTeto * duracaoMs, Math.max(restaMs, restaFracao * duracaoMs));
  return Math.round(duracaoMs - resta);
}

const ritmo = (velocidade: number) => Math.min(2, Math.max(0.5, velocidade));

type Acompanhado = {
  chave: string;
  posicaoMs: number | null;
  instante: number;
  tocando: boolean;
  assistidoMs: number;
  contado: boolean;
  // a última leitura do episódio, para fechar a conta quando ele sai.
  ultimo: Assistindo;
};

// Um por streaming: cada app toca um episódio por vez.
export type Acompanhamento = Partial<Record<Streaming, Acompanhado>>;

export type EpisodioVisto = {
  // único por contagem: o episódio e o instante em que contou.
  id: string;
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

// O episódio visto, se a leitura passou do limite e houve tempo de verdade.
function contar(
  a: Assistindo,
  chave: string,
  posicaoMs: number | null,
  assistidoMs: number,
  agora: number,
  limites: Limites
): EpisodioVisto | null {
  if (a.duracaoMs === null || posicaoMs === null) return null;
  if (posicaoMs < limiteDePosicao(a.tipo, a.duracaoMs, limites)) return null;
  if (assistidoMs < limites.assistidoMinimo * a.duracaoMs) return null;
  return {
    id: `${chave}@${agora}`,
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
  };
}

// O trecho que faltou do episódio que acabou de sair (ver o topo).
function fechar(anterior: Acompanhado, agora: number, limites: Limites): EpisodioVisto | null {
  const { ultimo, posicaoMs } = anterior;
  const passou = agora - anterior.instante;
  if (anterior.contado || !anterior.tocando) return null;
  if (posicaoMs === null || ultimo.duracaoMs === null) return null;
  if (passou <= 0 || passou > TETO_DA_PROJECAO_MS) return null;
  const projetada = Math.min(ultimo.duracaoMs, posicaoMs + passou * ritmo(ultimo.velocidade));
  const assistidoMs = anterior.assistidoMs + Math.max(0, projetada - posicaoMs);
  return contar(ultimo, anterior.chave, projetada, assistidoMs, agora, limites);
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
    if (anterior && !mesmo) {
      const saiu = fechar(anterior, agora, limites);
      if (saiu) vistos.push(saiu);
    }

    let assistidoMs = mesmo?.assistidoMs ?? 0;
    if (
      mesmo &&
      mesmo.tocando &&
      a.posicaoMs !== null &&
      mesmo.posicaoMs !== null &&
      agora > mesmo.instante
    ) {
      const andouPosicao = Math.max(0, a.posicaoMs - mesmo.posicaoMs);
      // a velocidade é a de quando o trecho começou: pausado, o app publica 0.
      const relogio = (agora - mesmo.instante) * ritmo(mesmo.ultimo.velocidade);
      assistidoMs += Math.min(relogio, andouPosicao);
    }

    let contado = mesmo?.contado ?? false;
    if (!contado) {
      const visto = contar(a, chave, a.posicaoMs, assistidoMs, agora, limites);
      if (visto) {
        contado = true;
        vistos.push(visto);
      }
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
      // Quanto tempo de relógio falta para contar, na velocidade atual: a
      // posição e o tempo assistido andam juntos, então falta o maior.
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
  const limiteMs = limiteDePosicao(a.tipo, a.duracaoMs, limites);
  const falta = Math.max(0, limiteMs - (a.posicaoMs ?? 0), necessarioMs - assistidoMs);
  const faltaMs = Math.round(falta / ritmo(a.velocidade));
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
