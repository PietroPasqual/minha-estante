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
    expect(screen.getByText("Entrar")).toBeTruthy();
    expect(document.getElementById("auth-pass")).toBeNull();
  });

  it("quem já entrou neste aparelho vai direto ao formulário", () => {
    localStorage.setItem("estante:ja-entrou", "1");
    render(<PortaDeEntrada />);
    expect(document.getElementById("auth-pass")).not.toBeNull();
    expect(document.getElementById("apresentacao-view")).toBeNull();
  });

  it("clicar em Entrar na apresentação abre o formulário", () => {
    render(<PortaDeEntrada />);
    fireEvent.click(screen.getByText("Entrar"));
    expect(document.getElementById("auth-pass")).not.toBeNull();
    expect(document.getElementById("apresentacao-view")).toBeNull();
  });
});
