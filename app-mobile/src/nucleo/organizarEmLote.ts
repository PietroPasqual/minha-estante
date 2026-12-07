import { conferirPasta, conferirTags, LIMITES } from "@/nucleo/limites";
import { chaveDeGenero } from "@/nucleo/generos";

// ---------- organizar as marcadas: pasta e #tag (LoteOrganizar.jsx da web) ----------
// Quem importa 150 obras do AniList recebe as temporadas do mesmo anime
// separadas; juntar quatro numa pasta era abrir e salvar o formulário quatro
// vezes. Aqui é um gesto só para todas as marcadas.

// Os nomes das pastas que já existem, para sugerir (sem as arquivadas, que
// não aparecem na estante).
export function nomesDasPastas(
  obras: readonly { serie: string | null; tags: readonly string[] }[]
): string[] {
  const nomes = new Set<string>();
  for (const o of obras) {
    const n = o.serie?.trim();
    if (n && !o.tags.includes("_arquivada")) nomes.add(n);
  }
  return [...nomes].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

export type PastaDoLote = { pasta: string | null } | { recusa: string };

// Vazio tira da pasta, como na web.
export function pastaDoLote(texto: string): PastaDoLote {
  const pasta = texto.trim();
  const recusa = conferirPasta(pasta);
  return recusa ? { recusa: recusa.motivo } : { pasta: pasta || null };
}

export type TagDoLote = { tag: string } | { recusa: string };

// "#Drama " vira "drama", e entra na grafia que a estante já usa (a obra
// marcada "Drama" já tem "drama": somar a segunda grafia repetiria a tag).
// `_` no começo é reservado ao sistema (`_arquivada`): digitar isso não pode
// arquivar as marcadas.
export function tagDoLote(
  texto: string,
  estante: readonly { tags: readonly string[] }[]
): TagDoLote {
  const digitada = texto.trim().replace(/^#/, "").trim().toLowerCase();
  if (!digitada) return { recusa: "Digite a tag." };
  if (digitada.startsWith("_")) return { recusa: "Tag que começa com _ é do sistema." };
  if (digitada.includes(",")) return { recusa: "Uma tag por vez, sem vírgula." };
  if (digitada.length > LIMITES.tags.tamanho) {
    return { recusa: `Cada tag cabe em ${LIMITES.tags.tamanho} caracteres.` };
  }
  const chave = chaveDeGenero(digitada);
  for (const o of estante) {
    const igual = o.tags.find((t) => chaveDeGenero(t) === chave);
    if (igual) return { tag: igual };
  }
  return { tag: digitada };
}

export const temTag = (tags: readonly string[], tag: string): boolean =>
  tags.some((t) => chaveDeGenero(t) === chaveDeGenero(tag));

// As tags de uma obra depois de somar a nova; null quando já tem, ou não cabe.
export function somarTag(
  tags: readonly string[],
  tag: string
): { tags: string[] } | { ja: true } | { cheia: true } {
  if (temTag(tags, tag)) return { ja: true };
  const novas = [...tags, tag];
  return conferirTags(novas) ? { cheia: true } : { tags: novas };
}

export function avisoDaPasta(r: { mudadas: number; pasta: string | null }): string {
  if (!r.mudadas) return r.pasta ? `Todas já estavam em “${r.pasta}”.` : "Nenhuma estava em pasta.";
  const obras = r.mudadas === 1 ? "1 obra" : `${r.mudadas} obras`;
  return r.pasta ? `${obras} na pasta “${r.pasta}”.` : `${obras} fora de pasta.`;
}

export function avisoDaTag(r: {
  etiquetadas: number;
  jaTinham: number;
  cheias: number;
  tag: string;
}): string {
  if (!r.etiquetadas && !r.cheias) return `Todas já tinham #${r.tag}.`;
  const cheias = r.cheias
    ? r.cheias === 1
      ? " 1 já tem 30 tags e ficou de fora."
      : ` ${r.cheias} já têm 30 tags e ficaram de fora.`
    : "";
  if (!r.etiquetadas) return `Nenhuma recebeu #${r.tag}:${cheias}`;
  const obras = r.etiquetadas === 1 ? "1 obra" : `${r.etiquetadas} obras`;
  return `#${r.tag} em ${obras}.${cheias}`;
}
