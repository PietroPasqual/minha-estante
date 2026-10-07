import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

const login = vi.fn(async () => ({}));
const cadastrar = vi.fn(async () => ({}));
const reenviarConfirmacao = vi.fn(async () => {});
vi.mock("../../../services/authService", () => ({
  login: (...a) => login(...a),
  cadastrar: (...a) => cadastrar(...a),
  reenviarConfirmacao: (...a) => reenviarConfirmacao(...a),
  logout: vi.fn(async () => {}),
  recuperarSenha: vi.fn(async () => {}),
  pegarSessao: vi.fn(async () => null),
}));
vi.mock("../../../services/perfilService", () => ({
  nickDisponivel: vi.fn(async () => true),
}));
vi.mock("../../../lib/supabase", () => ({ sb: { auth: {} } }));

import AuthScreen from "../AuthScreen";
import PortaDeEntrada from "../PortaDeEntrada";

// ---------- "Confirm email" ligado no painel ----------
// Com a confirmação obrigatória, existe um estado que o app não tratava:
// a conta criada e ainda não confirmada. O cadastro volta SEM sessão, o
// login antes do clique no link volta `email_not_confirmed`, e o link
// vencido volta com o erro no endereço. Nos três casos a pessoa precisa
// saber o que fazer — e poder pedir outro link.

const erroNaoConfirmado = () =>
  Object.assign(new Error("Email not confirmed"), { code: "email_not_confirmed", status: 400 });

beforeEach(() => {
  for (const m of [login, cadastrar, reenviarConfirmacao]) m.mockReset();
  login.mockResolvedValue({});
  cadastrar.mockResolvedValue({ user: { id: "u1" }, session: null });
  reenviarConfirmacao.mockResolvedValue();
  window.history.replaceState(null, "", "/");
});
afterEach(cleanup);

const calma = () => document.querySelector('.auth-msg-slot [role="status"]');
const urgente = () => document.querySelector('.auth-msg-slot [role="alert"]');
const enviarBtn = () => document.querySelector(".auth-actions .btn-primary");
const reenvio = () => screen.queryByRole("button", { name: /reenviar link de confirmação/i });
const preencher = (email, senha = "senha123") => {
  const nome = document.getElementById("auth-name");
  const nick = document.getElementById("auth-nick");
  if (nome && !nome.value) fireEvent.change(nome, { target: { value: "Ana" } });
  if (nick && !nick.value) fireEvent.change(nick, { target: { value: "ana_leitora" } });

  fireEvent.change(screen.getByPlaceholderText(/voce@email.com/i), { target: { value: email } });
  fireEvent.change(document.getElementById("auth-pass"), { target: { value: senha } });
};

describe("login antes de confirmar o e-mail", () => {
  it("diz o que fazer e oferece o reenvio", async () => {
    login.mockRejectedValue(erroNaoConfirmado());
    render(<AuthScreen />);
    expect(reenvio(), "o reenvio não pode existir antes de ser preciso").toBeNull();

    preencher("ana@x.com");
    fireEvent.click(enviarBtn());

    await waitFor(() => expect(urgente().textContent).toMatch(/confirme seu e-mail/i));
    expect(reenvio()).not.toBeNull();
    expect(reenvio().textContent).toContain("ana@x.com");
  });

  it("o reenvio pede o link para o endereço do campo e confirma para onde foi", async () => {
    login.mockRejectedValue(erroNaoConfirmado());
    render(<AuthScreen />);
    preencher("  ana@x.com ");
    fireEvent.click(enviarBtn());
    await waitFor(() => expect(reenvio()).not.toBeNull());

    fireEvent.click(reenvio());
    await waitFor(() => expect(reenviarConfirmacao).toHaveBeenCalledWith("ana@x.com"));
    await waitFor(() =>
      expect(calma().textContent).toMatch(/novo link de confirmação.*ana@x\.com/i)
    );
  });

  // O Supabase limita o reenvio e diz quanto esperar. A frase que chega
  // é a do `mensagemDeAuth`, e não o inglês cru.
  it("o limite do servidor chega traduzido", async () => {
    login.mockRejectedValue(erroNaoConfirmado());
    reenviarConfirmacao.mockRejectedValue(
      new Error("For security purposes, you can only request this after 47 seconds.")
    );
    render(<AuthScreen />);
    preencher("ana@x.com");
    fireEvent.click(enviarBtn());
    await waitFor(() => expect(reenvio()).not.toBeNull());

    fireEvent.click(reenvio());
    await waitFor(() =>
      expect(urgente().textContent).toBe("Espere 47 segundos antes de tentar de novo.")
    );
  });

  it("outro erro de login não mostra o reenvio", async () => {
    login.mockRejectedValue(new Error("Invalid login credentials"));
    render(<AuthScreen />);
    preencher("ana@x.com");
    fireEvent.click(enviarBtn());
    await waitFor(() => expect(urgente().textContent).toMatch(/incorretos/));
    expect(reenvio()).toBeNull();
  });

  it("trocar de modo esconde o reenvio", async () => {
    login.mockRejectedValue(erroNaoConfirmado());
    render(<AuthScreen />);
    preencher("ana@x.com");
    fireEvent.click(enviarBtn());
    await waitFor(() => expect(reenvio()).not.toBeNull());

    fireEvent.click(screen.getByRole("tab", { name: "Criar conta" }));
    expect(reenvio()).toBeNull();
  });
});

describe("cadastro com confirmação obrigatória", () => {
  it("sem sessão: diz para onde foi o link, e oferece o reenvio", async () => {
    render(<AuthScreen modoInicial="cadastro" />);
    preencher("novo@x.com", "senha123");
    fireEvent.click(enviarBtn());

    await waitFor(() => expect(calma().textContent).toContain("Conta criada"));
    expect(calma().textContent).toMatch(/link de confirmação para novo@x\.com/);
    expect(reenvio()).not.toBeNull();
  });

  // Com "Confirm email" DESLIGADO (o estado de hoje) o cadastro volta com
  // sessão e o app troca de tela sozinho. Nada de reenvio: não há o que
  // confirmar.
  it("com sessão: nada de reenvio", async () => {
    cadastrar.mockResolvedValue({ user: { id: "u1" }, session: { access_token: "t" } });
    render(<AuthScreen modoInicial="cadastro" />);
    preencher("novo@x.com", "senha123");
    fireEvent.click(enviarBtn());

    await waitFor(() => expect(calma().textContent).toContain("Conta criada"));
    expect(reenvio()).toBeNull();
  });
});

describe("o link do e-mail que voltou com erro", () => {
  const LINK_VENCIDO =
    "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired";

  it("a tela de entrada diz que o link venceu", () => {
    window.history.replaceState(null, "", "/" + LINK_VENCIDO);
    render(<AuthScreen />);
    expect(urgente().textContent).toMatch(/link expirou ou já foi usado/);
  });

  // Recarregar a página não pode repetir um aviso que já foi dado.
  it("o endereço é limpo depois de lido", () => {
    window.history.replaceState(null, "", "/" + LINK_VENCIDO);
    render(<AuthScreen />);
    expect(window.location.hash).toBe("");
  });

  // O link costuma ser aberto num aparelho em que a pessoa nunca entrou —
  // e ali a primeira tela era a apresentação, que escondia o aviso.
  it("num aparelho novo, vai direto ao formulário em vez da apresentação", () => {
    window.history.replaceState(null, "", "/" + LINK_VENCIDO);
    render(<PortaDeEntrada />);
    expect(document.getElementById("auth-email")).not.toBeNull();
    expect(urgente().textContent).toMatch(/link expirou/);
  });

  // O erro pode vir na busca (fluxo PKCE) junto de outro parâmetro do
  // app: sai só o que é do erro.
  it("limpa só os parâmetros do erro, e deixa os outros", () => {
    window.history.replaceState(null, "", "/?share=abc&error=access_denied&error_code=otp_expired");
    render(<AuthScreen />);
    expect(window.location.search).toBe("?share=abc");
  });

  it("endereço sem erro não mostra aviso nenhum", () => {
    window.history.replaceState(null, "", "/?share=abc");
    render(<AuthScreen />);
    expect(urgente().textContent).toBe("");
    expect(window.location.search).toBe("?share=abc");
  });
});
