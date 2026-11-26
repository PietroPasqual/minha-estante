import { fmtChap } from "@/nucleo/tipos";

// ---------- o selo da nota da comunidade (Passo 9e, ADR 0031) ----------
// Porte de `lib/comunidade.js`, conferido por vetor. A média que os OUTROS
// deram à obra; quem calcula é o banco (`notas_da_comunidade`, com o
// mínimo de três avaliações DENTRO da função `security definer` — repetir
// o número aqui seria uma segunda cópia da regra). O que se confere é o
// tipo: `numeric` viaja como texto, e um NaN desenharia "★ NaN · 12".
export type NotaDaComunidade = { media: unknown; n: unknown };

export function seloDaComunidade(nota: NotaDaComunidade | null | undefined) {
  if (!nota) return null;
  const media = Number(nota.media);
  const n = Number(nota.n);
  if (!Number.isFinite(media) || media <= 0) return null;
  if (!Number.isFinite(n) || n < 1) return null;
  return {
    // "★ 7.4 · 12": média de três pessoas e de duzentas não são a mesma
    // informação.
    texto: `★ ${fmtChap(media)} · ${n}`,
    // O que o leitor de tela lê: um ★ é a SUA nota, o outro é a dos outros.
    descricao: `Nota ${fmtChap(media)} de 10 entre ${n} ${n === 1 ? "usuário" : "usuários"} do Estanty`,
  };
}
