import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";

vi.mock("../../../services/authService", () => ({
  login: vi.fn(async () => ({})),
  cadastrar: vi.fn(async () => ({})),
  logout: vi.fn(async () => {}),
  recuperarSenha: vi.fn(async () => {}),
  pegarSessao: vi.fn(async () => null),
}));
vi.mock("../../../lib/supabase", () => ({ sb: { auth: {} } }));

import PortaDeEntrada from "../PortaDeEntrada";
import { _reiniciar } from "../../../lib/armazenamento";

beforeAll(() => import("../Demonstracao"), 30_000);
beforeEach(() => {
  localStorage.clear();
  _reiniciar();
});
afterEach(cleanup);

// ---------- a porta escolhe pelo que o aparelho já sabe ----------
// Quem nunca entrou não pode cair direto no formulário — é exatamente o
// bug que a apresentação existe para consertar. E quem já entrou não
// pode ver a apresentação de novo — isso seria o clique extra que o
// plano rejeitou.
describe("PortaDeEntrada escolhe entre apresentação e formulário", () => {
  it("quem nunca entrou neste aparelho vê a apresentação, não o formulário", () => {
    render(<PortaDeEntrada />);
    // Dois "Criar conta": o do hero e o do fechamento da página.
    expect(screen.getAllByText("Criar conta")).toHaveLength(2);
    expect(screen.getByText("Já tenho conta")).toBeTruthy();
    expect(document.getElementById("auth-pass")).toBeNull();
  });

  it("quem já entrou neste aparelho vai direto ao formulário", () => {
    localStorage.setItem("estante:ja-entrou", "1");
    render(<PortaDeEntrada />);
    expect(document.getElementById("auth-pass")).not.toBeNull();
    expect(document.getElementById("apresentacao-view")).toBeNull();
  });

  it("clicar em Já tenho conta abre o formulário de entrada", () => {
    render(<PortaDeEntrada />);
    fireEvent.click(screen.getByText("Já tenho conta"));
    expect(document.getElementById("auth-pass")).not.toBeNull();
    expect(document.getElementById("apresentacao-view")).toBeNull();
  });
});

// ---------- quem chega pela apresentação não tem conta ----------
// O botão único levava sempre ao modo "Entrar", e a pessoa tinha de
// achar o "criar conta" dentro do formulário — procurando de novo o
// caminho que ela acabou de escolher.
describe("a porta escolhida decide o modo do formulário", () => {
  it("Criar conta abre o formulário já em cadastro", () => {
    render(<PortaDeEntrada />);
    fireEvent.click(screen.getAllByText("Criar conta")[0]);
    expect(screen.getByRole("heading", { name: /criar conta/i })).toBeTruthy();
  });

  // O segundo "Criar conta", no fim da página, leva ao mesmo lugar.
  it("o Criar conta do fechamento também abre em cadastro", () => {
    render(<PortaDeEntrada />);
    fireEvent.click(screen.getAllByText("Criar conta")[1]);
    expect(screen.getByRole("heading", { name: /criar conta/i })).toBeTruthy();
  });

  it("Já tenho conta abre em entrar", () => {
    render(<PortaDeEntrada />);
    fireEvent.click(screen.getByText("Já tenho conta"));
    expect(screen.getByRole("heading", { name: /entrar/i })).toBeTruthy();
  });
});

// ---------- a volta para a recepção ----------
// Quem veio da apresentação e abriu o formulário não tinha como voltar.
// O "← Voltar" existe só nesse caso: quem já entrou neste aparelho nunca
// viu a apresentação, e um "Voltar" para ela seria uma porta para lugar
// nenhum.
describe("o ← Voltar do formulário", () => {
  it("aparece para quem veio da apresentação, e volta para ela", () => {
    render(<PortaDeEntrada />);
    fireEvent.click(screen.getByText("Já tenho conta"));
    const voltar = screen.getByRole("button", { name: /voltar/i });
    expect(voltar).toBeTruthy();
    fireEvent.click(voltar);
    expect(document.getElementById("apresentacao-view")).not.toBeNull();
    expect(document.getElementById("auth-pass")).toBeNull();
  });

  it("some para quem já entrou neste aparelho", () => {
    localStorage.setItem("estante:ja-entrou", "1");
    render(<PortaDeEntrada />);
    expect(document.getElementById("auth-pass")).not.toBeNull();
    expect(screen.queryByRole("button", { name: /voltar/i })).toBeNull();
  });
});

describe("demonstração e ajuda antes de entrar", () => {
  it("experimenta sem autenticar e segue para um cadastro sem exemplos", async () => {
    render(<PortaDeEntrada />);
    fireEvent.click(screen.getByRole("button", { name: "Experimentar uma estante" }));
    expect(
      await screen.findByRole("heading", { name: "Sua estante de exemplo." }, { timeout: 4000 })
    ).toBeTruthy();
    fireEvent.click(
      within(screen.getByRole("article", { name: "Berserk" })).getByRole("button", {
        name: "Aumentar capítulo",
      })
    );
    fireEvent.click(screen.getByRole("button", { name: "Criar minha estante" }));
    expect(screen.getByRole("heading", { name: "Criar conta" })).toBeTruthy();
    expect(screen.getByLabelText("Email").value).toBe("");
    expect(screen.queryByRole("article", { name: "Berserk" })).toBeNull();
  });

  it("a ajuda preserva email e senha e devolve o foco ao botão que a abriu", async () => {
    localStorage.setItem("estante:ja-entrou", "1");
    render(<PortaDeEntrada />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "leitor@example.com" } });
    fireEvent.change(screen.getByLabelText(/^Senha/), { target: { value: "Senha123" } });
    const ajuda = screen.getByRole("button", { name: "Ajuda" });
    ajuda.focus();
    fireEvent.click(ajuda);
    const dialogo = await screen.findByRole("dialog", { name: "Ajuda do Estanty" });
    expect(dialogo.contains(document.activeElement)).toBe(true);
    expect(document.getElementById("auth-email").closest("[inert]")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(ajuda));
    expect(screen.getByLabelText("Email").value).toBe("leitor@example.com");
    expect(screen.getByLabelText(/^Senha/).value).toBe("Senha123");
  });

  it("a ajuda preserva o progresso e sair da demonstração descarta as alterações", async () => {
    render(<PortaDeEntrada />);
    fireEvent.click(screen.getByRole("button", { name: "Experimentar uma estante" }));
    await screen.findByRole("heading", { name: "Sua estante de exemplo." }, { timeout: 4000 });
    fireEvent.click(
      within(screen.getByRole("article", { name: "Berserk" })).getByRole("button", {
        name: "Aumentar capítulo",
      })
    );
    fireEvent.click(screen.getByRole("button", { name: "Ajuda" }));
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "Fechar ajuda" }));
    expect(
      within(screen.getByRole("article", { name: "Berserk" })).getByRole("button", { name: "213" })
        .textContent
    ).toBe("213");
    fireEvent.click(screen.getByRole("button", { name: /voltar/i }));
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Experimentar uma estante" })
    );
    fireEvent.click(screen.getByRole("button", { name: "Experimentar uma estante" }));
    await screen.findByRole("heading", { name: "Sua estante de exemplo." }, { timeout: 4000 });
    expect(
      within(screen.getByRole("article", { name: "Berserk" })).getByRole("button", { name: "212" })
        .textContent
    ).toBe("212");
  });
});
