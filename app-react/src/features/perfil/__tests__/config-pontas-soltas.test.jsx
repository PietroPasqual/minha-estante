import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";

vi.mock("../../../services/perfilService", () => ({
  buscarPerfil: vi.fn(async () => null),
  salvarPerfil: vi.fn(async (id, c) => c),
  atualizarConta: vi.fn(async () => {}),
  nickDisponivel: vi.fn(async () => true),
  conferirSenha: vi.fn(async () => true),
}));

import { useStore } from "../../../store/useStore";
import PainelSeguranca from "../config/PainelSeguranca";
import PainelDados from "../config/PainelDados";

afterEach(cleanup);

const base = {
  user: { id: "u1", email: "p@x.com", user_metadata: { display_name: "Pietro" } },
  perfil: { user_id: "u1", username: "pietro", bio: "" },
  obras: [],
  toast: null,
};

// ---------- Segurança: o "Salvar" nasce apagado ----------
// Aceso com os três campos vazios, ele gravava o perfil sem mudança
// nenhuma e dizia "Perfil atualizado!" numa tela de senha.
describe("o salvar de Segurança", () => {
  it("fica apagado sem senha digitada, e acende ao digitar", () => {
    useStore.setState(base);
    render(<PainelSeguranca />);
    const salvar = screen.getByRole("button", { name: "Salvar alterações" });
    expect(salvar.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Nova senha/), { target: { value: "abc12345" } });
    expect(salvar.disabled).toBe(false);
  });
});

// ---------- Seus dados mostra as listas órfãs ----------
// A busca por "órfãs" levava a este painel, e o cartão não estava nele.
describe("o painel Seus dados", () => {
  it("monta o cartão de listas órfãs quando há alguma", () => {
    useStore.setState({
      ...base,
      obras: [{ id: "1", name: "A", serie: "Berserk (Miura)", tags: [] }],
      colecoes: [{ nome: "Berserk", visibilidade: "link", share_id: "t" }],
      colecaoOcupada: new Set(),
      carregarColecoes: vi.fn(),
    });
    render(<PainelDados />);
    expect(document.getElementById("g-orfas")).toBeTruthy();
  });
});
