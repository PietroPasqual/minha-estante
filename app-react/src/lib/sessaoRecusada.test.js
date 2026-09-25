import { describe, it, expect, vi } from "vitest";
import {
  criarFetchQueRenova,
  erroDoRelogio,
  avisoDoRelogio,
  lerCarga,
  JANELA_MS,
} from "./sessaoRecusada";

// Um JWT de verdade no formato (a assinatura não importa aqui: quem
// confere é o servidor).
// UTF-8 antes do base64, como num JWT de verdade (o `btoa` sozinho
// codifica em Latin-1, e "é" sairia com outro byte).
const b64url = (o) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o))))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
const jwt = (carga) => `${b64url({ alg: "ES256", typ: "JWT" })}.${b64url(carga)}.assinatura`;

const VELHO = jwt({ sub: "u1", role: "authenticated", iat: 1790208053, exp: 1790211653 });
const NOVO = jwt({ sub: "u1", role: "authenticated", iat: 1790295547, exp: 1790299147 });
const ANON = jwt({ role: "anon", iss: "supabase" });

const REST = "https://x.supabase.co/rest/v1/obras?select=*";
const com = (token, extra = {}) => ({
  method: "GET",
  headers: new Headers({ apikey: "chave", Authorization: `Bearer ${token}` }),
  ...extra,
});
const resposta = (status) => ({ status, ok: status < 400 });

// O servidor de mentira: recusa o token velho, aceita o novo.
const servidor = () =>
  vi.fn(async (_url, init) =>
    resposta(new Headers(init.headers).get("Authorization") === `Bearer ${NOVO}` ? 200 : 401)
  );

describe("o 401 de um token que o aparelho acha válido", () => {
  it("renova a sessão uma vez e repete o pedido com o token novo", async () => {
    const base = servidor();
    const renovar = vi.fn(async () => NOVO);
    const f = criarFetchQueRenova({ base, renovar });

    const r = await f(REST, com(VELHO));
    expect(r.status).toBe(200);
    expect(renovar).toHaveBeenCalledTimes(1);
    expect(base).toHaveBeenCalledTimes(2);
    const repetido = new Headers(base.mock.calls[1][1].headers);
    expect(repetido.get("Authorization")).toBe(`Bearer ${NOVO}`);
    // o resto do pedido vai igual
    expect(repetido.get("apikey")).toBe("chave");
    expect(base.mock.calls[1][0]).toBe(REST);
  });

  it("o corpo de um POST vai de novo, igual", async () => {
    const base = servidor();
    const f = criarFetchQueRenova({ base, renovar: async () => NOVO });
    const corpo = JSON.stringify({ nome: "Mr. Robot", tipo: "serie" });
    await f(
      "https://x.supabase.co/functions/v1/buscar-tmdb",
      com(VELHO, { method: "POST", body: corpo })
    );
    expect(base.mock.calls[1][1].body).toBe(corpo);
    expect(base.mock.calls[1][1].method).toBe("POST");
  });

  it("vários pedidos recusados juntos esperam a MESMA renovação", async () => {
    const base = servidor();
    let soltar;
    const renovar = vi.fn(() => new Promise((r) => (soltar = () => r(NOVO))));
    const f = criarFetchQueRenova({ base, renovar });

    const pedidos = [f(REST, com(VELHO)), f(REST, com(VELHO)), f(REST, com(VELHO))];
    await vi.waitFor(() => expect(renovar).toHaveBeenCalled());
    soltar();
    const rs = await Promise.all(pedidos);
    expect(rs.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(renovar).toHaveBeenCalledTimes(1);
  });

  it("um pedido que saiu antes da renovação usa a que já aconteceu", async () => {
    const base = servidor();
    const renovar = vi.fn(async () => NOVO);
    const f = criarFetchQueRenova({ base, renovar });
    await f(REST, com(VELHO));
    // chega depois, ainda com o token velho
    const r = await f(REST, com(VELHO));
    expect(r.status).toBe(200);
    expect(renovar).toHaveBeenCalledTimes(1);
  });

  it("o token renovado recusado logo em seguida não vira laço", async () => {
    const base = vi.fn(async () => resposta(401)); // recusa tudo
    const renovar = vi.fn(async () => NOVO);
    const f = criarFetchQueRenova({ base, renovar });
    expect((await f(REST, com(VELHO))).status).toBe(401);
    expect((await f(REST, com(NOVO))).status).toBe(401);
    expect(renovar).toHaveBeenCalledTimes(1);
  });

  it("passada a janela, o token renovado que venceu pode renovar de novo", async () => {
    // relógio um dia atrás: o token novo vence em 1 h no servidor, e o
    // aparelho acha que ele vale por 25
    let t = 0;
    const base = vi.fn(async () => resposta(401));
    const renovar = vi.fn(async () => NOVO);
    const f = criarFetchQueRenova({ base, renovar, agora: () => t });
    await f(REST, com(VELHO));
    t += JANELA_MS + 1;
    await f(REST, com(NOVO));
    expect(renovar).toHaveBeenCalledTimes(2);
  });

  it("renovação que falha devolve o 401 como veio", async () => {
    const base = servidor();
    const f = criarFetchQueRenova({ base, renovar: async () => null });
    expect((await f(REST, com(VELHO))).status).toBe(401);
    expect(base).toHaveBeenCalledTimes(1);
  });

  it("renovação que lança também devolve o 401, sem estourar", async () => {
    const base = servidor();
    const f = criarFetchQueRenova({
      base,
      renovar: async () => {
        throw new Error("Refresh Token Not Found");
      },
    });
    expect((await f(REST, com(VELHO))).status).toBe(401);
  });
});

describe("o que NÃO é renovado", () => {
  it("resposta que não é 401 passa direto", async () => {
    const base = vi.fn(async () => resposta(403));
    const renovar = vi.fn();
    const f = criarFetchQueRenova({ base, renovar });
    expect((await f(REST, com(VELHO))).status).toBe(403);
    expect(renovar).not.toHaveBeenCalled();
  });

  it("as rotas de login usam este fetch, e não se renovam por ele", async () => {
    const base = vi.fn(async () => resposta(401));
    const renovar = vi.fn();
    const f = criarFetchQueRenova({ base, renovar });
    await f("https://x.supabase.co/auth/v1/token?grant_type=refresh_token", com(VELHO));
    expect(renovar).not.toHaveBeenCalled();
  });

  it("pedido anônimo (chave pública antiga, JWT de `anon`)", async () => {
    const base = vi.fn(async () => resposta(401));
    const renovar = vi.fn();
    const f = criarFetchQueRenova({ base, renovar });
    await f(REST, com(ANON));
    await f(REST, com("sb_publishable_abc123"));
    await f(REST, { headers: new Headers({ apikey: "chave" }) });
    expect(renovar).not.toHaveBeenCalled();
  });

  it("corpo que não dá para mandar duas vezes (stream)", async () => {
    const base = vi.fn(async () => resposta(401));
    const renovar = vi.fn(async () => NOVO);
    const f = criarFetchQueRenova({ base, renovar });
    await f(REST, com(VELHO, { method: "POST", body: new ReadableStream() }));
    expect(renovar).not.toHaveBeenCalled();
    expect(base).toHaveBeenCalledTimes(1);
  });
});

describe("o relógio do aparelho, medido pelo token novo", () => {
  const iat = 1790295547;
  const token = jwt({ sub: "u1", role: "authenticated", iat });

  it("um dia atrás é -86400 s, e o aviso diz 24 h atrasado", () => {
    const dif = erroDoRelogio(token, (iat - 86400) * 1000);
    expect(dif).toBe(-86400);
    expect(avisoDoRelogio(dif)).toMatch(/24 h atrasado/);
  });

  it("adiantado também é dito, em minutos quando é pouco", () => {
    const dif = erroDoRelogio(token, (iat + 20 * 60) * 1000);
    expect(dif).toBe(1200);
    expect(avisoDoRelogio(dif)).toMatch(/20 min adiantado/);
  });

  it("dentro da folga de 5 min não é erro", () => {
    expect(erroDoRelogio(token, (iat + 299) * 1000)).toBe(0);
    expect(erroDoRelogio(token, (iat - 30) * 1000)).toBe(0);
  });

  it("token ilegível ou sem `iat` não inventa relógio errado", () => {
    expect(erroDoRelogio("lixo", 0)).toBe(0);
    expect(erroDoRelogio(null, 0)).toBe(0);
    expect(erroDoRelogio(jwt({ sub: "u1" }), 0)).toBe(0);
  });

  it("lê a carga de um JWT com acento e base64url", () => {
    expect(lerCarga(jwt({ nome: "Sérgio_?>" }))).toEqual({ nome: "Sérgio_?>" });
    expect(lerCarga("sb_publishable_x")).toBeNull();
  });
});
