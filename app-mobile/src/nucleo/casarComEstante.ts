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
//   que não é nome de obra. Aqui não casa pelo nome — a única tentativa é o
//   Crunchyroll, que publica o filme igual a um episódio: o título é
//   conferido contra os filmes e animes da estante. O resto é a conferência
//   pelo título do episódio, lá embaixo: a lista de episódios de cada série
//   que a pessoa está vendo, trazida do catálogo por quem chama.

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
  // o filme fica como visto
  | { tipo: "filme"; jaVisto: boolean }
  // não dá para dizer o número na obra (sem número, ou sem o mapa da
  // temporada)
  | { tipo: "sem-numero"; motivo: string };

// Por que a obra é aquela:
// - nome: o app publicou o nome da obra;
// - titulo-do-crunchyroll: o título publicado é o nome de um filme ou anime;
// - titulo-do-episodio: o catálogo diz que esta série tem um episódio com
//   este título (e este número, quando o app diz o número);
// - escolhida: a pessoa disse qual é, para este app;
// - lembrada: a pessoa já disse antes, e o catálogo não pôde conferir.
export type Certeza =
  "nome" | "titulo-do-crunchyroll" | "titulo-do-episodio" | "escolhida" | "lembrada";

export type Casamento<O extends ObraParaCasar = ObraParaCasar> =
  | { situacao: "casou"; obra: O; certeza: Certeza; avanco: Avanco }
  | { situacao: "varias"; obras: O[] }
  | { situacao: "fora-da-estante"; nome: string; tipos: NomeDeTipo[] }
  | { situacao: "sem-nome"; motivo: string };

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

function avancoDe(a: OQueTocou, obra: ObraParaCasar): Avanco {
  if (a.tipo === "filme") return { tipo: "filme", jaVisto: obra.status === "finalizado" };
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
  const alvo = normalizar(nome);
  if (!alvo) return [];
  return obras.filter((o) => tipos.includes(o.tipo) && normalizar(o.name) === alvo);
}

export function casarComEstante<O extends ObraParaCasar>(
  a: OQueTocou,
  obras: readonly O[]
): Casamento<O> {
  let nome: string | null;
  let tipos: NomeDeTipo[];
  let certeza: Certeza = "nome";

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
// "Finalizado". "Já está", "sem número" e o filme já visto não gravam nada.
export type Gravacao =
  | { tipo: "avancar"; obraId: string; quanto: number; para: number; rotulo: string }
  | { tipo: "finalizar"; obraId: string; rotulo: string };

export function gravacaoDe(casamento: Casamento): Gravacao | null {
  if (casamento.situacao !== "casou") return null;
  const { obra, avanco } = casamento;
  if (avanco.tipo === "episodio") {
    return {
      tipo: "avancar",
      obraId: obra.id,
      quanto: avanco.para - avanco.de,
      para: avanco.para,
      rotulo: `Marcar o ep. ${avanco.para}`,
    };
  }
  if (avanco.tipo === "filme" && !avanco.jaVisto) {
    return { tipo: "finalizar", obraId: obra.id, rotulo: "Marcar como visto" };
  }
  return null;
}

// ---------- o episódio sem a série (Netflix, Crunchyroll) ----------
// A Netflix publica "T1:E3 - Título" sem a série, e o Crunchyroll só o
// título. O TMDB não busca por título de episódio, então a conferência vai
// pelo outro lado: para cada série que a pessoa está VENDO, a lista de
// episódios da temporada, trazida do catálogo por quem chama. Se o episódio
// de mesmo número tem o mesmo título, é aquela obra: título, número e
// temporada batendo juntos. Sem o número (Crunchyroll), o título sozinho
// diz qual episódio é — e dá o número que o app não publicou.

// Um episódio como o catálogo conta: o número na temporada e os nomes que
// ele tem (em pt-BR e no original; o player segue o idioma do streaming).
export type EpisodioDoCatalogo = { numero: number; nomes: string[] };

// O que procurar, ou null quando não há o que procurar: com a série
// publicada o nome já casa, filme casa pelo nome, e sem título não há o que
// conferir.
export type EpisodioSemSerie = {
  titulo: string;
  temporada: number | null;
  episodio: number | null;
};

export function episodioSemSerie(a: OQueTocou): EpisodioSemSerie | null {
  if (a.serie || a.tipo === "filme" || !a.tituloDoEpisodio) return null;
  if (!normalizar(a.tituloDoEpisodio)) return null;
  return { titulo: a.tituloDoEpisodio, temporada: a.temporada, episodio: a.episodio };
}

// A temporada a conferir em cada obra. O app que diz a temporada manda;
// sem ela, a da obra (a entrada que É uma temporada), ou a do próximo
// episódio no mapa de temporadas, ou a primeira.
export function temporadaParaConferir(
  obra: Pick<ObraParaCasar, "temporada" | "volumes" | "chapter">,
  procurado: EpisodioSemSerie
): number {
  if (procurado.temporada !== null) return procurado.temporada;
  if (obra.temporada !== null) return obra.temporada;
  const proximo = obra.chapter + 1;
  const faixa = obra.volumes.find((f) => f.de <= proximo && proximo <= f.ate);
  return faixa ? faixa.v : 1;
}

// As obras a conferir, na ordem: as que a pessoa já disse para este app,
// depois as que estão no episódio de antes deste, depois as outras que ela
// está vendo. Só série, anime e dorama "Vendo" (o status `lendo`): conferir
// a estante inteira seria uma ida ao catálogo por obra.
export function candidatosDoEpisodio<O extends ObraParaCasar>(
  procurado: EpisodioSemSerie,
  obras: readonly O[],
  lembradas: readonly string[],
  limite = 8
): O[] {
  const vendo = obras.filter((o) => DE_EPISODIO.includes(o.tipo) && o.status === "lendo");
  const lembradasAqui = lembradas
    .map((id) => obras.find((o) => o.id === id && DE_EPISODIO.includes(o.tipo)))
    .filter((o): o is O => o !== undefined);
  const noAnterior = (o: O) =>
    procurado.episodio !== null &&
    episodioNaObra(o, procurado.temporada, procurado.episodio) === o.chapter + 1;
  const resto = vendo.filter((o) => !lembradasAqui.includes(o));
  const ordenados = [
    ...lembradasAqui,
    ...resto.filter(noAnterior),
    ...resto.filter((o) => !noAnterior(o)),
  ];
  return ordenados.slice(0, limite);
}

// O veredito de uma obra: o episódio bate, o catálogo diz que NÃO é ela (o
// episódio deste número tem outro título, ou nenhum tem este título, ou a
// série não tem a temporada), ou não há como saber (o catálogo não trouxe
// a lista).
export type Veredito =
  { tipo: "bate"; episodio: number } | { tipo: "nao-bate" } | { tipo: "sem-como-saber" };

export function conferirEpisodio(
  lista: readonly EpisodioDoCatalogo[] | null,
  procurado: EpisodioSemSerie
): Veredito {
  if (!lista) return { tipo: "sem-como-saber" };
  // A série não tem esta temporada: não é ela.
  if (lista.length === 0) return { tipo: "nao-bate" };
  const alvo = normalizar(procurado.titulo);
  const temOTitulo = (e: EpisodioDoCatalogo) => e.nomes.some((n) => normalizar(n) === alvo);
  if (procurado.episodio !== null) {
    const desteNumero = lista.find((e) => e.numero === procurado.episodio);
    if (!desteNumero) return { tipo: "nao-bate" };
    return temOTitulo(desteNumero)
      ? { tipo: "bate", episodio: desteNumero.numero }
      : { tipo: "nao-bate" };
  }
  // Sem o número, o título tem de apontar UM episódio: dois com o mesmo
  // nome não dizem qual foi.
  const comOTitulo = lista.filter(temOTitulo);
  return comOTitulo.length === 1
    ? { tipo: "bate", episodio: comOTitulo[0]!.numero }
    : { tipo: "nao-bate" };
}

// O casamento com uma obra que se sabe qual é: pelo catálogo, pela escolha
// da pessoa, ou pela lembrança. A temporada e o número que o catálogo achou
// entram no lugar dos que o app não publicou.
export function casarCom<O extends ObraParaCasar>(
  a: OQueTocou,
  obra: O,
  certeza: Certeza,
  achado?: { temporada: number; episodio: number }
): Casamento<O> {
  const comoEpisodio: OQueTocou = {
    ...a,
    tipo: "episodio",
    temporada: achado?.temporada ?? a.temporada,
    episodio: achado?.episodio ?? a.episodio,
  };
  return { situacao: "casou", obra, certeza, avanco: avancoDe(comoEpisodio, obra) };
}

// ---------- juntando: o casamento de um episódio sem a série ----------
// A procura no catálogo é assíncrona e mora fora daqui; o estado dela entra
// pronto. A ordem de quem manda:
// 1. a escolha da pessoa para ESTE episódio;
// 2. o catálogo achou a obra;
// 3. a obra que a pessoa já disse para este app, se o catálogo não a
//    desmentiu (pode ser série sem tradução, ou catálogo fora do ar);
// 4. perguntar.
export type EstadoDaProcura =
  | { tipo: "procurando" }
  | { tipo: "achou"; obraId: string; temporada: number; episodio: number }
  | { tipo: "nenhuma"; refutadas: string[] };

export type Resolucao<O extends ObraParaCasar> = {
  casamento: Casamento<O>;
  // pronto: o casamento é o que vale; procurando: ainda conferindo no
  // catálogo; perguntar: só a pessoa sabe que obra é esta.
  etapa: "pronto" | "procurando" | "perguntar";
  procurado: EpisodioSemSerie | null;
};

// A identidade do episódio: o mesmo título no mesmo app é a mesma procura.
export function chaveDoEpisodio(a: OQueTocou): string | null {
  const p = episodioSemSerie(a);
  if (!p) return null;
  return [a.streaming, normalizar(p.titulo), p.temporada ?? "", p.episodio ?? ""].join("|");
}

export function resolverEpisodio<O extends ObraParaCasar>(
  a: OQueTocou,
  obras: readonly O[],
  contexto: {
    procura?: EstadoDaProcura;
    escolhida?: string;
    lembradas?: readonly string[];
  }
): Resolucao<O> {
  const base = casarComEstante(a, obras);
  const procurado = episodioSemSerie(a);
  if (base.situacao !== "sem-nome" || !procurado) {
    return { casamento: base, etapa: "pronto", procurado: null };
  }
  const deEpisodio = (id: string | undefined) =>
    id ? obras.find((o) => o.id === id && DE_EPISODIO.includes(o.tipo)) : undefined;

  const escolhida = deEpisodio(contexto.escolhida);
  if (escolhida) {
    return { casamento: casarCom(a, escolhida, "escolhida"), etapa: "pronto", procurado };
  }

  const p = contexto.procura;
  if (!p || p.tipo === "procurando") return { casamento: base, etapa: "procurando", procurado };
  if (p.tipo === "achou") {
    const achada = deEpisodio(p.obraId);
    if (achada) {
      return {
        casamento: casarCom(a, achada, "titulo-do-episodio", {
          temporada: p.temporada,
          episodio: p.episodio,
        }),
        etapa: "pronto",
        procurado,
      };
    }
  }

  const refutadas = p.tipo === "nenhuma" ? p.refutadas : [];
  const lembrada = (contexto.lembradas ?? [])
    .filter((id) => !refutadas.includes(id))
    .map(deEpisodio)
    .find((o) => o !== undefined);
  if (lembrada) {
    return { casamento: casarCom(a, lembrada, "lembrada"), etapa: "pronto", procurado };
  }
  return { casamento: base, etapa: "perguntar", procurado };
}
