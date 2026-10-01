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
  // Passo 9h (ADR 0034): `obras_textos_check`, `obras_temporada_check` e
  // `obras_volumes_forma_check`.
  link: { maximo: 2000 },
  capa: { maximo: 2000 },
  temporada: { minimo: 1, maximo: 99 },
  volumes: { maximo: 500 },
} as const;

export type Recusa = {
  campo:
    | "nome"
    | "capitulo"
    | "capituloInicial"
    | "capituloFinal"
    | "nota"
    | "tags"
    | "pasta"
    | "link"
    | "capa"
    | "temporada"
    | "volumes";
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
  campo: "capitulo" | "capituloInicial" | "capituloFinal" = "capitulo"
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

// ---------- o link de onde se acompanha (Passo 9h) ----------
// Texto livre, como na web: em produção, 9 dos 30 links nem são endereço
// ("onde você acompanha" escrito por extenso). O banco só limita o tamanho,
// e a tela só ABRE o que for endereço (ver `urlDoLink`).
export function conferirLink(link: string): Recusa | null {
  if (link.trim().length > LIMITES.link.maximo) {
    return { campo: "link", motivo: `O link cabe em ${LIMITES.link.maximo} caracteres.` };
  }
  return null;
}

// ---------- a capa colada à mão tem de ser https ----------
// O banco só limita o tamanho; o aparelho é mais estrito. O iOS e o Android
// recusam imagem por http sem exceção configurada, e um endereço que não é
// imagem nenhuma mostraria a capa quebrada para sempre. As 288 capas de
// produção são https (medido em 01/10).
export function conferirCapa(url: string): Recusa | null {
  const limpa = url.trim();
  if (!limpa) return null;
  if (limpa.length > LIMITES.capa.maximo) {
    return { campo: "capa", motivo: `O endereço cabe em ${LIMITES.capa.maximo} caracteres.` };
  }
  let valida = false;
  try {
    const u = new URL(limpa);
    valida = u.protocol === "https:" && u.hostname.includes(".");
  } catch {
    valida = false;
  }
  return valida
    ? null
    : { campo: "capa", motivo: "Cole o endereço da imagem, começando por https://." };
}

// A temporada é inteira, de 1 a 99. Vazia é "não é uma temporada só".
export function conferirTemporada(valor: number | null): Recusa | null {
  if (valor === null) return null;
  const { minimo, maximo } = LIMITES.temporada;
  if (!Number.isInteger(valor) || valor < minimo || valor > maximo) {
    return { campo: "temporada", motivo: `A temporada é um número de ${minimo} a ${maximo}.` };
  }
  return null;
}

export function conferirVolumes(mapa: readonly unknown[]): Recusa | null {
  if (mapa.length > LIMITES.volumes.maximo) {
    return { campo: "volumes", motivo: `O mapa cabe em ${LIMITES.volumes.maximo} faixas.` };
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
