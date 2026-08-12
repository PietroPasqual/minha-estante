import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, act, waitFor } from "@testing-library/react";

const obrasDoAmigo = vi.fn();
const curtidasDe = vi.fn();
vi.mock("../../../services/socialService", () => ({
  obrasDoAmigo: (...a) => obrasDoAmigo(...a),
  curtidasDe: (...a) => curtidasDe(...a),
  alternarCurtida: vi.fn(async () => {}),
  outroLado: (a, m) => (a.de === m ? a.para : a.de),
}));

import { useStore } from "../../../store/useStore";
import EstanteAmigo from "../EstanteAmigo";

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "eu" },
    amigoAberto: { id: "A", nome: "Amigo A" },
    amizades: [],
    nomes: {},
    naoLidas: [],
    fecharEstanteAmigo: vi.fn(),
    importarDoAmigo: vi.fn(),
    mostrarToast: vi.fn(),
    abrirEstanteAmigo: vi.fn(),
    abrirChat: vi.fn(),
    ...p,
  });

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(cleanup);

// Trocar de amigo rápido não pode deixar as curtidas do amigo ANTERIOR,
// respondendo atrasadas, sobrescreverem as do amigo novo — o `vivo` da
// primeira busca (obras) não protegia a SEGUNDA (curtidas), que é a que
// termina de gravar o mapa inteiro por cima.
describe("trocar de amigo rápido não deixa curtidas velhas sobrescreverem as novas", () => {
  it("curtidas de A, chegando depois de já estar em B, não apagam as de B", async () => {
    let resolverCurtidasA;
    obrasDoAmigo.mockImplementation(async (id) => [{ id: id + "-obra1", status: "lendo" }]);
    curtidasDe.mockImplementation((ids) => {
      if (ids[0] === "A-obra1") return new Promise((r) => (resolverCurtidasA = r));
      return Promise.resolve({ "B-obra1": { n: 9, eu: true } });
    });

    montar();
    const { container, rerender } = render(<EstanteAmigo />);

    await act(async () => {
      useStore.setState({ amigoAberto: { id: "B", nome: "Amigo B" } });
      rerender(<EstanteAmigo />);
    });

    await waitFor(() => expect(container.textContent).toContain("❤ 9"));

    // só agora a resposta atrasada do amigo A chega
    await act(async () => {
      resolverCurtidasA({ "A-obra1": { n: 1, eu: false } });
    });

    expect(container.textContent).toContain("❤ 9");
    expect(container.textContent).not.toContain("♡ 0");
  });
});
