import { censurar, encontrarPalavrao } from "@/nucleo/auth/identidade";

// ---------- a resenha: texto livre sobre uma obra ----------
// Porte de `lib/resenhas.js`, conferido contra a web (vetores/resenha.json,
// ADR 0007 e 0029). O teto é o da constraint `obras_resenha_tamanho`, e o
// teste confere os dois.
export const LIMITE_RESENHA = 2000;

// Vazio (ou só espaço) não é resenha.
export function resenhaValida(texto: string | null | undefined): boolean {
  const limpo = (texto ?? "").trim();
  return limpo.length > 0 && limpo.length <= LIMITE_RESENHA;
}

// ---------- o motivo de recusar, ou nada ----------
// O filtro de palavrão é o mesmo que a web aplica antes de salvar (lá ele
// existe porque a resenha também vira um trecho no feed; aqui o feed está
// fora, mas o texto gravado é o mesmo, e a regra também). A frase é a da
// web, com a palavra censurada.
export function recusaDaResenha(texto: string | null | undefined): string | null {
  const limpo = (texto ?? "").trim();
  if (!limpo) return "Escreva a resenha antes de salvar.";
  if (limpo.length > LIMITE_RESENHA) return `A resenha cabe em ${LIMITE_RESENHA} caracteres.`;
  const palavrao = encontrarPalavrao(limpo);
  return palavrao ? `Revise o texto: "${censurar(palavrao)}" não é permitido.` : null;
}
