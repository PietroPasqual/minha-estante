import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

const cadastrar = vi.fn(async () => ({}));
let livres = new Set();
const nickDisponivel = vi.fn(async (n) => livres.has(n));

vi.mock("../../../services/authService", () => ({
  cadastrar: (...a) => cadastrar(...a),
  login: vi.fn(async () => ({})),
  recuperarSenha: vi.fn(async () => ({})),
}));
vi.mock("../../../services/perfilService", () => ({
  nickDisponivel: (...a) => nickDisponivel(...a),
}));

import AuthScreen from "../AuthScreen";

const digitar = (rotulo, valor) =>
  fireEvent.change(screen.getByLabelText(rotulo, { exact: false }), { target: { value: valor } });

const preencher = () => {
  fireEvent.change(document.getElementById("auth-name"), { target: { value: "Pietro" } });
  // por id, e não por rótulo: "Senha" casa também com o botão de
  // mostrar/ocultar, e o `getByLabelText` recusa dois
  fireEvent.change(document.getElementById("auth-email"), { target: { value: "p@x.com" } });
  fireEvent.change(document.getElementById("auth-pass"), {
    target: { value: "senha-bem-comprida-1" },
  });
};

beforeEach(() => {
  cadastrar.mockClear();
  nickDisponivel.mockClear();
  livres = new Set(["pietro_leitor", "vago"]);
});
afterEach(cleanup);

// ---------- escolher o @nick na hora de criar a conta ----------
// Antes ele só existia nas Configurações, e quem nunca abria aquela tela
// ficava sem apelido — invisível para a busca de amigos, que é
// justamente como uma pessoa acha a outra neste app.
describe("o @nick no cadastro", () => {
  it("o campo só existe no cadastro, não no login", () => {
    render(<AuthScreen modoInicial="login" />);
    expect(screen.queryByLabelText(/@nick/i)).toBeNull();
    cleanup();
    render(<AuthScreen modoInicial="cadastro" />);
    expect(screen.getByLabelText(/@nick/i)).toBeTruthy();
  });

  // O mesmo saneador das Configurações. Se os dois divergirem, a pessoa
  // digita um @nick no cadastro e encontra outro no perfil.
  it("saneia o que se digita, como nas Configurações", () => {
    render(<AuthScreen modoInicial="cadastro" />);
    digitar("@nick", "  Pietro Leitor!! ");
    expect(screen.getByLabelText(/@nick/i).value).toBe("pietroleitor");
  });

  // A pausa antes de conferir a chamada não é enfeite: a pergunta ao
  // banco só sairia 400ms depois da tecla, e sem esperar a asserção
  // passa por chegar cedo demais. Um mutante que tirou o piso das três
  // letras passou verde por causa disso.
  it("avisa que é curto demais e não pergunta ao banco", async () => {
    render(<AuthScreen modoInicial="cadastro" />);
    digitar("@nick", "pi");
    expect(await screen.findByText(/ao menos 3 caracteres/i)).toBeTruthy();
    await new Promise((r) => setTimeout(r, 450));
    expect(nickDisponivel, "perguntou ao banco por um @nick que nem serve").not.toHaveBeenCalled();
  });

  it("diz que está livre", async () => {
    render(<AuthScreen modoInicial="cadastro" />);
    digitar("@nick", "vago");
    expect(await screen.findByText(/@vago está livre/i)).toBeTruthy();
  });

  it("diz que está em uso", async () => {
    render(<AuthScreen modoInicial="cadastro" />);
    digitar("@nick", "ocupado");
    expect(await screen.findByText(/@ocupado já está em uso/i)).toBeTruthy();
  });

  // ---------- o aviso não pode virar promessa ----------
  // Sem a trava do envio, a pessoa lê "já está em uso", cria a conta
  // assim mesmo e descobre depois que ficou sem @nick nenhum.
  it("com o @nick ocupado, o cadastro não vai", async () => {
    render(<AuthScreen modoInicial="cadastro" />);
    preencher();
    digitar("@nick", "ocupado");
    await screen.findByText(/já está em uso/i);
    fireEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    await waitFor(() =>
      expect(screen.getByText(/Escolha outro @nick para continuar/)).toBeTruthy()
    );
    expect(cadastrar, "criou a conta com um @nick que não é dela").not.toHaveBeenCalled();
  });

  it("com o @nick livre, o cadastro leva o @nick junto", async () => {
    render(<AuthScreen modoInicial="cadastro" />);
    preencher();
    digitar("Nome de usuário", "Pietro");
    digitar("@nick", "pietro_leitor");
    await screen.findByText(/está livre/i);
    fireEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    await waitFor(() => expect(cadastrar).toHaveBeenCalled());
    expect(cadastrar.mock.calls[0]).toEqual([
      "p@x.com",
      "senha-bem-comprida-1",
      "Pietro",
      "pietro_leitor",
    ]);
  });

  it("sem @nick, o cadastro não é enviado", () => {
    render(<AuthScreen modoInicial="cadastro" />);
    preencher();
    fireEvent.submit(document.getElementById("auth-pass").closest("form"));
    expect(cadastrar).not.toHaveBeenCalled();
    expect(screen.getByText("Escolha seu @nick para continuar.")).toBeTruthy();
    expect(document.activeElement.id).toBe("auth-nick");
  });

  // ---------- a espera junta as teclas ----------
  // Sem ela, "pietro" seriam seis idas ao banco.
  //
  // ---------- e o intervalo aqui não é enfeite ----------
  // A primeira versão deste teste digitava as duas teclas no MESMO
  // tique. Aí qualquer espera serve, até `0`: o `clearTimeout` da
  // limpeza do efeito cancela a primeira antes de o relógio virar. Um
  // mutante que trocou 400 por 0 passou verde, e ele estava certo — o
  // teste provava o CANCELAMENTO, não a espera.
  //
  // Com uma pausa de verdade entre as teclas, uma espera de 0 já teria
  // ido ao banco quando a segunda chega, e a contagem acusa.
  it("digitar rápido não pergunta uma vez por tecla", async () => {
    render(<AuthScreen modoInicial="cadastro" />);
    digitar("@nick", "vag");
    await new Promise((r) => setTimeout(r, 60));
    digitar("@nick", "vago");
    await screen.findByText(/@vago está livre/i);
    expect(nickDisponivel, "foi ao banco antes de a pessoa parar de digitar").toHaveBeenCalledTimes(
      1
    );
    expect(nickDisponivel).toHaveBeenCalledWith("vago");
  });

  // A outra metade do mesmo mecanismo: a resposta de uma palavra que já
  // saiu do campo não pode dar o veredito da que está lá. Sem o
  // `cancelado`, a resposta lenta de "vago" (livre) chegaria depois e
  // apagaria o "em uso" de "ocupado".
  it("a resposta de um @nick antigo não sobrescreve o de agora", async () => {
    let soltarPrimeira;
    nickDisponivel.mockImplementationOnce(
      () => new Promise((r) => (soltarPrimeira = () => r(true)))
    );
    render(<AuthScreen modoInicial="cadastro" />);
    digitar("@nick", "vago");
    await new Promise((r) => setTimeout(r, 450));
    digitar("@nick", "ocupado");
    await screen.findByText(/@ocupado já está em uso/i);
    soltarPrimeira();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText(/está livre/i), "o veredito antigo voltou").toBeNull();
  });

  // Rede fora, ou o nick-no-cadastro.sql ainda não rodado: some com o
  // aviso em vez de acusar "ocupado" um @nick que talvez esteja livre.
  it("se a conferência falhar, não acusa nada e deixa criar", async () => {
    nickDisponivel.mockRejectedValueOnce(new Error("sem rede"));
    render(<AuthScreen modoInicial="cadastro" />);
    preencher();
    digitar("@nick", "vago");
    await waitFor(() => expect(nickDisponivel).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByText(/já está em uso/i)).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    await waitFor(() => expect(cadastrar).toHaveBeenCalled());
  });
});
