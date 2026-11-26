// ---------- a situação da publicação (Passo 9e, ADR 0031) ----------
// Porte do `PUB` de `lib/publicacao.js`, conferido por vetor. Em que pé
// está a OBRA no mundo — não o seu progresso nela. São os três valores
// que o banco aceita (`obras_pub_status_check`, e o `pub` de `midias`).
export const PUB = {
  lancamento: { label: "Em lançamento", curto: "no ar" },
  finalizada: { label: "Finalizada", curto: "finalizada" },
  pausada: { label: "Em hiato", curto: "em hiato" },
} as const;

export type Publicacao = keyof typeof PUB;

// `includes` e não `in PUB`: `"toString" in PUB` é verdadeiro.
export const ehPublicacao = (valor: unknown): valor is Publicacao =>
  typeof valor === "string" && (Object.keys(PUB) as string[]).includes(valor);
