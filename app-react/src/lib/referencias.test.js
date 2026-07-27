import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => ({ ...o, id: "novo" })),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  inicioSemana: (d) => d,
}));

import { useStore } from "../store/useStore";

// Estes testes protegem a otimização do Card: ele só redesenha quando a
// PRÓPRIA obra muda. Isso só funciona se o store preservar a referência
// das obras não alteradas — se alguém trocar por um .map() que recria
// tudo, o ganho desaparece silenciosamente e estes testes avisam.
describe("store preserva referências (base da memoização do Card)", () => {
  beforeEach(() => {
    useStore.setState({
      obras: [
        { id: "1", name: "A", chapter: 1, favorite: false, status: "lendo" },
        { id: "2", name: "B", chapter: 5, favorite: false, status: "lendo" },
        { id: "3", name: "C", chapter: 9, favorite: false, status: "lendo" },
      ],
    });
  });

  it("mudar capítulo de uma obra não recria as outras", async () => {
    const antes = useStore.getState().obras;
    await useStore.getState().mudarCap("2", +1);
    const depois = useStore.getState().obras;

    expect(depois[1]).not.toBe(antes[1]);   // a alterada é nova
    expect(depois[0]).toBe(antes[0]);       // as outras seguem idênticas
    expect(depois[2]).toBe(antes[2]);
  });

  it("favoritar não recria as outras obras", async () => {
    const antes = useStore.getState().obras;
    await useStore.getState().toggleFavorito("1");
    const depois = useStore.getState().obras;

    expect(depois[0]).not.toBe(antes[0]);
    expect(depois[1]).toBe(antes[1]);
    expect(depois[2]).toBe(antes[2]);
  });

  it("mudar status não recria as outras obras", async () => {
    const antes = useStore.getState().obras;
    await useStore.getState().mudarStatus("3", "finalizado");
    const depois = useStore.getState().obras;

    expect(depois[2]).not.toBe(antes[2]);
    expect(depois[0]).toBe(antes[0]);
    expect(depois[1]).toBe(antes[1]);
  });
});
