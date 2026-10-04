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
  const nome = document.getElementById("auth-name");
  const nick = document.getElementById("auth-nick");
  if (nome && !nome.value) fireEvent.change(nome, { target: { value: "Ana" } });
  if (nick && !nick.value) fireEvent.change(nick, { target: { value: "ana_leitora" } });

  fireEvent.change(screen.getByPlaceholderText(/voce@email.com/i), { target: { value: email } });
  fireEvent.change(document.getElementById("auth-pass"), { target: { value: senha } });
};
const enviar = () => fireEvent.click(document.querySelector(".auth-actions .btn-primary"));

// ---------- as duas regiões DA MENSAGEM, e não quaisquer duas ----------
// O E5 acrescentou uma terceira região viva na mesma tela: um `.sr-only`
// que anuncia a troca de modo. Ela é legítima e polida também, então um
// `[role="status"]` solto passou a casar com a errada — a que vem antes
// no DOM. Estes testes perguntam sobre a mensagem do formulário, e agora
// dizem isso no seletor.
const calma = () => document.querySelector('.auth-msg-slot [role="status"]');
const urgente = () => document.querySelector('.auth-msg-slot [role="alert"]');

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
    expect(calma()).toBeTruthy();
    expect(calma().getAttribute("aria-live")).toBe("polite");
    expect(urgente()).toBeTruthy();
    expect(urgente().getAttribute("aria-live")).toBe("assertive");
  });

  it("o erro do login vai para a região que interrompe, com o texto de `mensagemDeAuth`", async () => {
    const erro = new Error("Invalid login credentials");
    login.mockRejectedValue(erro);
    render(<AuthScreen />);
    preencher("p@x.com", "senha123");
    enviar();

    await waitFor(() => expect(urgente().textContent).not.toBe(""));
    // O texto é o que a porta única de tradução devolve — a tela não
    // reescreve erro de servidor por conta própria.
    expect(urgente().textContent).toBe(mensagemDeAuth(erro));
    // E não sai também pela região calma: seria anunciado duas vezes.
    expect(calma().textContent).toBe("");
  });

  it("o progresso vai para a região que NÃO interrompe", async () => {
    let liberar;
    login.mockReturnValue(new Promise((r) => (liberar = r)));
    render(<AuthScreen />);
    preencher("p@x.com", "senha123");
    enviar();

    await waitFor(() => expect(calma().textContent).toContain("Entrando"));
    expect(urgente().textContent).toBe("");
    liberar({});
  });

  it("o sucesso do cadastro também, e com a marca de `ok`", async () => {
    cadastrar.mockResolvedValue({});
    render(<AuthScreen modoInicial="cadastro" />);
    preencher("p@x.com", "senha123");
    enviar();

    await waitFor(() => expect(calma().textContent).toContain("Conta criada"));
    // A classe é o que liga o marcador `✓` — sem ela a boa notícia sai
    // com a mesma cara do erro, que era o estado anterior da tela.
    expect(calma().className).toContain("ok");
  });

  it("trocar de modo apaga a mensagem, para o anúncio não repetir a antiga", async () => {
    login.mockRejectedValue(new Error("Invalid login credentials"));
    render(<AuthScreen />);
    preencher("p@x.com", "senha123");
    enviar();
    await waitFor(() => expect(urgente().textContent).not.toBe(""));

    // a troca de modo é a aba do topo do cartão
    fireEvent.click(screen.getByRole("tab", { name: /^Criar conta$/ }));
    expect(urgente().textContent).toBe("");
    expect(calma().textContent).toBe("");
  });
});
