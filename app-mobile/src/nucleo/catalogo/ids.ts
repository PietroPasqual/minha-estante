// ---------- TUDO VIRA STRING ----------
// A regra mais importante e a menos óbvia. O AniList devolve id inteiro
// (30002), o MangaDex devolve uuid em texto, e o MangaUpdates ora um, ora
// outro. Numa coluna `ids_externos jsonb`, o Postgres trata 30002 e "30002"
// como valores DIFERENTES — passariam pelo índice único como se fossem duas
// obras distintas, e o catálogo canônico nasceria duplicado.
export function idExterno(valor: unknown): string | null {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === "object") return null;
  if (typeof valor === "number" && !Number.isFinite(valor)) return null;

  const s = String(valor).trim();
  // "0" é id de verdade em lugar nenhum, e é o que aparece quando a fonte
  // devolve campo vazio já convertido para número.
  return !s || s === "0" ? null : s;
}

// O `links` do MangaDex é irregular: às vezes o id puro, às vezes a URL
// inteira, dependendo da época em que a entrada foi criada. Guardar a URL
// como se fosse id faria duas entradas da mesma obra nunca se encontrarem.
export function idDeLink(valor: unknown): string | null {
  const s = idExterno(valor);
  if (!s || !s.includes("://")) return s;

  try {
    const u = new URL(s);
    const daQuery = u.searchParams.get("id");
    if (daQuery) return idExterno(daQuery);

    const ultimo = u.pathname.split("/").filter(Boolean).pop() ?? "";
    return idExterno(ultimo.replace(/\.html?$/i, ""));
  } catch {
    return s; // URL torta: melhor guardar como veio do que perder o dado
  }
}

// Tira as chaves vazias em vez de deixá-las com null: num jsonb, a chave
// presente com null e a chave ausente respondem diferente ao operador `?`
// que o índice parcial de `midias` usa.
export function soPreenchidos(ids: Record<string, string | null>): Record<string, string> {
  const saida: Record<string, string> = {};
  for (const [chave, valor] of Object.entries(ids)) {
    if (valor) saida[chave] = valor;
  }
  return saida;
}
