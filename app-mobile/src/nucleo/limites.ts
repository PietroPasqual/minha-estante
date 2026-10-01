// ---------- os limites são os do banco, e não uma opinião da tela ----------
// Um valor que fere um CHECK volta 23514, que a fila classifica como
// permanente: a operação vai para a quarentena e não sai mais de lá. Recusar
// na tela, com o motivo escrito, custa uma frase; deixar passar custa uma
// alteração perdida em silêncio.
//
// Cada número aqui tem um CHECK correspondente em supabase/*.sql, e o teste
// `limites.test.ts` lê o SQL e exige que sejam os mesmos.
export const LIMITES = {
  nome: { minimo: 1, maximo: 300 },
  capitulo: { minimo: 0, maximo: 999_999 },
  nota: { minimo: 0, maximo: 10 },
  tags: { quantidade: 30, tamanho: 60 },
  pasta: { maximo: 200 },
} as const;

export type Recusa = {
  campo: "nome" | "capitulo" | "capituloFinal" | "nota" | "tags" | "pasta";
  motivo: string;
};

export function conferirNome(nome: string): Recusa | null {
  const limpo = nome.trim();
  if (limpo.length < LIMITES.nome.minimo)
    return { campo: "nome", motivo: "Dê um nome para a obra." };
  if (limpo.length > LIMITES.nome.maximo) {
    return { campo: "nome", motivo: `O nome passa de ${LIMITES.nome.maximo} caracteres.` };
  }
  return null;
}

export function conferirCapitulo(
  valor: number,
  campo: "capitulo" | "capituloFinal" = "capitulo"
): Recusa | null {
  if (!Number.isFinite(valor)) return { campo, motivo: "Isso não é um número." };
  if (valor < LIMITES.capitulo.minimo) return { campo, motivo: "Não existe capítulo negativo." };
  if (valor > LIMITES.capitulo.maximo) {
    return { campo, motivo: `O máximo é ${LIMITES.capitulo.maximo}.` };
  }
  return null;
}

export function conferirNota(nota: number | null): Recusa | null {
  if (nota === null) return null;
  if (!Number.isFinite(nota) || nota < LIMITES.nota.minimo || nota > LIMITES.nota.maximo) {
    return {
      campo: "nota",
      motivo: `A nota vai de ${LIMITES.nota.minimo} a ${LIMITES.nota.maximo}.`,
    };
  }
  return null;
}

export function conferirTags(tags: readonly string[]): Recusa | null {
  if (tags.length > LIMITES.tags.quantidade) {
    return { campo: "tags", motivo: `No máximo ${LIMITES.tags.quantidade} tags.` };
  }
  const longa = tags.find((t) => t.length > LIMITES.tags.tamanho);
  if (longa !== undefined) {
    return { campo: "tags", motivo: `Cada tag cabe em ${LIMITES.tags.tamanho} caracteres.` };
  }
  return null;
}

// A pasta é texto livre e opcional: vazia quer dizer "sem pasta". O teto é
// o de `obras_textos_check` (integridade.sql), medido já aparado.
export function conferirPasta(pasta: string): Recusa | null {
  if (pasta.trim().length > LIMITES.pasta.maximo) {
    return {
      campo: "pasta",
      motivo: `O nome da pasta cabe em ${LIMITES.pasta.maximo} caracteres.`,
    };
  }
  return null;
}

// Vírgula é o separador que a web usa, e é o que a pessoa já tem no dedo.
// Tag vazia e repetida saem aqui: o banco aceitaria as duas e a tela ficaria
// com duas etiquetas idênticas.
export function lerTags(texto: string): string[] {
  const vistas = new Set<string>();
  const saida: string[] = [];
  for (const bruta of texto.split(",")) {
    const tag = bruta.trim();
    if (tag === "" || vistas.has(tag.toLowerCase())) continue;
    vistas.add(tag.toLowerCase());
    saida.push(tag);
  }
  return saida;
}
