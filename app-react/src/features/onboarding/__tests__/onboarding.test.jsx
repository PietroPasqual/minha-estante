import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("../../../lib/instalacaoPwa", () => ({
  observarInstalacaoPwa: (ouvir) => {
    ouvir({ instalado: false, disponivel: true });
    return () => {};
  },
  pedirInstalacaoPwa: vi.fn(async () => ({
    instalado: false,
    disponivel: true,
  })),
}));
vi.mock("../../perfil/ImportarModal", () => ({
  default: ({ onClose }) => <button onClick={onClose}>Fechar importação</button>,
}));

import { _reiniciar } from "../../../lib/armazenamento";
import { useStore } from "../../../store/useStore";
import OnboardingInicial from "../OnboardingInicial";

beforeEach(() => {
  _reiniciar();
  localStorage.clear();
  useStore.setState({
    user: { id: "u1" },
    obras: [],
    formAberto: null,
    abrirForm: vi.fn(),
    atualizarMeta: vi.fn(),
    mudarCap: vi.fn(),
    mostrarToast: vi.fn(),
  });
});
afterEach(cleanup);

describe("primeiros passos", () => {
  it("oferece a importação como ação principal para montar a estante", async () => {
    render(<OnboardingInicial />);
    fireEvent.click(screen.getByRole("button", { name: "Importar minha lista" }));
    expect(await screen.findByRole("button", { name: "Fechar importação" })).toBeTruthy();
  });

  it("salva a meta e atualiza o checklist", () => {
    render(<OnboardingInicial />);
    fireEvent.change(screen.getByLabelText("Meta por semana"), {
      target: { value: "7" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Definir meta" }));
    expect(useStore.getState().atualizarMeta).toHaveBeenCalled();
    expect(screen.getByLabelText("1 de 4 passos concluídos")).toBeTruthy();
  });

  it("reconhece obra e progresso já existentes", () => {
    useStore.setState({
      obras: [{ id: "o1", name: "Berserk", chapter: 3, status: "lendo" }],
    });
    render(<OnboardingInicial />);
    expect(screen.getByLabelText("2 de 4 passos concluídos")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Marcar +1" })).toBeNull();
  });
});
