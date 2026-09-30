import { describe, it, expect, vi } from "vitest";

// ---------- o cliente do app usa o fetch que renova ----------
// A regra mora em lib/sessaoRecusada.js e tem teste lá. Aqui só se
// confere a LIGAÇÃO: sem o `global.fetch`, a regra existiria e nenhum
// pedido do app passaria por ela.
const refreshSession = vi.hoisted(() => vi.fn());
const criado = vi.hoisted(() => ({ opcoes: null }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: (_url, _chave, opcoes) => {
    criado.opcoes = opcoes;
    return { auth: { refreshSession } };
  },
}));

const b64url = (o) =>
  btoa(JSON.stringify(o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const jwt = (c) => `${b64url({ alg: "ES256" })}.${b64url(c)}.x`;
const VELHO = jwt({ sub: "u1", role: "authenticated", iat: 1, exp: 2 });
const NOVO = jwt({ sub: "u1", role: "authenticated", iat: 3, exp: 4 });

describe("o cliente do Supabase", () => {
  it("passa todo pedido pelo fetch que renova, e renova pela sessão do Auth", async () => {
    await import("./supabase");
    const f = criado.opcoes?.global?.fetch;
    expect(typeof f).toBe("function");

    refreshSession.mockResolvedValue({ data: { session: { access_token: NOVO } }, error: null });
    const rede = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({ status: 401 })
      .mockResolvedValueOnce({ status: 200 });
    const r = await f("https://x.supabase.co/rest/v1/obras", {
      headers: new Headers({ Authorization: `Bearer ${VELHO}` }),
    });
    expect(r.status).toBe(200);
    expect(refreshSession).toHaveBeenCalledTimes(1);
    expect(new Headers(rede.mock.calls[1][1].headers).get("Authorization")).toBe(`Bearer ${NOVO}`);
    rede.mockRestore();
  });
});
