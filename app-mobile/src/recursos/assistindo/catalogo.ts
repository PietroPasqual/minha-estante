import { selecao } from "@/dados/esquema";
import { temporadasParaCache } from "@/nucleo/casarPorCatalogo";
import { ehUuid } from "@/nucleo/ids";
import {
  TTL_CATALOGO_MS,
  type MidiaAliasLocal,
  type RepositorioDeAssistindo,
} from "@/recursos/assistindo/repositorio";
import type { FonteDaDescoberta } from "@/recursos/descobrir/servico";
import type { Obra } from "@/recursos/estante/repositorio";

const TIPOS_COM_EPISODIO = new Set(["serie", "anime", "dorama"]);
const LOTE_MIDIAS = 50;
// Limita quantas temporadas novas são buscadas por ciclo para economizar cota.
const MAX_TEMPORADAS_POR_CICLO = 6;

type LinhaDeMidiaAlias = {
  id?: unknown;
  titulo?: unknown;
  titulo_alt?: unknown;
  ids_externos?: unknown;
};

function extrairTmdbId(idsExternos: unknown): string | null {
  if (!idsExternos || typeof idsExternos !== "object") return null;
  const bruto = (idsExternos as Record<string, unknown>).tmdb;
  if (typeof bruto !== "string" && typeof bruto !== "number") return null;
  const limpo = String(bruto).trim();
  return /^\d{1,10}$/.test(limpo) ? limpo : null;
}

function extrairAliases(titulo: unknown, tituloAlt: unknown): string[] {
  const conjunto = new Set<string>();
  if (typeof titulo === "string" && titulo.trim()) conjunto.add(titulo.trim());
  if (Array.isArray(tituloAlt)) {
    for (const item of tituloAlt) {
      if (typeof item === "string" && item.trim()) conjunto.add(item.trim());
    }
  }
  return [...conjunto];
}

// Sincroniza títulos alternativos (titulo_alt) + tmdb_id das obras vinculadas
// e popula o índice local de episódios apenas para obras em "lendo" (série/anime/dorama).
export async function sincronizarCatalogoLocal(
  obras: readonly Obra[],
  repo: RepositorioDeAssistindo,
  fonte: FonteDaDescoberta,
  agora: () => number = () => Date.now()
): Promise<{ aliases: Map<string, MidiaAliasLocal>; atualizouEpisodios: boolean }> {
  const momento = agora();
  const atuais = await repo.lerAliases();

  const midiasFaltando = [
    ...new Set(
      obras
        .map((o) => o.midiaId)
        .filter((id): id is string => {
          if (!id || !ehUuid(id)) return false;
          const cacheado = atuais.get(id);
          return !cacheado || momento - cacheado.atualizadoEm >= TTL_CATALOGO_MS;
        })
    ),
  ];

  for (let i = 0; i < midiasFaltando.length; i += LOTE_MIDIAS) {
    const fatia = midiasFaltando.slice(i, i + LOTE_MIDIAS);
    const { data, error } = await fonte.midias(fatia, selecao("midias", "aliases"));
    if (error || !Array.isArray(data)) continue;

    const novos: { midiaId: string; aliases: string[]; tmdbId: string | null }[] = [];
    for (const linha of data as LinhaDeMidiaAlias[]) {
      if (!ehUuid(linha?.id)) continue;
      const midiaId = linha.id as string;
      const aliases = extrairAliases(linha.titulo, linha.titulo_alt);
      const tmdbId = extrairTmdbId(linha.ids_externos);
      novos.push({ midiaId, aliases, tmdbId });
      atuais.set(midiaId, { midiaId, aliases, tmdbId, atualizadoEm: momento });
    }
    await repo.salvarAliases(novos, momento);
  }

  let buscadas = 0;
  let atualizouEpisodios = false;
  const visitadas = new Set<string>();

  for (const obra of obras) {
    if (buscadas >= MAX_TEMPORADAS_POR_CICLO) break;
    if (obra.status !== "lendo" || !TIPOS_COM_EPISODIO.has(obra.tipo) || !obra.midiaId) continue;
    const tmdbId = atuais.get(obra.midiaId)?.tmdbId;
    if (!tmdbId) continue;

    for (const temporada of temporadasParaCache(obra)) {
      if (buscadas >= MAX_TEMPORADAS_POR_CICLO) break;
      const chave = `${tmdbId}:${temporada}`;
      if (visitadas.has(chave)) continue;
      visitadas.add(chave);

      if (await repo.temporadaFresca(tmdbId, temporada, momento)) continue;
      buscadas += 1;

      const { data, error } = await fonte.invocar("buscar-tmdb", { tmdbId, temporada });
      if (error || !data || typeof data !== "object") continue;
      const lista = (data as { episodios?: unknown }).episodios;
      if (!Array.isArray(lista) || lista.length === 0) continue;

      const episodios = lista
        .map((ep: Record<string, unknown>) => {
          const numero = Number(ep?.numero);
          const nome = typeof ep?.nome === "string" ? ep.nome.trim() : "";
          const dur =
            ep?.duracaoMin === null || ep?.duracaoMin === undefined ? null : Number(ep.duracaoMin);
          if (!Number.isInteger(numero) || numero < 1 || !nome) return null;
          return {
            numero,
            nome,
            duracaoMin: dur !== null && Number.isFinite(dur) && dur > 0 ? Math.round(dur) : null,
          };
        })
        .filter(
          (x): x is { numero: number; nome: string; duracaoMin: number | null } => x !== null
        );

      if (episodios.length > 0) {
        await repo.salvarEpisodiosTemporada(tmdbId, temporada, episodios, momento);
        atualizouEpisodios = true;
      }
    }
  }

  return { aliases: atuais, atualizouEpisodios };
}
