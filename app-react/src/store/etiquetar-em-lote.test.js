import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

import { useStore } from "./useStore";

// ---------- etiquetar em lote ----------
// A tag SOMA à lista de cada obra; obra que já tem a tag não muda.
beforeEach(() =>
  useStore.setState({
    user: { id: "u1" },
    obras: [
      { id: "a", name: "A", tags: ["acao"] },
      { id: "b", name: "B", tags: ["shounen"] },
      { id: "c", name: "C", tags: [] },
    ],
    selecionadas: ["a", "b"],
    mostrarToast: vi.fn(),
  })
);

describe("etiquetarEmLote", () => {
  it("soma a tag às marcadas, sem # e em minúsculas, e limpa a seleção", async () => {
    await useStore.getState().etiquetarEmLote("#Shounen");
    const tags = Object.fromEntries(useStore.getState().obras.map((o) => [o.id, o.tags]));
    expect(tags).toEqual({ a: ["acao", "shounen"], b: ["shounen"], c: [] });
    expect(useStore.getState().selecionadas).toEqual([]);
  });

  // "Shounen" e "shounen" são a mesma tag (lib/tags.js): a obra que já
  // tinha não ganha a segunda grafia, e a que não tinha recebe a grafia
  // que a estante já usa.
  it("já tem em outra grafia conta como já tem, e a tag sai como a estante escreve", async () => {
    useStore.setState({
      obras: [
        { id: "a", name: "A", tags: ["Shounen"] },
        { id: "b", name: "B", tags: [] },
      ],
      selecionadas: ["a", "b"],
    });
    await useStore.getState().etiquetarEmLote("shounen");
    const tags = Object.fromEntries(useStore.getState().obras.map((o) => [o.id, o.tags]));
    expect(tags).toEqual({ a: ["Shounen"], b: ["Shounen"] });
  });

  it("se todas já tinham, só avisa", async () => {
    useStore.setState({ selecionadas: ["b"] });
    await useStore.getState().etiquetarEmLote("shounen");
    expect(useStore.getState().mostrarToast).toHaveBeenCalledWith("Todas já tinham #shounen.");
  });
});
