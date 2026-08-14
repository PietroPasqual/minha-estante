import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";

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
    expect(screen.getByText("Criar conta")).toBeTruthy();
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
    fireEvent.click(screen.getByText("Criar conta"));
    expect(screen.getByRole("heading", { name: /criar conta/i })).toBeTruthy();
  });

  it("Já tenho conta abre em entrar", () => {
    render(<PortaDeEntrada />);
    fireEvent.click(screen.getByText("Já tenho conta"));
    expect(screen.getByRole("heading", { name: /entrar/i })).toBeTruthy();
  });
});
