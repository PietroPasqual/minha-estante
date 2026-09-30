import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";

vi.mock("../../../services/capitulosService", () => ({
  buscarCapitulos: vi.fn(async () => null),
  buscarVolumes: vi.fn(async () => null),
  buscarSugestoes: vi.fn(async () => []),
  esperaDoAniList: () => 0,
}));
vi.mock("../../../services/midiasService", () => ({ vincular: vi.fn(async () => null) }));

import { _reiniciar } from "../../../lib/armazenamento";
import { useStore } from "../../../store/useStore";
import ObraForm from "../ObraForm";

// ---------- clicar fora do formulário de obra ----------
// No PC fecha (o rascunho guarda o preenchimento); no celular, não.
const fecharForm = vi.fn();

const tela = (celular) => {
  window.matchMedia = (q) => ({
    matches: celular && q === "(max-width: 559px)",
    media: q,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  });
  return render(<ObraForm />);
};

const clicarNoFundo = () =>
  fireEvent.pointerDown(document.querySelector(".overlay"), { button: 0, isPrimary: true });

beforeEach(() => {
  cleanup();
  localStorage.clear();
  _reiniciar();
  fecharForm.mockReset();
  useStore.setState({ formAberto: {}, user: { id: "u1" }, fecharForm });
});

afterEach(cleanup);

describe("clique fora do formulário de obra", () => {
  it("no PC, fecha", () => {
    tela(false);
    clicarNoFundo();
    expect(fecharForm).toHaveBeenCalledTimes(1);
  });

  it("no PC, clicar DENTRO do formulário não fecha", () => {
    tela(false);
    fireEvent.pointerDown(document.querySelector(".modal"), { button: 0, isPrimary: true });
    expect(fecharForm).not.toHaveBeenCalled();
  });

  it("no celular, continua aberto", () => {
    tela(true);
    clicarNoFundo();
    expect(fecharForm).not.toHaveBeenCalled();
  });
});
