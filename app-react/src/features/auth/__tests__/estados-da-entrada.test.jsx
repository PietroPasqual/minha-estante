import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, act } from "@testing-library/react";

const login = vi.fn(async () => ({}));
const cadastrar = vi.fn(async () => ({}));
const recuperarSenha = vi.fn(async () => {});
vi.mock("../../../services/authService", () => ({
  login: (...a) => login(...a),
  cadastrar: (...a) => cadastrar(...a),
  logout: vi.fn(async () => {}),
  recuperarSenha: (...a) => recuperarSenha(...a),
  pegarSessao: vi.fn(async () => null),
}));
vi.mock("../../../services/perfilService", () => ({
  nickDisponivel: vi.fn(async () => true),
}));
vi.mock("../../../lib/supabase", () => ({ sb: { auth: {} } }));

import AuthScreen from "../AuthScreen";
import { mensagemDeAuth } from "../../../lib/erroAuth";

beforeEach(() => {
  for (const m of [login, cadastrar, recuperarSenha]) m.mockReset();
  login.mockResolvedValue({});
  cadastrar.mockResolvedValue({});
  recuperarSenha.mockResolvedValue();
});
afterEach(cleanup);

const calma = () => document.querySelector('.auth-msg-slot [role="status"]');
const urgente = () => document.querySelector('.auth-msg-slot [role="alert"]');
const enviarBtn = () => document.querySelector(".auth-actions .btn-primary");
const campo = (id) => document.getElementById(id);
const preencher = (email, senha) => {
  const nome = document.getElementById("auth-name");
  const nick = document.getElementById("auth-nick");
  if (nome && !nome.value) fireEvent.change(nome, { target: { value: "Ana" } });
  if (nick && !nick.value) fireEvent.change(nick, { target: { value: "ana_leitora" } });

  fireEvent.change(screen.getByPlaceholderText(/voce@email.com/i), { target: { value: email } });
  fireEvent.change(campo("auth-pass"), { target: { value: senha } });
};

// ---------- os quatro momentos da entrada ----------
// Com o E1 a mensagem virou dado e ganhou voz. Faltava a FORMA dos quatro
// momentos que a tela tem: estou trabalhando, deu certo, deu errado, e
// sem rede. Os quatro saíam iguais, e dois deles nem existiam como
// estado.

describe("trabalhando", () => {
  it("o botão desabilita e a região polida diz o que está acontecendo", async () => {
    let liberar;
    login.mockReturnValue(new Promise((r) => (liberar = r)));
    render(<AuthScreen />);
    preencher("p@x.com", "senha123");
    fireEvent.click(enviarBtn());

    await waitFor(() => expect(enviarBtn().disabled).toBe(true));
    expect(calma().textContent).toContain("Entrando");
    // E o formulário inteiro se declara ocupado: o botão apagado e o
    // "Entrando…" falam para quem olha e para quem ouve a mensagem; isto
    // fala para a tecnologia assistiva que a região está no meio de uma
    // operação.
    expect(document.querySelector("#auth-view form").getAttribute("aria-busy")).toBe("true");
    await act(async () => liberar({}));
  });

  // ---------- e o rótulo não muda, de propósito ----------
  // Trocar "Entrar" por "Entrando…" DENTRO do botão redimensionaria o
  // alvo debaixo do dedo de quem acabou de acertá-lo. Quem diz o
  // progresso é a mensagem, que tem altura reservada; o botão fica onde
  // está, do mesmo tamanho, e só apaga.
  it("o botão não muda de texto nem de tamanho enquanto trabalha", async () => {
    let liberar;
    login.mockReturnValue(new Promise((r) => (liberar = r)));
    render(<AuthScreen />);
    preencher("p@x.com", "senha123");
    const antes = enviarBtn().textContent;
    fireEvent.click(enviarBtn());

    await waitFor(() => expect(enviarBtn().disabled).toBe(true));
    expect(enviarBtn().textContent).toBe(antes);
    await act(async () => liberar({}));
  });

  it("o clique duplo no envio não dispara duas vezes", async () => {
    let liberar;
    login.mockReturnValue(new Promise((r) => (liberar = r)));
    render(<AuthScreen />);
    preencher("p@x.com", "senha123");
    fireEvent.click(enviarBtn());
    await waitFor(() => expect(enviarBtn().disabled).toBe(true));
    fireEvent.click(enviarBtn());

    expect(login).toHaveBeenCalledTimes(1);
    await act(async () => liberar({}));
  });

  // ---------- e o rodapé não tinha guarda nenhuma ----------
  // O envio tem `disabled={ocupado}` desde sempre. O "Enviar link de
  // recuperação" não tinha: dois cliques seguidos mandavam DOIS emails, e
  // o segundo costuma esbarrar no limite de tentativas do servidor — quem
  // clicou com pressa recebia "Muitas tentativas seguidas" por isso.
  it("o clique duplo em `Esqueci minha senha` também não", async () => {
    let liberar;
    recuperarSenha.mockReturnValue(new Promise((r) => (liberar = r)));
    render(<AuthScreen />);
    fireEvent.change(screen.getByPlaceholderText(/voce@email.com/i), {
      target: { value: "p@x.com" },
    });
    const link = document.querySelector(".link-btn.destino");
    fireEvent.click(link);
    await waitFor(() => expect(link.disabled).toBe(true));
    fireEvent.click(link);

    expect(recuperarSenha).toHaveBeenCalledTimes(1);
    await act(async () => liberar());
  });
});

// ---------- deu certo, e o caminho continua FORA do app ----------
// "Conta criada! Confira seu email se for pedido." é o fim de um fluxo e
// saía como uma linha de 13px igual a "Entrando…". É a única vez em que a
// pessoa precisa sair do app para continuar, e a forma tem de dizer isso.
describe("deu certo", () => {
  const sucessos = [
    [
      "o cadastro",
      async () => {
        render(<AuthScreen modoInicial="cadastro" />);
        preencher("p@x.com", "senha123");
        await act(async () => fireEvent.click(enviarBtn()));
      },
      /conta criada/i,
    ],
    [
      "o link de recuperação",
      async () => {
        render(<AuthScreen />);
        fireEvent.change(screen.getByPlaceholderText(/voce@email.com/i), {
          target: { value: "p@x.com" },
        });
        await act(async () => fireEvent.click(document.querySelector(".link-btn.destino")));
      },
      /enviamos um link/i,
    ],
  ];

  for (const [nome, agir, frase] of sucessos) {
    it(`${nome} sai como sucesso, e a tela tem uma forma própria para isso`, async () => {
      await agir();
      await waitFor(() => expect(calma().textContent).toMatch(frase));
      // A classe é o gancho da forma de bloco (`.auth-msg.ok` no CSS):
      // borda, fundo e corpo maior, em vez de mais uma linha igual às
      // outras. Sem ela, "acabou aqui, continue na sua caixa de entrada"
      // teria a mesma cara de "estou tentando".
      expect(calma().className).toContain("ok");
      expect(urgente().textContent).toBe("");
    });
  }
});

// ---------- deu errado, e a tela não dizia ONDE ----------
// `mensagemDeAuth` já traduzia o erro, e a frase saía embaixo do botão. Os
// quatro campos acima continuavam idênticos: a frase contava o que houve,
// e a pessoa relia o formulário inteiro para achar de quem era a culpa.
describe("deu errado", () => {
  const marcado = (id) => campo(id).getAttribute("aria-invalid") === "true";

  it("o e-mail já cadastrado marca o campo de email, e só ele", async () => {
    cadastrar.mockRejectedValue(new Error("User already registered"));
    render(<AuthScreen modoInicial="cadastro" />);
    preencher("p@x.com", "senha123");
    await act(async () => fireEvent.click(enviarBtn()));

    await waitFor(() => expect(marcado("auth-email")).toBe(true));
    expect(marcado("auth-pass")).toBe(false);
    // E o campo aponta para a frase que já está na tela: quem chega nele
    // pelo teclado ouve ali o motivo, sem procurar embaixo do botão.
    const aviso = document.getElementById("auth-email-aviso");
    expect(campo("auth-email").getAttribute("aria-describedby")).toContain(aviso.id);
    expect(aviso.textContent).toBe(mensagemDeAuth(new Error("User already registered")));
  });

  it("a senha recusada pelo servidor marca o campo de senha, e só ele", async () => {
    const erro = new Error("weak");
    erro.reasons = ["pwned"];
    cadastrar.mockRejectedValue(erro);
    render(<AuthScreen modoInicial="cadastro" />);
    preencher("p@x.com", "senha123");
    await act(async () => fireEvent.click(enviarBtn()));

    await waitFor(() => expect(marcado("auth-pass")).toBe(true));
    expect(marcado("auth-email")).toBe(false);
  });

  // O servidor sabe que um dos dois está errado e NÃO diz qual. Marcar só
  // um inventaria uma certeza que a resposta não tem.
  it("credenciais inválidas marcam os dois, porque o servidor não diz qual", async () => {
    login.mockRejectedValue(new Error("Invalid login credentials"));
    render(<AuthScreen />);
    preencher("p@x.com", "senha123");
    await act(async () => fireEvent.click(enviarBtn()));

    await waitFor(() => expect(marcado("auth-email")).toBe(true));
    expect(marcado("auth-pass")).toBe(true);
  });

  it("a marca some quando a pessoa tenta de novo", async () => {
    login.mockRejectedValue(new Error("Invalid login credentials"));
    render(<AuthScreen />);
    preencher("p@x.com", "senha123");
    await act(async () => fireEvent.click(enviarBtn()));
    await waitFor(() => expect(marcado("auth-email")).toBe(true));

    login.mockResolvedValue({});
    await act(async () => fireEvent.click(enviarBtn()));
    await waitFor(() => expect(marcado("auth-email")).toBe(false));
  });

  it("o erro do @nick marca o @nick, e não o email nem a senha", async () => {
    render(<AuthScreen modoInicial="cadastro" />);
    fireEvent.change(campo("auth-nick"), { target: { value: "pi" } });
    preencher("p@x.com", "senha123");
    await act(async () => fireEvent.submit(enviarBtn().closest("form")));

    expect(marcado("auth-nick")).toBe(true);
    expect(marcado("auth-email")).toBe(false);
    expect(cadastrar).not.toHaveBeenCalled();
  });
});

// ---------- sem rede ----------
// A conferência do @nick falha em silêncio DE PROPÓSITO: acusar "ocupado"
// um @nick talvez livre é pior que não dizer nada, e o comentário do
// efeito explica. O envio é o oposto — ele tem de falar, senão o botão
// simplesmente não faz nada e a pessoa fica clicando.
describe("sem rede", () => {
  it("o envio diz que não há conexão, e não culpa campo nenhum", async () => {
    const erro = new TypeError("Failed to fetch");
    login.mockRejectedValue(erro);
    render(<AuthScreen />);
    preencher("p@x.com", "senha123");
    await act(async () => fireEvent.click(enviarBtn()));

    await waitFor(() => expect(urgente().textContent).toBe(mensagemDeAuth(erro)));
    expect(urgente().textContent).toMatch(/sem conexão/i);
    // Nenhum campo marcado: a internet caiu, o email e a senha estão
    // certos, e mandar a pessoa consertá-los seria mentira.
    expect(campo("auth-email").getAttribute("aria-invalid")).toBe(null);
    expect(campo("auth-pass").getAttribute("aria-invalid")).toBe(null);
  });

  it("e o botão volta a funcionar depois da falha", async () => {
    login.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<AuthScreen />);
    preencher("p@x.com", "senha123");
    await act(async () => fireEvent.click(enviarBtn()));

    await waitFor(() => expect(enviarBtn().disabled).toBe(false));
  });

  it("a conferência do @nick continua se calando", async () => {
    const { nickDisponivel } = await import("../../../services/perfilService");
    nickDisponivel.mockRejectedValue(new TypeError("Failed to fetch"));
    vi.useFakeTimers();
    render(<AuthScreen modoInicial="cadastro" />);
    fireEvent.change(campo("auth-nick"), { target: { value: "pietro" } });
    await act(async () => {
      vi.advanceTimersByTime(500);
    });
    vi.useRealTimers();

    // Sem veredito: nem "livre" nem "ocupado". O aviso fica vazio em vez
    // de acusar um @nick que talvez esteja livre.
    expect(document.getElementById("auth-nick-aviso").textContent).toBe("");
  });
});
