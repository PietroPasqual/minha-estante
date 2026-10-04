import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, act } from "@testing-library/react";

const cadastrar = vi.fn(async () => ({}));
vi.mock("../../../services/authService", () => ({
  login: vi.fn(async () => ({})),
  cadastrar: (...a) => cadastrar(...a),
  logout: vi.fn(async () => {}),
  recuperarSenha: vi.fn(async () => {}),
  pegarSessao: vi.fn(async () => null),
}));
vi.mock("../../../lib/supabase", () => ({ sb: { auth: {} } }));

import AuthScreen from "../AuthScreen";

beforeEach(() => cadastrar.mockClear());
afterEach(cleanup);

const irParaCadastro = () => {
  fireEvent.click(screen.getByText(/criar conta/i));
};

// ---------- a tela avisa ANTES, e não depois da viagem ----------
// O painel do Supabase está com "Password requirements: Letters and
// digits", e a tela prometia só "mínimo 6 caracteres". Uma senha de sete
// letras passava daqui e era recusada lá — a pessoa só descobria a regra
// depois de enviar.
//
// A tradução do erro do servidor continua existindo (lib/erroAuth.js);
// ela é a rede de proteção para o intervalo entre mudar a regra no
// painel e mudar aqui. Mas o caminho normal não pode depender dela.
describe("a regra da senha na tela de entrada", () => {
  it("senha só de letras nem chega a ir para a rede", async () => {
    render(<AuthScreen />);
    irParaCadastro();

    fireEvent.change(screen.getByPlaceholderText(/voce@email.com/i), {
      target: { value: "p@x.com" },
    });
    const campoSenha = document.getElementById("auth-pass");
    fireEvent.change(campoSenha, { target: { value: "senhasenha" } });

    await act(async () => {
      fireEvent.submit(campoSenha.closest("form"));
    });

    expect(cadastrar).not.toHaveBeenCalled();
    expect(screen.getByText(/pelo menos um número/i)).toBeTruthy();
  });

  it("senha com letra e número segue para a rede", async () => {
    render(<AuthScreen />);
    irParaCadastro();
    fireEvent.change(document.getElementById("auth-name"), { target: { value: "Ana" } });
    fireEvent.change(document.getElementById("auth-nick"), { target: { value: "ana_leitora" } });

    fireEvent.change(screen.getByPlaceholderText(/voce@email.com/i), {
      target: { value: "p@x.com" },
    });
    const campoSenha = document.getElementById("auth-pass");
    fireEvent.change(campoSenha, { target: { value: "senha1" } });

    await act(async () => {
      fireEvent.submit(campoSenha.closest("form"));
    });

    expect(cadastrar).toHaveBeenCalled();
  });

  // No login a senha já existe. Recusar aqui trancaria quem criou a
  // conta quando a regra do servidor era outra — e a regra do servidor
  // MUDOU hoje, então essa gente existe.
  it("no login a regra não é aplicada", async () => {
    render(<AuthScreen />);
    const campoSenha = document.getElementById("auth-pass");
    fireEvent.change(screen.getByPlaceholderText(/voce@email.com/i), {
      target: { value: "p@x.com" },
    });
    fireEvent.change(campoSenha, { target: { value: "senhaantiga" } });

    await act(async () => {
      fireEvent.submit(campoSenha.closest("form"));
    });

    expect(screen.queryByText(/pelo menos um número/i)).toBeNull();
  });

  // ---------- este teste mudou junto com a decisão ----------
  // Ele já se chamava "a dica embaixo do campo", mas conferia o
  // `placeholder` — e placeholder some ao primeiro caractere, ou seja,
  // exatamente quando a regra passa a ser necessária. A regra saiu de lá
  // e foi para a etiqueta, onde fica visível com o campo preenchido.
  //
  // A pergunta é a mesma; mudou o lugar onde ela é feita. E ganhou uma
  // asserção a mais, que é o ponto de ter mudado: a regra continua
  // legível DEPOIS de digitar.
  it("a regra diz as duas exigências, e continua na tela com o campo preenchido", () => {
    render(<AuthScreen />);
    irParaCadastro();
    const dica = document.querySelector('label[for="auth-pass"] .label-hint');
    expect(dica, "a regra sumiu da etiqueta da senha").toBeTruthy();
    expect(dica.textContent).toMatch(/letras/i);
    expect(dica.textContent).toMatch(/números/i);

    fireEvent.change(document.getElementById("auth-pass"), { target: { value: "abc" } });
    expect(
      document.querySelector('label[for="auth-pass"] .label-hint').textContent,
      "a regra sumiu assim que a pessoa começou a digitar"
    ).toMatch(/letras/i);
  });

  // No login ela não aparece: a senha de quem já tem conta é a que é, e
  // cobrar a regra de hoje de uma conta antiga seria dizer que ela está
  // errada.
  it("e no login a regra não é cobrada", () => {
    render(<AuthScreen />);
    expect(document.querySelector('label[for="auth-pass"] .label-hint')).toBeNull();
  });
});
