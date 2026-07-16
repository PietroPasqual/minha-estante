import { describe, it, expect, beforeEach, vi } from "vitest";

// Mock da camada de serviço: os testes do store não devem tocar o Supabase real.
vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async () => ({})),
  removerObra: vi.fn(async () => {}),
}));

import { useStore } from "./useStore";

// ---------- Testes do store (Zustand) ----------

describe("useStore", () => {
  beforeEach(() => {
    // reseta o estado antes de cada teste
    useStore.setState({
      obras: [
        { id: "1", chapter: 5, favorite: false },
        { id: "2", chapter: 10, favorite: true },
      ],
      tab: "todos",
    });
  });

  it("atualizarCap incrementa o capítulo", async () => {
    await useStore.getState().atualizarCap("1", +1);
    const obra = useStore.getState().obras.find((o) => o.id === "1");
    expect(obra.chapter).toBe(6);
  });

  it("atualizarCap não deixa capítulo negativo", async () => {
    useStore.setState({ obras: [{ id: "1", chapter: 0, favorite: false }] });
    await useStore.getState().atualizarCap("1", -1);
    const obra = useStore.getState().obras.find((o) => o.id === "1");
    expect(obra.chapter).toBe(0);
  });

  it("toggleFavorito inverte o favorito", async () => {
    await useStore.getState().toggleFavorito("1");
    const obra = useStore.getState().obras.find((o) => o.id === "1");
    expect(obra.favorite).toBe(true);
  });

  it("setTab muda a aba ativa", () => {
    useStore.getState().setTab("favoritos");
    expect(useStore.getState().tab).toBe("favoritos");
  });
});
