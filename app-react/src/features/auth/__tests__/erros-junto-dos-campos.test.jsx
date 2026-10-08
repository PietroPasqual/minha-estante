import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("../../../services/authService", () => ({
  cadastrar: vi.fn(async () => ({})),
  login: vi.fn(async () => ({})),
}));
vi.mock("../../../services/perfilService", () => ({ nickDisponivel: vi.fn(async () => true) }));
import { cadastrar, login } from "../../../services/authService";
import AuthScreen from "../AuthScreen";

beforeEach(() => vi.resetAllMocks());
afterEach(cleanup);

const campo = (id) => document.getElementById(id);
const preencher = (id, valor) => fireEvent.change(campo(id), { target: { value: valor } });
const enviar = () => fireEvent.click(document.querySelector(".auth-actions button"));
const preencherCadastro = () => {
  preencher("auth-email", "leitor@example.com");
  preencher("auth-pass", "Senha123");
  preencher("auth-name", "Ana");
  preencher("auth-nick", "ana_leitora");
};

describe("erros junto dos campos de entrada", () => {
  it("mantém o aviso de preenchimento junto de cada campo vazio sem enviar", () => {
    render(<AuthScreen modoInicial="cadastro" />);
    enviar();
    for (const [id, aviso, texto] of [
      ["auth-email", "auth-email-aviso", "Preencha seu email."],
      ["auth-pass", "auth-pass-aviso", "Preencha sua senha."],
      ["auth-name", "auth-name-aviso", "Preencha seu nome de usuário."],
      ["auth-nick", "auth-nick-aviso", "Escolha seu @nick para continuar."],
    ]) {
      expect(campo(aviso).textContent).toBe(texto);
      expect(campo(id).getAttribute("aria-describedby")).toContain(aviso);
      expect(campo(id).getAttribute("aria-invalid")).toBe("true");
    }
    expect(cadastrar).not.toHaveBeenCalled();
    preencherCadastro();
    expect(campo("auth-erro").textContent).toBe("");
    for (const id of ["auth-email", "auth-pass", "auth-name", "auth-nick"])
      expect(campo(id).getAttribute("aria-invalid")).toBe(null);
  });

  it("atualiza o aviso de email e o remove quando o endereço fica válido", () => {
    render(<AuthScreen />);
    enviar();
    preencher("auth-email", "sem-arroba");
    expect(campo("auth-email-aviso").textContent).toMatch(/não parece válido/);
    preencher("auth-email", "leitor@example.com");
    expect(campo("auth-email-aviso")).toBeNull();
    expect(campo("auth-pass-aviso").textContent).toBe("Preencha sua senha.");
    expect(campo("auth-erro").textContent).toMatch(/Revise os campos/);
    preencher("auth-pass", "Senha123");
    expect(campo("auth-erro").textContent).toBe("");
  });

  it("mostra email já cadastrado uma vez junto do email e leva o foco até ele", async () => {
    cadastrar.mockRejectedValueOnce(new Error("User already registered"));
    render(<AuthScreen modoInicial="cadastro" />);
    preencherCadastro();
    enviar();
    const aviso = await screen.findByText(
      "Esse e-mail já tem conta. Tente entrar em vez de criar."
    );
    expect(aviso.id).toBe("auth-email-aviso");
    expect(aviso.closest(".field").querySelector("input").id).toBe("auth-email");
    expect(document.activeElement.id).toBe("auth-email");
    expect(campo("auth-erro").textContent).toBe("Revise o campo indicado para continuar.");

    preencher("auth-name", "Outro nome");
    expect(campo("auth-email-aviso")).toBeTruthy();
    preencher("auth-email", "outro@example.com");
    expect(campo("auth-email-aviso")).toBeNull();
    expect(campo("auth-email").getAttribute("aria-invalid")).toBe(null);
    expect(campo("auth-erro").textContent).toBe("");
    enviar();
    await waitFor(() => expect(cadastrar).toHaveBeenCalledTimes(2));
    expect(cadastrar).toHaveBeenLastCalledWith(
      "outro@example.com",
      "Senha123",
      "Outro nome",
      "ana_leitora"
    );
  });

  it("mostra a recusa da senha pelo servidor no aviso da senha", async () => {
    cadastrar.mockRejectedValueOnce(Object.assign(new Error("weak"), { reasons: ["pwned"] }));
    render(<AuthScreen modoInicial="cadastro" />);
    preencherCadastro();
    enviar();
    const aviso = await screen.findByText(/Essa senha já apareceu em vazamentos conhecidos/);
    expect(aviso.id).toBe("auth-pass-aviso");
    expect(document.activeElement.id).toBe("auth-pass");
    preencher("auth-pass", "semnumero");
    expect(aviso.textContent).toBe("A senha precisa ter pelo menos um número.");
    preencher("auth-pass", "OutraSenha456");
    expect(aviso.textContent).toBe("");
  });

  it("não escolhe um culpado para credenciais incorretas e limpa o par ao editar", async () => {
    login.mockRejectedValueOnce(new Error("Invalid login credentials"));
    render(<AuthScreen />);
    preencher("auth-email", "leitor@example.com");
    preencher("auth-pass", "Senha123");
    enviar();
    await screen.findByText("E-mail ou senha incorretos.");
    for (const id of ["auth-email", "auth-pass"])
      expect(campo(id).getAttribute("aria-describedby")).toBe("auth-erro");
    expect(campo("auth-email-aviso")).toBeNull();
    preencher("auth-pass", "OutraSenha456");
    expect(campo("auth-erro").textContent).toBe("");
    expect(campo("auth-email").getAttribute("aria-invalid")).toBe(null);
  });

  it("conserva o erro de conexão ao editar e não marca campos", async () => {
    login.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    render(<AuthScreen />);
    preencher("auth-email", "leitor@example.com");
    preencher("auth-pass", "Senha123");
    enviar();
    await screen.findByText(/Sem conexão com o servidor/);
    preencher("auth-email", "outro@example.com");
    expect(campo("auth-erro").textContent).toMatch(/Sem conexão/);
    expect(campo("auth-email").getAttribute("aria-invalid")).toBe(null);
  });

  it("apaga a validação anterior ao trocar de aba e conserva os valores", () => {
    render(<AuthScreen modoInicial="cadastro" />);
    preencher("auth-email", "leitor@example.com");
    enviar();
    expect(campo("auth-pass-aviso").textContent).toBe("Preencha sua senha.");
    fireEvent.click(screen.getByRole("tab", { name: "Entrar" }));
    expect(campo("auth-erro").textContent).toBe("");
    expect(campo("auth-pass-aviso")).toBeNull();
    expect(campo("auth-email").value).toBe("leitor@example.com");
  });
});
