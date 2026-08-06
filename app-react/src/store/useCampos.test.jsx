import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, act } from "@testing-library/react";

vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

import { useStore } from "./useStore";
import { useCampos } from "./useCampos";

// O ganho todo do atalho é este: mexer num campo que o componente não
// pediu não pode redesenhá-lo. Sem o teste, alguém troca useCampos por
// useStore() de novo e ninguém percebe — a tela continua certa, só fica
// lenta em silêncio.
describe("useCampos assina só o que foi pedido", () => {
  beforeEach(() => useStore.setState({ aba: "todos", busca: "", toast: null }));
  afterEach(cleanup);

  const contar = (chaves) => {
    const desenhos = { n: 0 };
    const Espia = () => {
      const c = useCampos(...chaves);
      desenhos.n++;
      return <i>{String(c.aba)}</i>;
    };
    render(<Espia />);
    return desenhos;
  };

  it("redesenha quando o campo pedido muda", () => {
    const d = contar(["aba"]);
    const antes = d.n;
    act(() => useStore.setState({ aba: "lendo" }));
    expect(d.n).toBe(antes + 1);
  });

  it("não redesenha quando muda outro campo", () => {
    const d = contar(["aba"]);
    const antes = d.n;
    act(() => useStore.setState({ toast: { msg: "oi" } }));
    act(() => useStore.setState({ busca: "berserk" }));
    expect(d.n).toBe(antes);
  });

  it("não redesenha quando o mesmo valor é gravado de novo", () => {
    const d = contar(["aba"]);
    const antes = d.n;
    act(() => useStore.setState({ aba: "todos" }));
    expect(d.n).toBe(antes);
  });

  it("entrega os valores certos", () => {
    useStore.setState({ aba: "favoritos", busca: "x" });
    let visto = null;
    const Espia = () => {
      visto = useCampos("aba", "busca");
      return null;
    };
    render(<Espia />);
    expect(visto).toEqual({ aba: "favoritos", busca: "x" });
  });
});
