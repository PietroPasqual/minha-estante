import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

const login = vi.fn(async () => ({}));
const cadastrar = vi.fn(async () => ({}));
vi.mock("../../../services/authService", () => ({
  login: (...a) => login(...a),
  cadastrar: (...a) => cadastrar(...a),
  logout: vi.fn(async () => {}),
  recuperarSenha: vi.fn(async () => {}),
  pegarSessao: vi.fn(async () => null),
}));
vi.mock("../../../lib/supabase", () => ({ sb: { auth: {} } }));

import AuthScreen from "../AuthScreen";
import { mensagemDeAuth } from "../../../lib/erroAuth";

beforeEach(() => {
  login.mockReset();
  cadastrar.mockReset();
});
afterEach(cleanup);

const preencher = (email, senha) => {
  fireEvent.change(screen.getByPlaceholderText(/voce@email.com/i), { target: { value: email } });
  fireEvent.change(document.getElementById("auth-pass"), { target: { value: senha } });
};
const enviar = () => fireEvent.click(document.querySelector(".auth-actions .btn-primary"));

// ---------- a tela respondia, e ninguém era avisado ----------
// A mensagem da entrada era uma `div` sem `role` e sem `aria-live`. Quem
// usa leitor de tela apertava "Entrar", o pedido falhava, e NADA era
// anunciado: o foco continuava no botão e a tela, para essa pessoa, não
// tinha respondido.
//
// Duas regiões, e não uma que troca de urgência: erro interrompe
// (`alert`/`assertive`), progresso e sucesso não (`status`/`polite`).
// Trocar o `role` ou o `aria-live` do mesmo elemento é o que os leitores
// de tela tratam de forma inconsistente, e uma região que só nasce junto
// com o texto pode não ser anunciada nunca — o mesmo motivo já escrito
// no aviso do @nick.
describe("a mensagem da entrada é anunciada", () => {
  it("as duas regiões existem antes de haver o que dizer", () => {
    render(<AuthScreen />);
    // Vazias, mas no DOM: é a condição para o `aria-live` funcionar.
    expect(document.querySelector('[role="status"][aria-live="polite"]')).toBeTruthy();
    expect(document.querySelector('[role="alert"][aria-live="assertive"]')).toBeTruthy();
  });

  it("o erro do login vai para a região que interrompe, com o texto de `mensagemDeAuth`", async () => {
    const erro = new Error("Invalid login credentials");
    login.mockRejectedValue(erro);
    render(<AuthScreen />);
    preencher("p@x.com", "senha123");
    enviar();

    const urgente = document.querySelector('[role="alert"]');
    await waitFor(() => expect(urgente.textContent).not.toBe(""));
    // O texto é o que a porta única de tradução devolve — a tela não
    // reescreve erro de servidor por conta própria.
    expect(urgente.textContent).toBe(mensagemDeAuth(erro));
    // E não sai também pela região calma: seria anunciado duas vezes.
    expect(document.querySelector('[role="status"]').textContent).toBe("");
  });

  it("o progresso vai para a região que NÃO interrompe", async () => {
    let liberar;
    login.mockReturnValue(new Promise((r) => (liberar = r)));
    render(<AuthScreen />);
    preencher("p@x.com", "senha123");
    enviar();

    const calma = document.querySelector('[role="status"]');
    await waitFor(() => expect(calma.textContent).toContain("Entrando"));
    expect(document.querySelector('[role="alert"]').textContent).toBe("");
    liberar({});
  });

  it("o sucesso do cadastro também, e com a marca de `ok`", async () => {
    cadastrar.mockResolvedValue({});
    render(<AuthScreen modoInicial="cadastro" />);
    preencher("p@x.com", "senha123");
    enviar();

    const calma = document.querySelector('[role="status"]');
    await waitFor(() => expect(calma.textContent).toContain("Conta criada"));
    // A classe é o que liga o marcador `✓` — sem ela a boa notícia sai
    // com a mesma cara do erro, que era o estado anterior da tela.
    expect(calma.className).toContain("ok");
  });

  it("trocar de modo apaga a mensagem, para o anúncio não repetir a antiga", async () => {
    login.mockRejectedValue(new Error("Invalid login credentials"));
    render(<AuthScreen />);
    preencher("p@x.com", "senha123");
    enviar();
    const urgente = document.querySelector('[role="alert"]');
    await waitFor(() => expect(urgente.textContent).not.toBe(""));

    fireEvent.click(screen.getByRole("button", { name: /^Criar conta$/ }));
    expect(document.querySelector('[role="alert"]').textContent).toBe("");
    expect(document.querySelector('[role="status"]').textContent).toBe("");
  });
});
