import { describe, it, expect, vi, beforeEach } from "vitest";

const importarObras = vi.hoisted(() => vi.fn());
vi.mock("../services/importService", () => ({ importarObras: (...a) => importarObras(...a) }));

import { trazerObrasDaDemonstracao } from "./trazerDemonstracao";

const loja = (estado) => {
  let s = { setObras: (obras) => (s = { ...s, obras }), mostrarToast: vi.fn(), ...estado };
  return { getState: () => s };
};

beforeEach(() => vi.clearAllMocks());

describe("trazer as obras da demonstração", () => {
  it("cria na conta só o que ainda não está na estante", async () => {
    importarObras.mockImplementation(async (itens) => ({
      criadas: itens.map((i, n) => ({ ...i.obra, id: "novo" + n })),
      falhas: 0,
    }));
    const store = loja({
      user: { id: "u1" },
      obras: [{ id: "a", name: "Berserk", tipo: "manga" }],
    });
    await trazerObrasDaDemonstracao(
      [
        { name: "Berserk", tipo: "manga", status: "lendo", chapter: 3 },
        { name: "Frieren", tipo: "anime", status: "comecar", chapter: 0 },
      ],
      store
    );
    expect(importarObras.mock.calls[0][0].map((i) => i.obra.name)).toEqual(["Frieren"]);
    expect(store.getState().obras.map((o) => o.name)).toEqual(["Frieren", "Berserk"]);
    expect(store.getState().mostrarToast).toHaveBeenCalledWith(
      "A obra da demonstração está na sua estante."
    );
  });

  it("se tudo já estava lá, não grava nada e avisa", async () => {
    const store = loja({
      user: { id: "u1" },
      obras: [{ id: "a", name: "Berserk", tipo: "manga" }],
    });
    await trazerObrasDaDemonstracao([{ name: "Berserk", tipo: "manga", status: "lendo" }], store);
    expect(importarObras).not.toHaveBeenCalled();
    expect(store.getState().mostrarToast).toHaveBeenCalledWith(
      "Essas obras já estavam na sua estante."
    );
  });
});
