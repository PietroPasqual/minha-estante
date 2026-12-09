import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("../../../services/authService", () => ({ cadastrar: vi.fn(), login: vi.fn() }));
vi.mock("../../../services/perfilService", () => ({ nickDisponivel: vi.fn(async () => true) }));
import { cadastrar, login } from "../../../services/authService";
import { _reiniciar } from "../../../lib/armazenamento";
import { EMAIL_SUPORTE, USO_ATUAL } from "../../../lib/informacoesPublicas";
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

describe("informações públicas antes do cadastro", () => {
  it("mostra a condição gratuita confirmada e o contato de suporte", () => {
    render(<PortaDeEntrada />);
    expect(screen.getAllByText(USO_ATUAL).length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "Contato" }).getAttribute("href")).toBe(
      `mailto:${EMAIL_SUPORTE}`
    );
    expect(screen.queryByRole("link", { name: /Termos|Privacidade/ })).toBeNull();
  });

  it("abre diretamente os dados do cadastro e preserva os quatro campos e o foco ao fechar", async () => {
    render(<PortaDeEntrada />);
    fireEvent.click(screen.getAllByRole("button", { name: "Criar conta", exact: true })[0]);
    const valores = {
      "auth-email": "leitor@example.com",
      "auth-pass": "Senha123",
      "auth-name": "Ana",
      "auth-nick": "ana_leitora",
    };
    for (const [id, value] of Object.entries(valores))
      fireEvent.change(document.getElementById(id), { target: { value } });
    const abrir = screen.getByRole("button", { name: "Entenda o uso dos seus dados" });
    abrir.focus();
    fireEvent.click(abrir);
    const dialogo = await screen.findByRole("dialog", { name: "Ajuda do Estanty" });
    await waitFor(() => expect(within(dialogo).queryByText("Carregando ajuda…")).toBeNull());
    const titulo = within(dialogo).getByRole("heading", { name: "Seus dados no Estanty" });
    expect(document.activeElement).toBe(titulo);
    expect(
      within(dialogo).getByRole("button", { name: "Seus dados" }).getAttribute("aria-pressed")
    ).toBe("true");
    expect(
      within(dialogo).getByText("Para entrar, confirmar sua conta e recuperar a senha.")
    ).toBeTruthy();
    expect(within(dialogo).getByText(/Exportar todos os meus dados/)).toBeTruthy();
    expect(within(dialogo).getByText("Apagar minha conta")).toBeTruthy();
    expect(within(dialogo).getByText("A exclusão não pode ser desfeita.")).toBeTruthy();
    expect(document.getElementById("auth-email").closest("[inert]")).toBeTruthy();
    fireEvent.click(within(dialogo).getByRole("button", { name: "Primeiros passos" }));
    expect(within(dialogo).getByRole("heading", { name: "Ajuda", exact: true })).toBe(
      document.activeElement
    );
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(abrir);
    for (const [id, value] of Object.entries(valores)) {
      const campo = document.getElementById(id);
      expect(campo.value).toBe(value);
      expect(campo.required).toBe(true);
    }
    expect(cadastrar).not.toHaveBeenCalled();
    expect(login).not.toHaveBeenCalled();
  });

  it("abre os dados pelo rodapé da demonstração sem perder o progresso", async () => {
    render(<PortaDeEntrada />);
    fireEvent.click(screen.getByRole("button", { name: "Experimentar uma estante" }));
    await screen.findByRole("heading", { name: "Sua estante de exemplo." }, { timeout: 4000 });
    fireEvent.click(
      within(screen.getByRole("article", { name: "Berserk" })).getByRole("button", {
        name: "Aumentar capítulo",
      })
    );
    const abrir = screen.getByRole("button", { name: "Sobre seus dados" });
    abrir.focus();
    fireEvent.click(abrir);
    const dialogo = await screen.findByRole("dialog");
    await waitFor(() => expect(within(dialogo).queryByText("Carregando ajuda…")).toBeNull());
    expect(within(dialogo).getByRole("heading", { name: "Seus dados no Estanty" })).toBeTruthy();
    expect(within(dialogo).getByRole("link", { name: EMAIL_SUPORTE }).getAttribute("href")).toBe(
      `mailto:${EMAIL_SUPORTE}`
    );
    fireEvent.click(within(dialogo).getByRole("button", { name: "Fechar ajuda" }));
    expect(document.activeElement).toBe(abrir);
    expect(
      within(screen.getByRole("article", { name: "Berserk" })).getByRole("button", { name: "213" })
        .textContent
    ).toBe("213");
  });

  it("leva ao assunto escolhido e volta ao começo ao trocar a seção da ajuda", async () => {
    render(<PortaDeEntrada />);
    fireEvent.click(screen.getByRole("button", { name: "Sobre seus dados" }));
    const dialogo = await screen.findByRole("dialog");
    await waitFor(() => expect(within(dialogo).queryByText("Carregando ajuda…")).toBeNull());
    const conteudo = dialogo.querySelector(".ajuda-publica-conteudo");
    conteudo.scrollTop = 500;
    fireEvent.click(within(dialogo).getByRole("button", { name: "Cópias" }));
    expect(document.activeElement).toBe(
      within(dialogo).getByRole("heading", { name: "Uma cópia com você" })
    );
    fireEvent.click(within(dialogo).getByRole("button", { name: "Primeiros passos" }));
    expect(conteudo.scrollTop).toBe(0);
    fireEvent.click(within(dialogo).getByRole("button", { name: "Seus dados" }));
    expect(document.activeElement).toBe(
      within(dialogo).getByRole("heading", { name: "Seus dados no Estanty" })
    );
    expect(conteudo.scrollTop).toBe(0);
  });

  it("explica a visibilidade e permite consultar os passos de exclusão sem esconder o aviso", async () => {
    render(<PortaDeEntrada />);
    fireEvent.click(screen.getByRole("button", { name: "Sobre seus dados" }));
    const dialogo = await screen.findByRole("dialog");
    await waitFor(() => expect(within(dialogo).queryByText("Carregando ajuda…")).toBeNull());
    const opcoes = within(dialogo).getByRole("list", { name: "Opções de visibilidade da estante" });
    expect(within(opcoes).getAllByRole("listitem")).toHaveLength(3);
    expect(within(opcoes).getByText("Amigos")).toBeTruthy();
    expect(within(opcoes).getByText("Qualquer pessoa")).toBeTruthy();
    expect(within(opcoes).getByText("Só eu")).toBeTruthy();
    const abrir = within(dialogo).getByRole("button", { name: "Como confirmar a exclusão" });
    const etapas = document.getElementById(abrir.getAttribute("aria-controls"));
    expect(etapas.hidden).toBe(true);
    const aviso = within(dialogo).getByText("A exclusão não pode ser desfeita.");
    expect(aviso.closest("[hidden]")).toBeNull();
    fireEvent.click(abrir);
    expect(abrir.getAttribute("aria-expanded")).toBe("true");
    expect(etapas.hidden).toBe(false);
    expect(within(etapas).getByText("Confirme com sua senha e seu @nick.")).toBeTruthy();
    fireEvent.click(abrir);
    expect(etapas.hidden).toBe(true);
    expect(aviso.closest("[hidden]")).toBeNull();
    expect(cadastrar).not.toHaveBeenCalled();
    expect(login).not.toHaveBeenCalled();
  });
});
