// ---------- O gerador dos vetores da renovação no 401 ----------
// Ver docs/decisoes/0007. Roda o `criarFetchQueRenova` da WEB contra um
// servidor e um relógio de mentira, cenário por cenário, e grava o que
// aconteceu: com que token cada pedido saiu, quantas vezes a sessão foi
// renovada e com que status cada um voltou. O porte do app roda os mesmos
// cenários e tem de produzir o mesmo rastro (sessao.test.ts).
//
// Os tokens vão como DESCRITORES ("A1" = conta A, primeiro token; "anon";
// "publicavel"), e não como JWT: cada lado monta o próprio JWT a partir do
// descritor, e o rastro volta em descritores. Assim o repositório não
// guarda nada com cara de credencial.
//
//   cd app-react
//   npx esbuild src/lib/sessaoRecusada.js --bundle --format=esm --platform=node \
//     --outdir=/tmp/claude-0/web
//   node ../app-mobile/src/nucleo/vetores/gerar-sessao.mjs

import { Buffer } from "node:buffer";
import { writeFileSync } from "node:fs";

import { JANELA_MS, criarFetchQueRenova } from "/tmp/claude-0/web/sessaoRecusada.js";

const REST = "/rest/v1/obras?select=id";

// Um pedido: `grupo` junta pedidos que saem AO MESMO TEMPO; grupos rodam em
// ordem, cada um no instante `em` (ms) do relógio de mentira.
const p = (grupo, em, token, extra = {}) => ({ grupo, em, token, url: REST, ...extra });

const cenarios = [
  {
    nome: "token aceito passa direto, sem renovar",
    validos: ["A1"],
    renovacoes: [],
    pedidos: [p(1, 0, "A1")],
  },
  {
    nome: "401 com token de usuário: renova uma vez e repete com o novo",
    validos: ["A2"],
    renovacoes: ["A2"],
    pedidos: [p(1, 0, "A1")],
  },
  {
    nome: "o corpo de um POST vai de novo na repetição",
    validos: ["A2"],
    renovacoes: ["A2"],
    pedidos: [p(1, 0, "A1", { corpo: "texto" })],
  },
  {
    nome: "renovação que devolve nada: fica o 401",
    validos: ["A2"],
    renovacoes: [null],
    pedidos: [p(1, 0, "A1")],
  },
  {
    nome: "renovação que estoura: fica o 401, sem estourar junto",
    validos: ["A2"],
    renovacoes: ["erro"],
    pedidos: [p(1, 0, "A1")],
  },
  {
    nome: "renovação que devolve o MESMO token: fica o 401",
    validos: [],
    renovacoes: ["A1"],
    pedidos: [p(1, 0, "A1")],
  },
  {
    nome: "vários pedidos recusados juntos esperam a MESMA renovação",
    validos: ["A2"],
    renovacoes: ["A2", "A3"],
    pedidos: [p(1, 0, "A1"), p(1, 0, "A1"), p(1, 0, "A1")],
  },
  {
    nome: "pedido que saiu com o token já trocado usa a troca, sem renovar",
    validos: ["A2"],
    renovacoes: ["A2", "A3"],
    pedidos: [p(1, 0, "A1"), p(2, 5_000, "A1")],
  },
  {
    nome: "o token recém-renovado que volta 401 não renova de novo (sem laço)",
    validos: [],
    renovacoes: ["A2", "A3"],
    pedidos: [p(1, 0, "A1"), p(2, 10_000, "A2")],
  },
  {
    nome: "passada a janela, o renovado que venceu pode renovar de novo",
    validos: ["A3"],
    renovacoes: ["A2", "A3"],
    pedidos: [p(1, 0, "A1"), p(2, JANELA_MS + 1, "A2")],
  },
  {
    nome: "B recusado depois da renovação de A renova a sessão de B",
    validos: ["A2", "B2"],
    renovacoes: ["A2", "B2"],
    pedidos: [p(1, 0, "A1"), p(2, 1_000, "B1")],
  },
  {
    nome: "pedido de A que volta depois da troca não é repetido com a sessão de B",
    validos: [],
    renovacoes: ["B2"],
    pedidos: [p(1, 0, "A1")],
  },
  {
    nome: "renovação em voo de uma conta não serve ao pedido da outra",
    validos: [],
    renovacoes: ["A2"],
    pedidos: [p(1, 0, "A1"), p(1, 0, "B1")],
  },
  {
    nome: "as rotas de login não se renovam por este fetch",
    validos: [],
    renovacoes: ["A2"],
    pedidos: [p(1, 0, "A1", { url: "/auth/v1/token?grant_type=refresh_token" })],
  },
  {
    nome: "pedido anônimo (JWT de anon) não renova",
    validos: [],
    renovacoes: ["A2"],
    pedidos: [p(1, 0, "anon")],
  },
  {
    nome: "chave publicável (nem é JWT) não renova",
    validos: [],
    renovacoes: ["A2"],
    pedidos: [p(1, 0, "publicavel")],
  },
  {
    nome: "pedido sem token não renova",
    validos: [],
    renovacoes: ["A2"],
    pedidos: [p(1, 0, null)],
  },
  {
    nome: "corpo que não dá para mandar duas vezes (stream) não repete",
    validos: ["A2"],
    renovacoes: ["A2"],
    pedidos: [p(1, 0, "A1", { corpo: "stream" })],
  },
  {
    nome: "um Request já montado não é repetido",
    validos: ["A2"],
    renovacoes: ["A2"],
    pedidos: [p(1, 0, "A1", { endereco: "request" })],
  },
];

// ---------- o executor (o teste do app tem uma cópia dele) ----------
const b64url = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
function fazerToken(descritor) {
  if (descritor === "publicavel") return "sb_publishable_de_teste";
  if (descritor === "anon") return `${b64url({ alg: "ES256" })}.${b64url({ role: "anon" })}.x`;
  const carga = {
    sub: `conta-${descritor[0]}`,
    role: "authenticated",
    n: Number(descritor.slice(1)),
  };
  return `${b64url({ alg: "ES256" })}.${b64url(carga)}.x`;
}

async function rodar(criar, cenario) {
  const tokens = new Map();
  const tk = (d) => {
    if (d === null) return null;
    if (!tokens.has(d)) tokens.set(d, fazerToken(d));
    return tokens.get(d);
  };
  const descritorDe = (t) => {
    for (const [d, s] of tokens) if (s === t) return d;
    return t === null ? null : "?";
  };
  const validos = new Set(cenario.validos.map(tk));
  const renovacoes = [...cenario.renovacoes];
  let renovadas = 0;
  let agora = 0;
  const enviados = cenario.pedidos.map(() => []);

  const base = async (input, init) => {
    const h = new Headers(init && init.headers);
    const i = Number(h.get("x-pedido"));
    const auth = h.get("Authorization");
    const token = auth && auth.startsWith("Bearer ") ? auth.slice(7) : null;
    enviados[i].push(descritorDe(token));
    return { status: validos.has(token) ? 200 : 401 };
  };
  const renovar = async () => {
    renovadas += 1;
    const r = renovacoes.shift();
    if (r === "erro") throw new Error("a renovação falhou");
    return r === undefined || r === null ? null : tk(r);
  };
  const f = criar({ renovar, base, agora: () => agora });

  const status = [];
  const grupos = [...new Set(cenario.pedidos.map((x) => x.grupo))];
  for (const g of grupos) {
    const doGrupo = cenario.pedidos.map((x, i) => [x, i]).filter(([x]) => x.grupo === g);
    agora = doGrupo[0][0].em;
    const res = await Promise.all(
      doGrupo.map(([x, i]) => {
        const headers = { "x-pedido": String(i) };
        if (x.token !== null) headers.Authorization = `Bearer ${tk(x.token)}`;
        const corpo =
          x.corpo === "stream" ? new ReadableStream() : x.corpo === "texto" ? '{"a":1}' : undefined;
        const init = { method: corpo ? "POST" : "GET", headers, ...(corpo ? { body: corpo } : {}) };
        const url = `https://exemplo.supabase.co${x.url}`;
        return f(x.endereco === "request" ? new Request(url) : url, init);
      })
    );
    doGrupo.forEach(([, i], k) => (status[i] = res[k].status));
  }
  return { pedidos: enviados.map((e, i) => ({ enviados: e, status: status[i] })), renovadas };
}

const saida = {
  gerado_de: "app-react/src/lib/sessaoRecusada.js",
  gerado_em: new Date().toISOString().slice(0, 10),
  janela_ms: JANELA_MS,
  cenarios: [],
};
for (const c of cenarios) {
  saida.cenarios.push({ ...c, esperado: await rodar(criarFetchQueRenova, c) });
}

writeFileSync(new URL("./sessao.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(`sessao.json: ${saida.cenarios.length} cenários`);
