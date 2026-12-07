import { selecao } from "@/dados/esquema";
import type { Local } from "@/dados/local";
import { tituloConfiavel } from "@/nucleo/catalogo/contagem";
import { lerSerie, lerTemporada } from "@/nucleo/catalogo/tmdb";
import {
  conferirEpisodio,
  temporadaParaConferir,
  type EpisodioDoCatalogo,
  type EpisodioSemSerie,
  type ObraParaCasar,
} from "@/nucleo/casarComEstante";
import { ehUuid } from "@/nucleo/ids";
import type { NomeDeTipo } from "@/nucleo/tipos";
import { registrar } from "@/seguranca/logger";

// ---------- o episódio sem a série, conferido no catálogo (ADR 0076) ----------
// O núcleo diz QUAIS obras conferir e COMO conferir; aqui mora a ida ao
// TMDB, pela Edge Function `buscar-tmdb`. As duas perguntas ficam atrás de
// uma fonte injetada, para a procura ter teste sem rede.

export type ObraDaProcura = ObraParaCasar & { midiaId: string | null };

export type FonteDeEpisodios = {
  // O id da série no TMDB: o do vínculo do catálogo, ou o da busca pelo
  // nome. null quando não se sabe.
  idNoTmdb(obra: Pick<ObraDaProcura, "id" | "name" | "tipo" | "midiaId">): Promise<number | null>;
  // null quando o catálogo não respondeu (ou a função ainda não sabe
  // responder): "não sei" não é "não é esta".
  episodios(idNoTmdb: number, temporada: number): Promise<EpisodioDoCatalogo[] | null>;
};

export type Procura<O> =
  | { tipo: "achou"; obra: O; temporada: number; episodio: number }
  // `refutadas`: as obras que o catálogo disse que NÃO são esta.
  | { tipo: "nenhuma"; refutadas: string[] };

// Uma obra de cada vez, e para na primeira que bate: na ordem dos
// candidatos, a mais provável vem primeiro, e a maior parte das procuras é
// uma ida ao catálogo (e nenhuma, com o cache).
export async function procurarPeloEpisodio<O extends ObraDaProcura>(
  procurado: EpisodioSemSerie,
  candidatos: readonly O[],
  fonte: FonteDeEpisodios
): Promise<Procura<O>> {
  const refutadas: string[] = [];
  for (const obra of candidatos) {
    try {
      const id = await fonte.idNoTmdb(obra);
      if (id === null) continue;
      const temporada = temporadaParaConferir(obra, procurado);
      const veredito = conferirEpisodio(await fonte.episodios(id, temporada), procurado);
      if (veredito.tipo === "bate") {
        return { tipo: "achou", obra, temporada, episodio: veredito.episodio };
      }
      if (veredito.tipo === "nao-bate") refutadas.push(obra.id);
    } catch (erro) {
      registrar.aviso("não deu para conferir o episódio no catálogo", erro);
    }
  }
  return { tipo: "nenhuma", refutadas };
}

// ---------- a fonte de verdade, com cache no aparelho ----------
// O id da série quase nunca muda; a lista de episódios ganha episódio novo
// toda semana numa série no ar. Falha não entra no cache: a próxima leitura
// tenta de novo.
const DIA = 24 * 60 * 60_000;
export const VALIDADE_DO_ID = 30 * DIA;
export const VALIDADE_DE_SEM_ID = 7 * DIA;
export const VALIDADE_DA_TEMPORADA = 2 * DIA;

type Resposta = { data: unknown; error: unknown };

export type AmbienteDosEpisodios = {
  invocar(nome: string, corpo: Record<string, unknown>): Promise<Resposta>;
  midias(ids: string[], colunas: string): Promise<Resposta>;
  local: Local;
  agora?: () => number;
};

type Guardado<T> = { em: number; valor: T };

async function lerGuardado<T>(
  local: Local,
  chave: string,
  validade: (v: T) => number,
  agora: number
): Promise<T | undefined> {
  try {
    const bruto = await local.ler(chave);
    if (!bruto) return undefined;
    const g = JSON.parse(bruto) as Guardado<T>;
    if (typeof g?.em !== "number" || agora - g.em > validade(g.valor)) return undefined;
    return g.valor;
  } catch {
    return undefined;
  }
}

async function guardar<T>(local: Local, chave: string, valor: T, agora: number) {
  try {
    await local.gravar(chave, JSON.stringify({ em: agora, valor }));
  } catch (erro) {
    registrar.aviso("não deu para guardar a conferência do episódio", erro);
  }
}

export function criarFonteDeEpisodios(amb: AmbienteDosEpisodios): FonteDeEpisodios {
  const agora = amb.agora ?? Date.now;

  // O id do vínculo: uma linha de `midias`. Falha é "não sei", e não "não
  // tem": a busca pelo nome entra no lugar.
  async function doVinculo(midiaId: string | null): Promise<number | null> {
    if (!ehUuid(midiaId)) return null;
    const { data, error } = await amb.midias([midiaId as string], selecao("midias", "vinculo"));
    if (error || !Array.isArray(data)) return null;
    const externos = (data[0] as { ids_externos?: Record<string, unknown> } | undefined)
      ?.ids_externos;
    const id = Number(externos?.tmdb);
    return Number.isInteger(id) && id > 0 ? id : null;
  }

  // A busca pelo nome, como o "Buscar total e capa": só com título
  // confiável, para "Dark" não virar a série de nome parecido. `undefined`
  // é "o catálogo não respondeu".
  async function doNome(nome: string, tipo: NomeDeTipo): Promise<number | null | undefined> {
    const { data, error } = await amb.invocar("buscar-tmdb", { nome, tipo });
    if (error) return undefined;
    const corpo = data as Record<string, unknown> | null;
    if (!corpo || corpo.semChave) return undefined;
    if (corpo.erro || corpo.limite) return undefined;
    if (corpo.vazio) return null;
    const serie = lerSerie(corpo);
    if (!serie || !tituloConfiavel(nome, serie.titulo)) return null;
    const id = Number(serie.ids.tmdb);
    return Number.isInteger(id) && id > 0 ? id : null;
  }

  return {
    async idNoTmdb(obra) {
      const chave = `assistindo:tmdb-da-obra:${obra.id}`;
      const t = agora();
      const guardado = await lerGuardado<number | null>(
        amb.local,
        chave,
        (v) => (v === null ? VALIDADE_DE_SEM_ID : VALIDADE_DO_ID),
        t
      );
      if (guardado !== undefined) return guardado;

      const id = (await doVinculo(obra.midiaId)) ?? (await doNome(obra.name, obra.tipo));
      if (id === undefined) return null;
      await guardar(amb.local, chave, id, t);
      return id;
    },

    async episodios(idNoTmdb, temporada) {
      const chave = `assistindo:tmdb-temporada:${idNoTmdb}:${temporada}`;
      const t = agora();
      const guardado = await lerGuardado<EpisodioDoCatalogo[]>(
        amb.local,
        chave,
        () => VALIDADE_DA_TEMPORADA,
        t
      );
      if (guardado !== undefined) return guardado;

      const { data, error } = await amb.invocar("buscar-tmdb", { serie: idNoTmdb, temporada });
      if (error) return null;
      const corpo = data as Record<string, unknown> | null;
      if (!corpo || corpo.semChave || corpo.erro || corpo.limite) return null;
      // A temporada que a série não tem: lista vazia, que é "não é esta".
      const lista = corpo.vazio ? [] : lerTemporada(corpo);
      if (lista === null) return null;
      await guardar(amb.local, chave, lista, t);
      return lista;
    },
  };
}

// ---------- a resposta da pessoa, por app ----------
// "O que é?" respondido uma vez vale para os próximos episódios do mesmo
// app: a obra escolhida vai para o começo da lista, e é a primeira a ser
// conferida (ou a que casa, quando o catálogo não pode conferir). Por
// conta, porque o id é de uma obra da estante de alguém.
const MAXIMO_DE_LEMBRADAS = 5;
const chaveDasLembradas = (userId: string, streaming: string) =>
  `assistindo:lembradas:${userId}:${streaming}`;

export async function lerLembradas(
  local: Local,
  userId: string,
  streaming: string
): Promise<string[]> {
  try {
    const bruto = await local.ler(chaveDasLembradas(userId, streaming));
    const lista = bruto ? (JSON.parse(bruto) as unknown) : [];
    return Array.isArray(lista) ? lista.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export async function lembrar(
  local: Local,
  userId: string,
  streaming: string,
  obraId: string
): Promise<string[]> {
  const antes = await lerLembradas(local, userId, streaming);
  const lista = [obraId, ...antes.filter((id) => id !== obraId)].slice(0, MAXIMO_DE_LEMBRADAS);
  await local.gravar(chaveDasLembradas(userId, streaming), JSON.stringify(lista));
  return lista;
}
