// ============================================================
//  Roda as Edge Functions do repositório (supabase/functions/*/index.ts)
//  num servidor Deno só, sem mudar uma linha delas.
//
//  Cada função chama `Deno.serve(handler)` ao ser importada. Aqui o
//  `Deno.serve` é interceptado durante o import para GUARDAR o handler de
//  cada uma; depois um servidor único roteia `/<nome>` para o handler certo.
//
//  Uma função que falha ao importar (ex.: avisar-capitulos sem as chaves
//  VAPID) fica de fora e é registrada no log — não derruba as outras.
// ============================================================
type Handler = (req: Request) => Response | Promise<Response>;

const DIR = Deno.env.get("FUNCOES_DIR") ?? "/app/functions";
const PORTA = Number(Deno.env.get("PORT") ?? 9000);
const handlers = new Map<string, Handler>();

const serveOriginal = Deno.serve;
let carregando = "";

// deno-lint-ignore no-explicit-any
(Deno as any).serve = (a: any, b?: any) => {
  const h: Handler | undefined =
    typeof a === "function" ? a : typeof b === "function" ? b : a?.handler;
  if (h) handlers.set(carregando, h);
  return { finished: Promise.resolve(), shutdown: () => Promise.resolve(), ref() {}, unref() {}, addr: { transport: "tcp", hostname: "0.0.0.0", port: PORTA } };
};

for await (const e of Deno.readDir(DIR)) {
  if (!e.isDirectory || e.name.startsWith("_")) continue;
  carregando = e.name;
  try {
    await import(`file://${DIR}/${e.name}/index.ts`);
    if (!handlers.has(e.name)) console.error(`[funcoes] ${e.name}: não registrou handler`);
  } catch (err) {
    console.error(`[funcoes] ${e.name}: NÃO carregou — ${(err as Error).message}`);
  }
}
// deno-lint-ignore no-explicit-any
(Deno as any).serve = serveOriginal;

console.log(`[funcoes] no ar: ${[...handlers.keys()].sort().join(", ") || "(nenhuma)"}`);

serveOriginal({ port: PORTA, hostname: "0.0.0.0" }, async (req) => {
  const nome = new URL(req.url).pathname.split("/").filter(Boolean)[0] ?? "";
  if (nome === "saude") return new Response("ok");
  const h = handlers.get(nome);
  if (!h) return new Response(JSON.stringify({ message: "Function not found" }), { status: 404, headers: { "content-type": "application/json" } });
  try {
    return await h(req);
  } catch (err) {
    console.error(`[funcoes] ${nome}:`, err);
    return new Response(JSON.stringify({ message: "Erro interno" }), { status: 500, headers: { "content-type": "application/json" } });
  }
});
