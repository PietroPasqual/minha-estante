import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("../../../services/capitulosService", () => ({
  buscarCapitulos: vi.fn(),
  buscarVolumes: vi.fn(),
  buscarSugestoes: vi.fn(async () => []),
  esperaDoAniList: () => 0,
}));

import { useStore } from "../../../store/useStore";
import ObraForm from "../ObraForm";

// Finge o aparelho: `(pointer: coarse)` é a consulta que separa "tem
// teclado na tela" de "tem teclado de verdade".
const aparelho = (toque) => {
  window.matchMedia = (q) => ({
    matches: q.includes("pointer: coarse") ? toque : false,
    media: q,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  });
};

beforeEach(() => {
  useStore.setState({ formAberto: {}, user: { id: "eu" } });
});
afterEach(cleanup);

// ---------- o teclado que subia sozinho ----------
// O campo Nome tinha `autoFocus` fixo. No computador isso é gentil: dá
// para sair digitando. No celular o teclado sobe junto com a folha e
// cobre justamente os chips de tipo de mídia — a PRIMEIRA escolha do
// formulário —, e é preciso fechar o teclado antes de começar.
describe("o foco inicial de Nova obra", () => {
  it("no computador, o campo Nome já vem focado", () => {
    aparelho(false);
    const { container } = render(<ObraForm />);
    expect(document.activeElement).toBe(container.querySelector("#f-name"));
  });

  it("no celular, nada é focado — o teclado não sobe sozinho", () => {
    aparelho(true);
    const { container } = render(<ObraForm />);
    expect(document.activeElement).not.toBe(container.querySelector("#f-name"));
  });
});
