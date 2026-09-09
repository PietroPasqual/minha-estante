// Um GoTrue de mentira na frente de um PostgREST de VERDADE.
// O que se testa é a RLS; o que se finge é só a emissão do token, que é
// exatamente o que o GoTrue faz.
import { createServer } from "node:http";
import { jwt } from "./gerar-jwt.mjs";

const SEGREDO = process.env.JWT_SECRET;
const CONTAS = {
  "sonda-a@exemplo.test": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  "sonda-b@exemplo.test": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
};

createServer(async (req, res) => {
  if (req.url.startsWith("/auth/v1/token")) {
    let corpo = "";
    for await (const p of req) corpo += p;
    const { email } = JSON.parse(corpo || "{}");
    const id = CONTAS[email];
    if (!id) {
      res.writeHead(400, { "content-type": "application/json" });
      return res.end(
        JSON.stringify({ error_description: "conta desconhecida" }),
      );
    }
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(
      JSON.stringify({
        access_token: jwt({ role: "authenticated", sub: id }, SEGREDO),
      }),
    );
  }
  // tudo o mais vai para o PostgREST, com o caminho sem o /rest/v1
  const alvo = "http://127.0.0.1:3001" + req.url.replace(/^\/rest\/v1/, "");
  let corpo = "";
  for await (const p of req) corpo += p;
  const r = await fetch(alvo, {
    method: req.method,
    headers: { ...req.headers, host: "127.0.0.1:3001" },
    body: ["GET", "HEAD"].includes(req.method) ? undefined : corpo,
  });
  const txt = await r.text();
  res.writeHead(r.status, {
    "content-type": r.headers.get("content-type") || "application/json",
  });
  res.end(txt);
}).listen(3000, "127.0.0.1", () => console.log("gateway em 3000"));
