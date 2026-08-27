// ============================================================
//  O que a buscar-mangadex aceita repassar
//
//  A função recebe um `path` de quem chama. Sem conferir, ela vira um
//  proxy aberto: qualquer pessoa logada manda o servidor buscar o que
//  quiser, com o IP e o nome do projeto — e o `path` poderia sair da
//  api.mangadex.org por caminho relativo (`/../`) ou por barra dupla
//  (`//outro.site/x`, que o `URL` lê como troca de host).
//
//  Lista de ACEITE, e não de recusa: são três formas de consulta, e o
//  app não tem uma quarta. O que não está aqui não passa.
// ============================================================

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// As três rotas, como o `capitulosService.js` as monta.
const ROTAS: RegExp[] = [
  /^\/manga$/, // busca por título
  /^\/manga\/[^/]+\/aggregate$/, // volumes e capítulos por volume
  /^\/manga\/[^/]+\/feed$/, // último capítulo publicado
];

// Os parâmetros que o app usa. Um `[]` no nome é a convenção do
// MangaDex para lista repetida (`contentRating[]=safe&...`).
const PARAMETROS = new Set([
  "limit",
  "title",
  "order[relevance]",
  "order[chapter]",
  "contentRating[]",
  "includes[]",
  "translatedLanguage[]",
]);

const LIMITE_MAX = 20;
const TITULO_MAX = 120;

/**
 * O caminho normalizado quando serve; `null` quando não.
 *
 * Devolve o caminho RECONSTRUÍDO a partir do que foi aceito, e não o
 * texto que chegou: assim o que vai para a `fetch` é exatamente o que
 * passou pela conferência, e não uma versão parecida dele.
 */
export function caminhoPermitido(bruto: unknown): string | null {
  if (typeof bruto !== "string" || !bruto.startsWith("/") || bruto.startsWith("//")) return null;
  if (bruto.length > 600) return null;

  // Base descartável: interessa o que o `URL` faz com o texto, que é o
  // mesmo que a `fetch` faria.
  let url: URL;
  try {
    url = new URL(bruto, "https://api.mangadex.org");
  } catch {
    return null;
  }
  // `/../` e `%2e%2e` viram outro caminho depois de normalizados; se o
  // resultado não bate com o que chegou, alguém está tentando sair.
  if (url.origin !== "https://api.mangadex.org") return null;

  const rota = url.pathname;
  if (!ROTAS.some((r) => r.test(rota))) return null;

  // O id da obra é UUID, sempre. Sem isto, `/manga/qualquer-coisa/feed`
  // passaria.
  const partes = rota.split("/");
  if (partes.length === 4 && !UUID.test(partes[2])) return null;

  const saida = new URLSearchParams();
  for (const [chave, valor] of url.searchParams) {
    if (!PARAMETROS.has(chave)) return null;
    if (chave === "limit") {
      const n = Number(valor);
      if (!Number.isInteger(n) || n < 1 || n > LIMITE_MAX) return null;
      saida.append(chave, String(n));
      continue;
    }
    if (chave === "title" && valor.length > TITULO_MAX) {
      saida.append(chave, valor.slice(0, TITULO_MAX));
      continue;
    }
    saida.append(chave, valor);
  }

  const busca = saida.toString();
  return busca ? `${rota}?${busca}` : rota;
}
