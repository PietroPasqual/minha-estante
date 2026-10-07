import { describe, it, expect, beforeEach, vi } from "vitest";

const auth = vi.hoisted(() => ({
  signUp: vi.fn(),
  resend: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  getSession: vi.fn(),
}));
vi.mock("../lib/supabase", () => ({ sb: { auth } }));
vi.mock("../lib/cache", () => ({ limparCache: vi.fn(), limparDadosDaConta: vi.fn() }));

import { cadastrar, logout, reenviarConfirmacao, recuperarSenha } from "./authService";

// ---------- o que sai para o Supabase Auth ----------
// O app não guarda senha nem sessão: quem cuida das duas é o Supabase
// Auth. O que se confere aqui é o que o app PEDE a ele — para onde o
// link do e-mail volta, e que o reenvio é o do cadastro.

beforeEach(() => {
  for (const f of Object.values(auth)) f.mockReset();
  auth.signUp.mockResolvedValue({ data: { user: { id: "u1" }, session: null }, error: null });
  auth.resend.mockResolvedValue({ data: {}, error: null });
  auth.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
  window.history.replaceState(null, "", "/app/");
});

describe("cadastro", () => {
  it("o link de confirmação volta para o app, no mesmo endereço", async () => {
    await cadastrar("ana@x.com", "senha123", "Ana", "ana");
    const pedido = auth.signUp.mock.calls[0][0];
    expect(pedido.email).toBe("ana@x.com");
    expect(pedido.password).toBe("senha123");
    expect(pedido.options.emailRedirectTo).toBe(window.location.origin + "/app/");
    // o @nick continua viajando nos metadados — ver o cabeçalho do authService
    expect(pedido.options.data).toEqual({ display_name: "Ana", username: "ana" });
  });

  // Com "Confirm email" ligado, o cadastro volta SEM sessão. Quem decide
  // o que dizer é a tela; o serviço só não pode esconder isso dela.
  it("devolve a resposta inteira, com a sessão nula", async () => {
    const r = await cadastrar("ana@x.com", "senha123", "Ana", "ana");
    expect(r.session).toBeNull();
  });

  it("erro do Auth sobe como erro", async () => {
    auth.signUp.mockResolvedValue({ data: {}, error: new Error("User already registered") });
    await expect(cadastrar("ana@x.com", "senha123", "Ana", "ana")).rejects.toThrow(
      /already registered/
    );
  });

  it.each([
    ["", "ana"],
    ["   ", "ana"],
    ["a".repeat(31), "ana"],
    ["Ana", ""],
    ["Ana", undefined],
    ["Ana", "an"],
    ["Ana", "ana-leitora"],
    ["Ana", "a".repeat(21)],
  ])("recusa perfil inválido antes de chamar o Auth: %s / %s", async (nome, nick) => {
    await expect(cadastrar("ana@x.com", "senha123", nome, nick)).rejects.toThrow();
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("envia o nome sem espaços nas pontas e o nick obrigatório", async () => {
    await cadastrar("ana@x.com", "senha123", "  Ana  ", "ana_leitora");
    expect(auth.signUp.mock.calls[0][0].options.data).toEqual({
      display_name: "Ana",
      username: "ana_leitora",
    });
  });
});

describe("reenviar a confirmação", () => {
  it("pede o reenvio do CADASTRO, para o mesmo endereço de volta", async () => {
    await reenviarConfirmacao("ana@x.com");
    expect(auth.resend).toHaveBeenCalledWith({
      type: "signup",
      email: "ana@x.com",
      options: { emailRedirectTo: window.location.origin + "/app/" },
    });
  });

  it("o limite do servidor sobe como erro, para a tela traduzir", async () => {
    auth.resend.mockResolvedValue({
      data: {},
      error: new Error("For security purposes, you can only request this after 47 seconds."),
    });
    await expect(reenviarConfirmacao("ana@x.com")).rejects.toThrow(/47 seconds/);
  });
});

describe("recuperar a senha", () => {
  it("continua voltando para o mesmo endereço", async () => {
    await recuperarSenha("ana@x.com");
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("ana@x.com", {
      redirectTo: window.location.origin + "/app/",
    });
  });
});

// ---------- sair é sair DESTE aparelho ----------
// `signOut()` sem escopo é `global` no Supabase, e derrubava a sessão de
// todos os aparelhos da conta a cada "Sair". Em 24/09 o dono saiu no
// computador e o celular teve de entrar de novo, sem a estante guardada.
// Derrubar os outros é o botão próprio (`sairDosOutrosAparelhos`).
describe("logout", () => {
  it("encerra só a sessão deste aparelho", async () => {
    auth.signOut.mockResolvedValue({ error: null });
    await logout();
    expect(auth.signOut).toHaveBeenCalledTimes(1);
    expect(auth.signOut.mock.calls[0][0]).toEqual({ scope: "local" });
  });

  it("um erro do Auth sobe, em vez de virar saída silenciosa", async () => {
    auth.signOut.mockResolvedValue({ error: new Error("network") });
    await expect(logout()).rejects.toThrow("network");
  });
});
