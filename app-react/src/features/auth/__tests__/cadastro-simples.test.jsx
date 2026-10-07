import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("../../../services/authService", () => ({ cadastrar: vi.fn(async () => ({})) }));
vi.mock("../../../services/perfilService", () => ({ nickDisponivel: vi.fn(async () => true) }));
import { cadastrar } from "../../../services/authService";
import AuthScreen from "../AuthScreen";

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);
const preencher = (nome = "Ana", nick = "ana_leitora") => {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "leitor@example.com" } });
  fireEvent.change(screen.getByLabelText(/^Senha/), { target: { value: "Senha123" } });
  fireEvent.change(screen.getByLabelText(/^Nome de usuário/), { target: { value: nome } });
  fireEvent.change(screen.getByLabelText(/^Seu @nick/), { target: { value: nick } });
};

describe("identificação obrigatória no cadastro", () => {
  it("deixa os quatro campos visíveis e obrigatórios", () => {
    const { container } = render(<AuthScreen modoInicial="cadastro" />);
    const campos = [...container.querySelectorAll("form input")];
    expect(campos.map((input) => input.id)).toEqual([
      "auth-email",
      "auth-pass",
      "auth-name",
      "auth-nick",
    ]);
    expect(campos.every((input) => input.required)).toBe(true);
    expect(screen.getByRole("textbox", { name: "Nome de usuário" })).toBeTruthy();
    expect(screen.getByRole("textbox", { name: /Seu @nick/ })).toBeTruthy();
    expect(container.querySelector("details")).toBeNull();
    expect(screen.queryByText(/opcional|Personalizar perfil/)).toBeNull();
  });

  it.each([
    ["", "ana_leitora", "auth-name", "Preencha seu nome de usuário."],
    ["   ", "ana_leitora", "auth-name", "Preencha seu nome de usuário."],
    ["Ana", "", "auth-nick", "Escolha seu @nick para continuar."],
    ["Ana", "ab", "auth-nick", "O @nick precisa ter ao menos 3 caracteres."],
  ])("bloqueia perfil incompleto: %s / %s", (nome, nick, campo, mensagem) => {
    render(<AuthScreen modoInicial="cadastro" />);
    preencher(nome, nick);
    fireEvent.submit(document.getElementById("auth-pass").closest("form"));
    expect(cadastrar).not.toHaveBeenCalled();
    expect(screen.getByText(mensagem)).toBeTruthy();
    expect(document.activeElement.id).toBe(campo);
    expect(document.activeElement.getAttribute("aria-invalid")).toBe("true");
  });

  it("envia nome e nick preenchidos e preserva os valores ao trocar de aba", async () => {
    render(<AuthScreen modoInicial="cadastro" />);
    preencher("  Ana  ");
    fireEvent.click(screen.getByRole("tab", { name: "Entrar" }));
    expect(screen.queryByRole("textbox", { name: "Nome de usuário" })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Criar conta" }));
    expect(screen.getByLabelText(/^Nome de usuário/).value).toBe("  Ana  ");
    expect(screen.getByLabelText(/^Seu @nick/).value).toBe("ana_leitora");
    fireEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    await waitFor(() =>
      expect(cadastrar).toHaveBeenCalledWith("leitor@example.com", "Senha123", "Ana", "ana_leitora")
    );
    expect(screen.getByText(/Enviamos um link de confirmação/)).toBeTruthy();
  });
});
