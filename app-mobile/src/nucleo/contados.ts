// ---------- os episódios já marcados, resumidos (ADR 0076) ----------
// Cada episódio que vai para a estante virava um cartão do tamanho de um
// episódio pendente, com o selo "Marcado na estante ✓". Uma maratona de
// quatro episódios eram quatro cartões dizendo que não havia nada a fazer,
// empurrando para baixo o que ainda pede um toque. Aqui eles viram uma linha
// por obra: "O Mentalista · Netflix · T1:E9 a E12".
//
// Puro e sem React: a tela só desenha.

import {
  NOME_DO_STREAMING,
  rotuloDoEpisodio,
  type Assistindo,
  type Streaming,
} from "@/nucleo/assistindo";
import { normalizar } from "@/nucleo/tipos";

export type MarcadoParaResumo = {
  id: string;
  streaming: Streaming;
  tipo: Assistindo["tipo"];
  filme: string | null;
  serie: string | null;
  temporada: number | null;
  episodio: number | null;
  tituloDoEpisodio: string | null;
  obraIdMarcada: string | null;
  criadoEm: number;
};

export type GrupoDeMarcados = {
  chave: string;
  nome: string;
  detalhe: string;
  ids: string[];
  ultimoEm: number;
};

// Até três episódios cabem pelo nome; daí em diante, a faixa ou a conta.
const MAX_ROTULOS = 3;

export function nomeDoMarcado(v: MarcadoParaResumo, nomeDaObra: string | null): string {
  return (
    nomeDaObra ?? v.filme ?? v.serie ?? v.tituloDoEpisodio ?? (rotuloDoEpisodio(v) || "Sem nome")
  );
}

// "T1:E9 a E12" quando é uma sequência sem buraco na mesma temporada;
// "T1:E9, T1:E12" com até três; "5 episódios" acima disso.
export function rotuloDosEpisodios(
  eps: readonly Pick<MarcadoParaResumo, "temporada" | "episodio">[]
): string {
  const comNumero = eps.filter((e) => e.episodio !== null);
  const unicos = [
    ...new Map(comNumero.map((e) => [`${e.temporada ?? ""}:${e.episodio}`, e])).values(),
  ].sort((a, b) => (a.temporada ?? 0) - (b.temporada ?? 0) || a.episodio! - b.episodio!);
  if (unicos.length === 0) {
    return eps.length > 1 ? `${eps.length} episódios` : "";
  }
  if (unicos.length === 1) return rotuloDoEpisodio(unicos[0]!);

  const mesmaTemporada = unicos.every((e) => e.temporada === unicos[0]!.temporada);
  const emSequencia = unicos.every(
    (e, i) => i === 0 || e.episodio === unicos[i - 1]!.episodio! + 1
  );
  if (mesmaTemporada && emSequencia) {
    return `${rotuloDoEpisodio(unicos[0]!)} a E${unicos[unicos.length - 1]!.episodio}`;
  }
  if (unicos.length <= MAX_ROTULOS) return unicos.map((e) => rotuloDoEpisodio(e)).join(", ");
  return `${unicos.length} episódios`;
}

// Uma linha por obra (a marcada; sem ela, o nome que o streaming deu), a
// mais recente primeiro. Filme é sempre uma linha só.
export function agruparMarcados(
  marcados: readonly MarcadoParaResumo[],
  nomeDaObra: (obraId: string) => string | null
): GrupoDeMarcados[] {
  const grupos = new Map<
    string,
    { nome: string; streamings: Set<Streaming>; itens: MarcadoParaResumo[]; filme: boolean }
  >();
  for (const v of marcados) {
    const nomeObra = v.obraIdMarcada ? nomeDaObra(v.obraIdMarcada) : null;
    const nome = nomeDoMarcado(v, nomeObra);
    const filme = v.tipo === "filme";
    const chave = filme
      ? `filme:${v.id}`
      : v.obraIdMarcada && nomeObra
        ? `obra:${v.obraIdMarcada}`
        : `nome:${normalizar(nome)}`;
    const grupo = grupos.get(chave) ?? { nome, streamings: new Set(), itens: [], filme };
    grupo.streamings.add(v.streaming);
    grupo.itens.push(v);
    grupos.set(chave, grupo);
  }

  return [...grupos.entries()]
    .map(([chave, g]) => {
      const streamings = [...g.streamings].map((s) => NOME_DO_STREAMING[s]).join(" e ");
      const episodios = g.filme ? "Filme" : rotuloDosEpisodios(g.itens);
      return {
        chave,
        nome: g.nome,
        detalhe: [streamings, episodios].filter(Boolean).join(" · "),
        ids: g.itens.map((v) => v.id),
        ultimoEm: Math.max(...g.itens.map((v) => v.criadoEm)),
      };
    })
    .sort((a, b) => b.ultimoEm - a.ultimoEm);
}
