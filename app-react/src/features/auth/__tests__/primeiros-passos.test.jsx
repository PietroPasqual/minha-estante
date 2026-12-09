import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("../../../services/authService", () => ({ cadastrar: vi.fn(), login: vi.fn() }));
vi.mock("../../../services/perfilService", () => ({ nickDisponivel: vi.fn(async () => true) }));
import { cadastrar, login } from "../../../services/authService";
import { _reiniciar } from "../../../lib/armazenamento";
import PortaDeEntrada from "../PortaDeEntrada";

beforeAll(
  () => Promise.all([import("../Demonstracao"), import("../AjudaPublicaConteudo")]),
  30_000
);
beforeEach(() => {
  localStorage.clear();
  _reiniciar();
  vi.clearAllMocks();
});
afterEach(cleanup);

describe("primeiros passos na ajuda pública", () => {
  it("leva às dúvidas e permite consultar respostas independentes sem mudar a conta", async () => {
    render(<PortaDeEntrada />);
    fireEvent.click(screen.getByRole("button", { name: "Ajuda", exact: true }));
    const dialogo = await screen.findByRole("dialog");
    await waitFor(() => expect(within(dialogo).queryByText("Carregando ajuda…")).toBeNull());
    fireEvent.click(within(dialogo).getByRole("button", { name: "Dúvidas comuns", exact: true }));
    expect(document.activeElement).toBe(
      within(dialogo).getByRole("heading", { name: "Dúvidas comuns", exact: true })
    );
    const importar = within(dialogo).getByRole("button", { name: /Posso trazer minha lista/ });
    const visibilidade = within(dialogo).getByRole("button", {
      name: "Quem pode ver minha estante?",
    });
    const resposta = document.getElementById(importar.getAttribute("aria-controls"));
    expect(resposta.hidden).toBe(true);
    fireEvent.click(importar);
    expect(importar.getAttribute("aria-expanded")).toBe("true");
    expect(resposta.hidden).toBe(false);
    expect(resposta.textContent).toContain(".xml ou .xml.gz");
    fireEvent.click(visibilidade);
    const duvidas = within(dialogo).getByRole("region", { name: "Dúvidas comuns" });
    expect(within(duvidas).getAllByRole("region")).toHaveLength(2);
    expect(
      document.getElementById(visibilidade.getAttribute("aria-controls")).textContent
    ).toContain("sem entrar");
    fireEvent.click(importar);
    expect(resposta.hidden).toBe(true);
    expect(visibilidade.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(within(dialogo).getByRole("button", { name: "Como começar" }));
    expect(document.activeElement).toBe(
      within(dialogo).getByRole("heading", { name: "Sua primeira estante em três passos" })
    );
    expect(cadastrar).not.toHaveBeenCalled();
    expect(login).not.toHaveBeenCalled();
  });

  it("abre os dados pelo guia e devolve o cadastro preenchido ao fechar a ajuda", async () => {
    render(<PortaDeEntrada />);
    fireEvent.click(screen.getAllByRole("button", { name: "Criar conta", exact: true })[0]);
    const valores = {
      "auth-email": "leitora@example.com",
      "auth-pass": "Senha123",
      "auth-name": "Ana",
      "auth-nick": "ana_leitora",
    };
    for (const [id, value] of Object.entries(valores))
      fireEvent.change(document.getElementById(id), { target: { value } });
    const abrir = screen.getByRole("button", { name: "Ajuda", exact: true });
    abrir.focus();
    fireEvent.click(abrir);
    const dialogo = await screen.findByRole("dialog");
    await waitFor(() => expect(within(dialogo).queryByText("Carregando ajuda…")).toBeNull());
    expect(within(dialogo).getByText(/Email, senha, nome e @nick são obrigatórios/)).toBeTruthy();
    dialogo.querySelector(".ajuda-publica-conteudo").scrollTop = 500;
    fireEvent.click(
      within(dialogo).getByRole("button", { name: "Entenda seu cadastro e seus dados" })
    );
    expect(document.activeElement).toBe(
      within(dialogo).getByRole("heading", { name: "Seus dados no Estanty" })
    );
    expect(dialogo.querySelector(".ajuda-publica-conteudo").scrollTop).toBe(0);
    expect(document.getElementById("auth-email").closest("[inert]")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(abrir);
    for (const [id, value] of Object.entries(valores)) {
      expect(document.getElementById(id).value).toBe(value);
      expect(document.getElementById(id).required).toBe(true);
    }
    expect(cadastrar).not.toHaveBeenCalled();
    expect(login).not.toHaveBeenCalled();
  });

  it("explica os exemplos sem descartar o progresso ao consultar uma dúvida", async () => {
    render(<PortaDeEntrada />);
    fireEvent.click(screen.getByRole("button", { name: "Experimentar uma estante" }));
    await screen.findByRole("heading", { name: "Sua estante de exemplo." }, { timeout: 4000 });
    fireEvent.click(
      within(screen.getByRole("article", { name: "Berserk" })).getByRole("button", {
        name: "Aumentar capítulo",
      })
    );
    const abrir = screen.getByRole("button", { name: "Ajuda", exact: true });
    abrir.focus();
    fireEvent.click(abrir);
    const dialogo = await screen.findByRole("dialog");
    await waitFor(() => expect(within(dialogo).queryByText("Carregando ajuda…")).toBeNull());
    fireEvent.click(within(dialogo).getByRole("button", { name: /Os exemplos da demonstração/ }));
    expect(
      within(dialogo).getByRole("region", {
        name: "Os exemplos da demonstração vão para minha conta?",
      }).textContent
    ).toContain("Sua conta começa vazia.");
    fireEvent.click(within(dialogo).getByRole("button", { name: "Fechar ajuda" }));
    expect(document.activeElement).toBe(abrir);
    expect(
      within(screen.getByRole("article", { name: "Berserk" })).getByRole("button", { name: "213" })
        .textContent
    ).toBe("213");
  });
});
