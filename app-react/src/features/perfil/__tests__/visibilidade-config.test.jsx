import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, waitFor } from "@testing-library/react";

const salvarPerfil = vi.hoisted(() => vi.fn(async (id, campos) => campos));
vi.mock("../../../services/perfilService", () => ({
  buscarPerfil: vi.fn(async () => null),
  salvarPerfil: (...a) => salvarPerfil(...a),
  atualizarConta: vi.fn(async () => {}),
  nickDisponivel: vi.fn(async () => true),
  conferirSenha: vi.fn(async () => true),
  alternarEstantePublica: vi.fn(async () => ({})),
  salvarInscricaoPush: vi.fn(async () => {}),
}));
vi.mock("../../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

import { useStore } from "../../../store/useStore";
import ConfiguracoesTab from "../ConfiguracoesTab";

const montar = (perfil = null) =>
  useStore.setState({
    user: { id: "u1", email: "p@x.com", user_metadata: { display_name: "Pietro" } },
    perfil,
    obras: [],
    toast: null,
  });

beforeEach(() => salvarPerfil.mockClear());
afterEach(cleanup);

// ---------- grava na hora, como o interruptor do feed ----------
// Um controle de privacidade que só vale depois de "Salvar alterações"
// é o tipo de coisa que faz alguém achar que já está protegido quando
// não está — ver o comentário em ConfiguracoesTab.jsx.
describe("Configurações — quem pode ver o perfil", () => {
  it("sem perfil (ou coluna ainda não criada), 'Qualquer pessoa' aparece marcado — o padrão", () => {
    montar(null);
    const { getByText } = render(<ConfiguracoesTab />);
    expect(getByText("Qualquer pessoa").getAttribute("aria-pressed")).toBe("true");
  });

  it("mostra o valor já salvo", () => {
    montar({ user_id: "u1", visibilidade: "publico" });
    const { getByText } = render(<ConfiguracoesTab />);
    expect(getByText("Qualquer pessoa").getAttribute("aria-pressed")).toBe("true");
    expect(getByText("Amigos").getAttribute("aria-pressed")).toBe("false");
  });

  it("tocar em outra opção troca na hora e grava", async () => {
    montar({ user_id: "u1", visibilidade: "amigos" });
    const { getByText } = render(<ConfiguracoesTab />);
    fireEvent.click(getByText("Só eu"));

    expect(getByText("Só eu").getAttribute("aria-pressed")).toBe("true");
    await waitFor(() =>
      expect(salvarPerfil).toHaveBeenCalledWith("u1", { visibilidade: "privado" })
    );
  });

  it("tocar na opção já ativa não faz nada", () => {
    montar({ user_id: "u1", visibilidade: "amigos" });
    const { getByText } = render(<ConfiguracoesTab />);
    fireEvent.click(getByText("Amigos"));
    expect(salvarPerfil).not.toHaveBeenCalled();
  });

  it("o banco recusa: volta ao valor anterior e avisa", async () => {
    montar({ user_id: "u1", visibilidade: "amigos" });
    salvarPerfil.mockRejectedValueOnce(new Error("falhou"));
    const { getByText } = render(<ConfiguracoesTab />);
    fireEvent.click(getByText("Qualquer pessoa"));

    await waitFor(() => expect(useStore.getState().toast).toBeTruthy());
    expect(getByText("Amigos").getAttribute("aria-pressed")).toBe("true");
    expect(getByText("Qualquer pessoa").getAttribute("aria-pressed")).toBe("false");
  });
});
