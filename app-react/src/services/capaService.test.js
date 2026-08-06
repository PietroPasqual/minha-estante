import { describe, it, expect, beforeEach, vi } from "vitest";

const remove = vi.fn(async () => ({ error: null }));
vi.mock("../lib/supabase", () => ({
  sb: { storage: { from: () => ({ remove, upload: vi.fn(), getPublicUrl: vi.fn() }) } },
}));

import { caminhoDaCapa, apagarCapa } from "./capaService";

const URL_BASE = "https://abc.supabase.co/storage/v1/object/public/capas";

// A segurança toda mora aqui: só é apagável o arquivo que está no nosso
// bucket E dentro da pasta de quem pediu. Um link colado de fora, uma
// capa vinda da API do MangaDex ou o arquivo de outra pessoa não são
// nossos para apagar — e um erro aqui apagaria capa alheia.
describe("de quem é a capa", () => {
  it("arquivo na própria pasta: apagável", () => {
    expect(caminhoDaCapa(`${URL_BASE}/u1/123-abc.jpg`, "u1")).toBe("u1/123-abc.jpg");
  });

  it("arquivo na pasta de outra pessoa: intocável", () => {
    expect(caminhoDaCapa(`${URL_BASE}/u2/123-abc.jpg`, "u1")).toBeNull();
  });

  it("id que só começa igual não conta como a mesma pasta", () => {
    expect(caminhoDaCapa(`${URL_BASE}/u12/123-abc.jpg`, "u1")).toBeNull();
  });

  it("link colado de fora: intocável", () => {
    expect(caminhoDaCapa("https://site-qualquer.com/u1/capa.jpg", "u1")).toBeNull();
    expect(caminhoDaCapa("https://uploads.mangadex.org/covers/x/u1/y.jpg", "u1")).toBeNull();
  });

  it("outro bucket nosso não é o de capas", () => {
    expect(
      caminhoDaCapa("https://abc.supabase.co/storage/v1/object/public/avatars/u1/f.jpg", "u1")
    ).toBeNull();
  });

  it("ignora a query string do link", () => {
    expect(caminhoDaCapa(`${URL_BASE}/u1/123-abc.jpg?token=xyz`, "u1")).toBe("u1/123-abc.jpg");
  });

  it("desfaz o escape do nome", () => {
    expect(caminhoDaCapa(`${URL_BASE}/u1/a%20b.jpg`, "u1")).toBe("u1/a b.jpg");
  });

  it("entrada estranha não vira caminho", () => {
    expect(caminhoDaCapa(null, "u1")).toBeNull();
    expect(caminhoDaCapa("", "u1")).toBeNull();
    expect(caminhoDaCapa(`${URL_BASE}/u1/f.jpg`, null)).toBeNull();
    expect(caminhoDaCapa(`${URL_BASE}/u1/f.jpg`, undefined)).toBeNull();
  });
});

describe("apagar a capa", () => {
  beforeEach(() => {
    remove.mockClear();
    remove.mockResolvedValue({ error: null });
  });

  it("apaga só o arquivo daquela obra", async () => {
    expect(await apagarCapa(`${URL_BASE}/u1/123-abc.jpg`, "u1")).toBe(true);
    expect(remove).toHaveBeenCalledWith(["u1/123-abc.jpg"]);
  });

  it("não chama o banco para arquivo que não é nosso", async () => {
    expect(await apagarCapa("https://outro.site/capa.jpg", "u1")).toBe(false);
    expect(remove).not.toHaveBeenCalled();
  });

  it("falha na exclusão não estoura", async () => {
    remove.mockRejectedValue(new Error("sem permissão"));
    expect(await apagarCapa(`${URL_BASE}/u1/f.jpg`, "u1")).toBe(false);
  });

  it("erro devolvido pelo Supabase vira falso, não exceção", async () => {
    remove.mockResolvedValue({ error: { message: "não permitido" } });
    expect(await apagarCapa(`${URL_BASE}/u1/f.jpg`, "u1")).toBe(false);
  });
});
