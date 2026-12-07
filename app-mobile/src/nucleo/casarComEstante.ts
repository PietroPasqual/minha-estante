// ---------- o que está passando, na sua estante (ADR 0076) ----------
// Passo 1 do visto automático: achar a obra da estante que corresponde ao
// que o streaming está tocando, e dizer o que mudaria nela. Puro e só de
// leitura: nada aqui grava. Quem grava (o passo 2) usa o `avanco` daqui.
//
// O casamento é pelo NOME junto do TIPO, como o `indiceDaEstante`: o anime
// e o mangá de um mesmo nome são duas obras. O que cada app deixa casar:
// - filme (Netflix, HBO Max, Disney+): o nome do filme, entre os filmes;
// - episódio com a série (HBO Max, Disney+): a série, entre série, anime e
//   dorama;
// - episódio sem a série (Netflix, Crunchyroll): só o título do episódio,
//   que não é nome de obra. Aqui não casa — fica para o catálogo. A única
//   tentativa é o Crunchyroll, que publica o filme igual a um episódio: o
//   título é conferido contra os filmes e animes da estante.

import type { Assistindo } from "@/nucleo/assistindo";
import { normalizar, type NomeDeTipo } from "@/nucleo/tipos";
import type { Faixa } from "@/nucleo/volumes";

export type ObraParaCasar = {
  id: string;
  name: string;
  tipo: NomeDeTipo;
  status: string;
  chapter: number;
  lastChapter: number | null;
  temporada: number | null;
  volumes: Faixa[];
};

// O que o casamento lê: o que toca agora (Assistindo) ou o que já contou
// (EpisodioVisto) — os dois trazem estes campos.
export type OQueTocou = Pick<
  Assistindo,
  "streaming" | "tipo" | "filme" | "serie" | "temporada" | "episodio" | "tituloDoEpisodio"
>;

const DE_EPISODIO: NomeDeTipo[] = ["serie", "anime", "dorama"];

export type Avanco =
  // vai para este episódio (contado do jeito que a obra conta)
  | { tipo: "episodio"; de: number; para: number }
  // a obra já está neste episódio ou depois: nada muda
  | { tipo: "ja-esta"; em: number }
  // a obra está finalizada (travada): só muda se a pessoa clicar em Rever
  | { tipo: "travada"; em: number }
  // o filme fica como visto
  | { tipo: "filme"; jaVisto: boolean }
  // não dá para dizer o número na obra (sem número, ou sem o mapa da
  // temporada)
  | { tipo: "sem-numero"; motivo: string };

export type Casamento<O extends ObraParaCasar = ObraParaCasar> =
  | { situacao: "casou"; obra: O; certeza: "nome" | "titulo-do-crunchyroll"; avanco: Avanco }
  | { situacao: "varias"; obras: O[] }
  | { situacao: "fora-da-estante"; nome: string; tipos: NomeDeTipo[] }
  | { situacao: "sem-nome"; motivo: string };

const SUFIXOS_DE_CATALOGO = new Set([
  "dublado",
  "legendado",
  "versao estendida",
  "director s cut",
  "directors cut",
  "4k",
  "hd",
]);

// Remove sufixos comuns de catálogo entre parênteses ou colchetes no final
// antes de normalizar ("Duna (Versão Estendida)" -> "duna").
export function normalizarTituloStreaming(nome: string): string {
  let atual = nome.trim();
  for (;;) {
    const m = /^(.*?)\s*(?:\(([^()]*)\)|\[([^\][]*)\])\s*$/.exec(atual);
    if (!m) break;
    const sufixo = normalizar(m[2] ?? m[3] ?? "");
    if (!SUFIXOS_DE_CATALOGO.has(sufixo)) break;
    atual = m[1]!.trim();
  }
  return normalizar(atual);
}

// O número do episódio do jeito que a obra conta. Uma obra com `temporada`
// É aquela temporada, e conta de 1. Sem ela, conta corrido, e o mapa de
// temporadas (volumes) diz onde cada uma começa.
export function episodioNaObra(
  obra: Pick<ObraParaCasar, "temporada" | "volumes">,
  temporada: number | null,
  episodio: number
): number | null {
  if (obra.temporada !== null) {
    return temporada === null || temporada === obra.temporada ? episodio : null;
  }
  if (temporada === null || temporada === 1) {
    const primeira = obra.volumes.find((f) => f.v === 1);
    return primeira ? primeira.de + episodio - 1 : episodio;
  }
  const faixa = obra.volumes.find((f) => f.v === temporada);
  return faixa ? faixa.de + episodio - 1 : null;
}

export function avancoDe(a: OQueTocou, obra: ObraParaCasar): Avanco {
  if (a.tipo === "filme" || obra.tipo === "filme") {
    return { tipo: "filme", jaVisto: obra.status === "finalizado" };
  }
  if (obra.status === "finalizado") {
    return { tipo: "travada", em: obra.chapter };
  }
  if (a.episodio === null) {
    return { tipo: "sem-numero", motivo: "o app não diz o número do episódio" };
  }
  const numero = episodioNaObra(obra, a.temporada, a.episodio);
  if (numero === null) {
    return {
      tipo: "sem-numero",
      motivo:
        obra.temporada !== null
          ? `a obra da estante é a temporada ${obra.temporada}`
          : `a obra não tem o mapa da temporada ${a.temporada}`,
    };
  }
  return numero <= obra.chapter
    ? { tipo: "ja-esta", em: obra.chapter }
    : { tipo: "episodio", de: obra.chapter, para: numero };
}

function procurar<O extends ObraParaCasar>(
  obras: readonly O[],
  nome: string,
  tipos: NomeDeTipo[]
): O[] {
  const alvo = normalizarTituloStreaming(nome);
  if (!alvo) return [];
  return obras.filter((o) => tipos.includes(o.tipo) && normalizarTituloStreaming(o.name) === alvo);
}

export function casarComEstante<O extends ObraParaCasar>(
  a: OQueTocou,
  obras: readonly O[]
): Casamento<O> {
  let nome: string | null;
  let tipos: NomeDeTipo[];
  let certeza: "nome" | "titulo-do-crunchyroll" = "nome";

  if (a.tipo === "filme" && a.filme) {
    nome = a.filme;
    tipos = ["filme"];
  } else if (a.serie) {
    nome = a.serie;
    tipos = DE_EPISODIO;
  } else if (a.streaming === "crunchyroll" && a.tituloDoEpisodio) {
    nome = a.tituloDoEpisodio;
    tipos = ["filme", "anime"];
    certeza = "titulo-do-crunchyroll";
  } else {
    return {
      situacao: "sem-nome",
      motivo:
        a.streaming === "netflix"
          ? "a Netflix não publica o nome da série"
          : "o app não publica o nome da obra",
    };
  }

  const achadas = procurar(obras, nome, tipos);
  if (achadas.length === 0) {
    // O título de episódio do Crunchyroll que não casou não é "fora da
    // estante": é só um episódio cujo anime o app não nomeou.
    if (certeza === "titulo-do-crunchyroll") {
      return { situacao: "sem-nome", motivo: "o Crunchyroll não publica o nome do anime" };
    }
    return { situacao: "fora-da-estante", nome, tipos };
  }

  // Duas entradas do mesmo nome: a da temporada que está tocando ganha.
  let escolhidas = achadas;
  if (achadas.length > 1 && a.temporada !== null) {
    const daTemporada = achadas.filter((o) => o.temporada === a.temporada);
    if (daTemporada.length > 0) escolhidas = daTemporada;
  }
  if (escolhidas.length > 1) return { situacao: "varias", obras: escolhidas };

  const obra = escolhidas[0]!;
  return { situacao: "casou", obra, certeza, avanco: avancoDe(a, obra) };
}

// ---------- o que gravar (passo 2) ----------
// O casamento diz onde a obra está; isto diz o que o toque em "Marcar" faz.
// Só grava quando há o que andar: o episódio vai pelo mesmo `avancar` do +
// (com as regras de fim e a leitura da semana), e o filme vai para
// "Finalizado". "Já está", "travada", "sem número" e o filme já visto não gravam nada.
export type Gravacao =
  | {
      tipo: "avancar";
      obraId: string;
      quanto: number;
      para: number;
      rotulo: string;
      promoverParaLendo?: boolean;
    }
  | { tipo: "finalizar"; obraId: string; rotulo: string };

export function gravacaoDe(casamento: Casamento): Gravacao | null {
  if (casamento.situacao !== "casou") return null;
  const { obra, avanco } = casamento;
  if (avanco.tipo === "episodio") {
    const quanto = avanco.para - avanco.de;
    const promover = obra.status === "comecar" || obra.status === "em_pausa";
    return {
      tipo: "avancar",
      obraId: obra.id,
      quanto,
      para: avanco.para,
      rotulo:
        quanto > 1
          ? `Avançar para o ep. ${avanco.para} (+${quanto})`
          : `Marcar o ep. ${avanco.para}`,
      ...(promover ? { promoverParaLendo: true } : {}),
    };
  }
  if (avanco.tipo === "filme" && !avanco.jaVisto) {
    return { tipo: "finalizar", obraId: obra.id, rotulo: "Marcar como visto" };
  }
  return null;
}
