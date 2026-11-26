import { estaArquivada } from "@/nucleo/filtros";
import { fmtChap, tipoDe } from "@/nucleo/tipos";

// ---------- "Lendo agora" ----------
// Porte de `lib/lendoAgora.js` da web (Passo 16e, ADR 0060), conferido
// contra o que ela responde (vetores/vitrine.json).
//
// Qual obra a pessoa está lendo NESTE momento. A escolhida à mão vence (se
// ainda existe e não foi arquivada); sem ela, a do capítulo marcado mais
// recente; sem leitura nenhuma, a "Lendo" mexida por último. O app ainda
// não guarda a escolha à mão (`perfis.lendo_agora`): quem chama passa
// `null`, e a regra automática responde.
export type ObraEmLeitura = {
  id: string;
  tags: readonly string[];
  status: string;
  atualizadaEm?: number | null;
};

export type LeituraDaObra = { obraId: string; createdAt?: string | null };

const momento = (v: string | number | null | undefined) => new Date(v || 0).getTime();

export function obraEmLeitura<T extends ObraEmLeitura>(
  obras: readonly T[] | null | undefined,
  leituras: readonly LeituraDaObra[] | null | undefined,
  escolhida?: string | null
): T | null {
  const lista = Array.isArray(obras) ? obras : [];
  if (escolhida) {
    const o = lista.find((x) => x.id === escolhida);
    if (o && !estaArquivada(o)) return o;
  }
  const ativas = lista.filter((o) => !estaArquivada(o));
  const porId = new Map(ativas.map((o) => [o.id, o]));
  const recentes = [...(leituras ?? [])].sort(
    (a, b) => momento(b.createdAt) - momento(a.createdAt)
  );
  for (const l of recentes) {
    const o = porId.get(l.obraId);
    if (o) return o;
  }
  const lendo = ativas.filter((o) => o.status === "lendo");
  if (!lendo.length) return null;
  return [...lendo].sort((a, b) => momento(b.atualizadaEm) - momento(a.atualizadaEm))[0] ?? null;
}

// Onde a pessoa parou, numa linha: "T2 · Episódio 5 de 12". A unidade é a
// do tipo, e a temporada só entra em quem tem temporada.
export function posicaoEmTexto(obra: {
  tipo?: string | null;
  chapter: number;
  lastChapter: number | null;
  temporada?: number | null;
}): string {
  const t = tipoDe(obra);
  const temporada = t.temporadas && obra.temporada ? `T${fmtChap(obra.temporada)} · ` : "";
  const total =
    obra.lastChapter !== null && obra.lastChapter !== undefined
      ? ` de ${fmtChap(obra.lastChapter)}`
      : "";
  return `${temporada}${t.unidadeLonga} ${fmtChap(obra.chapter)}${total}`;
}
