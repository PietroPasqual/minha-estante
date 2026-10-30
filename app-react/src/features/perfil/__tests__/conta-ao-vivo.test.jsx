import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

const nickDisponivel = vi.hoisted(() => vi.fn(async () => true));
const salvarPerfil = vi.hoisted(() => vi.fn(async (id, c) => ({ user_id: id, ...c })));
vi.mock("../../../services/perfilService", () => ({
  buscarPerfil: vi.fn(async () => null),
  salvarPerfil: (...a) => salvarPerfil(...a),
  atualizarConta: vi.fn(async () => {}),
  nickDisponivel: (...a) => nickDisponivel(...a),
  conferirSenha: vi.fn(async () => true),
}));
const limparAvatarsAntigos = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../../../services/avatarService", () => ({
  limparAvatarsAntigos: (...a) => limparAvatarsAntigos(...a),
  enviarAvatar: vi.fn(),
  descartarAvatar: vi.fn(),
}));

import { useStore } from "../../../store/useStore";
import PainelConta from "../config/PainelConta";
import PainelSeguranca from "../config/PainelSeguranca";

const montar = (Painel, perfil = {}) => {
  useStore.setState({
    user: { id: "u1", email: "p@x.com", user_metadata: { display_name: "Pietro" } },
    perfil: { user_id: "u1", username: "pietro", bio: "", ...perfil },
    obras: [],
    toast: null,
  });
  return render(<Painel />);
};

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

// ---------- o @nick responde enquanto se digita ----------
// Igual ao cadastro: antes o campo era mudo e só respondia no "Salvar".
describe("o @nick em Sua conta", () => {
  it("o próprio @nick não é 'ocupado', e nem pergunta ao banco", async () => {
    montar(PainelConta);
    await new Promise((r) => setTimeout(r, 450));
    expect(nickDisponivel).not.toHaveBeenCalled();
    expect(document.getElementById("p-nick-aviso").textContent).toBe("");
  });

  it("curto avisa na hora", () => {
    montar(PainelConta);
    fireEvent.change(screen.getByLabelText(/Seu @nick/), { target: { value: "pi" } });
    expect(screen.getByText("Precisa de ao menos 3 caracteres.")).toBeTruthy();
  });

  it("ocupado aparece depois da conferência", async () => {
    nickDisponivel.mockResolvedValueOnce(false);
    montar(PainelConta);
    fireEvent.change(screen.getByLabelText(/Seu @nick/), { target: { value: "ana" } });
    expect(screen.getByText("Conferindo…")).toBeTruthy();
    await waitFor(() => expect(screen.getByText(/@ana já está em uso/)).toBeTruthy());
  });
});

describe("a bio tem contador", () => {
  it("conta o que foi digitado", () => {
    montar(PainelConta);
    fireEvent.change(screen.getByLabelText(/^Bio/), { target: { value: "oi" } });
    expect(screen.getByText("2/300")).toBeTruthy();
  });
});

// ---------- tirar a foto ----------
describe("remover a foto", () => {
  it("só aparece com foto, e pergunta antes", async () => {
    montar(PainelConta, { avatar_url: "https://x/a.png" });
    fireEvent.click(screen.getByRole("button", { name: "Remover foto" }));
    fireEvent.click(screen.getByRole("button", { name: "Remover" }));
    await waitFor(() => expect(salvarPerfil).toHaveBeenCalledWith("u1", { avatar_url: null }));
    expect(limparAvatarsAntigos).toHaveBeenCalledWith("u1", null);
  });

  it("sem foto, não há o que remover", () => {
    montar(PainelConta);
    expect(screen.queryByRole("button", { name: "Remover foto" })).toBeNull();
  });
});

// ---------- a regra da senha, enquanto se digita ----------
describe("a nova senha em Segurança", () => {
  it("diz o problema antes do Salvar", () => {
    montar(PainelSeguranca);
    fireEvent.change(screen.getByLabelText(/Nova senha/), { target: { value: "abc" } });
    expect(document.getElementById("p-pass-aviso").textContent).not.toBe("");
  });

  it("avisa quando a confirmação não confere", () => {
    montar(PainelSeguranca);
    fireEvent.change(screen.getByLabelText(/Nova senha/), { target: { value: "abc12345" } });
    fireEvent.change(screen.getByLabelText("Confirmar nova senha"), { target: { value: "abc" } });
    expect(screen.getByText("As senhas não conferem.")).toBeTruthy();
  });
});
