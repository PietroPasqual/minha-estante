import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("../../../services/authService", () => ({ cadastrar: vi.fn(async () => ({})) }));
vi.mock("../../../services/perfilService", () => ({ nickDisponivel: vi.fn(async () => true) }));
import { cadastrar } from "../../../services/authService";
import AuthScreen from "../AuthScreen";

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);
const preencher = () => {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "leitor@example.com" } });
  fireEvent.change(screen.getByLabelText(/^Senha/), { target: { value: "Senha123" } });
};

describe("cadastro com perfil opcional", () => {
  it("começa por email e senha e cadastra sem abrir os campos opcionais", async () => {
    const { container } = render(<AuthScreen modoInicial="cadastro" />);
    expect(
      [...container.querySelectorAll("form input")].slice(0, 2).map((input) => input.id)
    ).toEqual(["auth-email", "auth-pass"]);
    expect(container.querySelector("details").open).toBe(false);
    preencher();
    fireEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    await waitFor(() =>
      expect(cadastrar).toHaveBeenCalledWith("leitor@example.com", "Senha123", "Leitor", "")
    );
    expect(screen.getByText(/Enviamos um link de confirmação/)).toBeTruthy();
  });

  it("preserva todos os campos ao abrir e fechar a personalização", async () => {
    render(<AuthScreen modoInicial="cadastro" />);
    preencher();
    fireEvent.click(screen.getByText("Personalizar perfil (opcional)"));
    fireEvent.change(screen.getByLabelText(/^Nome de usuário/), { target: { value: "Ana" } });
    fireEvent.change(screen.getByLabelText(/^Seu @nick/), { target: { value: "ana_leitora" } });
    fireEvent.click(screen.getByText("Personalizar perfil (opcional)"));
    expect(screen.getByLabelText("Email").value).toBe("leitor@example.com");
    expect(screen.getByLabelText(/^Senha/).value).toBe("Senha123");
    fireEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    await waitFor(() =>
      expect(cadastrar).toHaveBeenCalledWith("leitor@example.com", "Senha123", "Ana", "ana_leitora")
    );
  });

  it("revela e foca um nick inválido mesmo depois de fechar a seção", () => {
    const { container } = render(<AuthScreen modoInicial="cadastro" />);
    preencher();
    fireEvent.click(screen.getByText("Personalizar perfil (opcional)"));
    fireEvent.change(screen.getByLabelText(/^Seu @nick/), { target: { value: "ab" } });
    fireEvent.click(screen.getByText("Personalizar perfil (opcional)"));
    fireEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    expect(container.querySelector("details").open).toBe(true);
    expect(document.activeElement.id).toBe("auth-nick");
    expect(document.activeElement.getAttribute("aria-invalid")).toBe("true");
    expect(cadastrar).not.toHaveBeenCalled();
  });
});
