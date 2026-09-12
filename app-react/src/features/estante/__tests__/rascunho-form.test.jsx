import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("../../../services/capitulosService", () => ({
  buscarCapitulos: vi.fn(async () => null),
  buscarVolumes: vi.fn(async () => null),
  buscarSugestoes: vi.fn(async () => []),
  esperaDoAniList: () => 0,
}));
vi.mock("../../../services/midiasService", () => ({ vincular: vi.fn(async () => null) }));

import { _reiniciar } from "../../../lib/armazenamento";
import { chaveRascunhoObra, lerRascunhoObra } from "../../../lib/rascunhoObra";
import { useStore } from "../../../store/useStore";
import ObraForm from "../ObraForm";

const salvarObra = vi.fn(async () => true);
const chaveNova = () => chaveRascunhoObra("u1", {});

beforeEach(() => {
  cleanup();
  localStorage.clear();
  _reiniciar();
  salvarObra.mockReset();
  salvarObra.mockResolvedValue(true);
  window.matchMedia = (q) => ({
    matches: false,
    media: q,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  });
  useStore.setState({ formAberto: {}, user: { id: "u1" }, salvarObra });
});

afterEach(cleanup);

describe("proteção do preenchimento da obra", () => {
  it("recupera o que foi digitado depois de desmontar e reabrir", () => {
    const primeira = render(<ObraForm />);
    fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "Berserk" } });
    expect(lerRascunhoObra(chaveNova())).toMatchObject({ nome: "Berserk" });

    primeira.unmount();
    useStore.setState({ formAberto: {} });
    render(<ObraForm />);

    expect(screen.getByLabelText("Nome *").value).toBe("Berserk");
  });

  it("Escape fecha, mas mantém o rascunho para a próxima abertura", () => {
    render(<ObraForm />);
    fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "Frieren" } });
    fireEvent.keyDown(window, { key: "Escape" });

    expect(useStore.getState().formAberto).toBeNull();
    expect(lerRascunhoObra(chaveNova())).toMatchObject({ nome: "Frieren" });
  });

  it("Cancelar é descarte explícito e limpa o rascunho", () => {
    render(<ObraForm />);
    fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "Dandadan" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(useStore.getState().formAberto).toBeNull();
    expect(lerRascunhoObra(chaveNova())).toBeNull();
  });

  it("só limpa depois de uma gravação aceita", async () => {
    salvarObra.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    render(<ObraForm />);
    fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "Vinland Saga" } });
    const adicionar = screen.getByRole("button", { name: "Adicionar" });

    fireEvent.click(adicionar);
    await waitFor(() => expect(salvarObra).toHaveBeenCalledTimes(1));
    expect(lerRascunhoObra(chaveNova())).toMatchObject({ nome: "Vinland Saga" });

    fireEvent.click(adicionar);
    await waitFor(() => expect(salvarObra).toHaveBeenCalledTimes(2));
    expect(lerRascunhoObra(chaveNova())).toBeNull();
  });
});
