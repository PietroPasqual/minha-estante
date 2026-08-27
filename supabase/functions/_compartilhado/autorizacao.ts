// ============================================================
//  Quem pode chamar uma Edge Function
//
//  Pastas começadas por "_" não viram função no deploy: este arquivo é
//  importado pelas outras, e não publicado sozinho.
//
//  Aqui não há nada do Deno nem da rede de propósito — é o que permite
//  testar a regra sem publicar nada.
// ============================================================

/**
 * Comparação em tempo constante.
 *
 * `a === b` sai no primeiro caractere diferente, e quem chama muitas
 * vezes medindo o tempo descobre o segredo caractere a caractere. Aqui
 * o laço percorre tudo sempre.
 */
export function segredoConfere(recebido: unknown, esperado: unknown): boolean {
  // Segredo não configurado é recusa, e não liberação: uma função que
  // abre sozinha quando falta a variável de ambiente é uma porta que se
  // escancara justamente no dia em que alguém errou o deploy.
  if (typeof esperado !== "string" || esperado.length === 0) return false;
  if (typeof recebido !== "string") return false;

  // O tamanho vaza de qualquer jeito (o `!=` abaixo é sobre o conteúdo),
  // e comparar tamanhos diferentes byte a byte daria índice fora da
  // faixa. Compara-se contra o esperado, sempre do mesmo tamanho.
  let diferenca = recebido.length ^ esperado.length;
  for (let i = 0; i < esperado.length; i++) {
    diferenca |= recebido.charCodeAt(i % (recebido.length || 1)) ^ esperado.charCodeAt(i);
  }
  return diferenca === 0;
}

/** O cabeçalho que o agendamento manda. */
export const CABECALHO_CRON = "x-cron-secret";

/**
 * `null` quando pode passar; uma `Response` de recusa quando não.
 *
 * A recusa não diz por quê. "Segredo errado" e "segredo faltando" são
 * informação para quem está tentando adivinhar — para quem agendou, o
 * que importa é o 401 e o log do deploy.
 */
export function recusarSemSegredo(req: Request, esperado: string | undefined): Response | null {
  if (segredoConfere(req.headers.get(CABECALHO_CRON), esperado)) return null;
  return new Response(JSON.stringify({ erro: "não autorizado" }), {
    status: 401,
    headers: { "Content-Type": "application/json" },
  });
}
