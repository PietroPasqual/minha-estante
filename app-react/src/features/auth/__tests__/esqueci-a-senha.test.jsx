import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, act } from "@testing-library/react";

const recuperarSenha = vi.fn(async () => {});
vi.mock("../../../services/authService", () => ({
  login: vi.fn(async () => ({})),
  cadastrar: vi.fn(async () => ({})),
  logout: vi.fn(async () => {}),
  recuperarSenha: (...a) => recuperarSenha(...a),
  pegarSessao: vi.fn(async () => null),
}));
vi.mock("../../../lib/supabase", () => ({ sb: { auth: {} } }));

import AuthScreen from "../AuthScreen";
import { mensagemDeAuth } from "../../../lib/erroAuth";

beforeEach(() => {
  recuperarSenha.mockReset();
  recuperarSenha.mockResolvedValue();
});
afterEach(cleanup);

const botao = () => document.querySelector(".link-btn.destino");
const preencherEmail = (v) =>
  fireEvent.change(screen.getByPlaceholderText(/voce@email.com/i), { target: { value: v } });

// ---------- um link cinza que disparava email na hora ----------
// O controle ficava no rodapé, com cor de texto apagado, e clicá-lo
// MANDAVA o email de recuperação imediatamente, usando o que estivesse no
// campo. Sem confirmação, e sem dizer para qual endereço. Com o campo
// vazio, a resposta era "Digite seu email primeiro" — a pessoa descobria
// a ordem certa depois de errar.
//
// A ação não mudou: `authService.recuperarSenha` e o `RecoveryModal`
// continuam intocados. O que mudou é o caminho ATÉ ela dizer o que vai
// acontecer, antes de acontecer.
describe("o caminho até a recuperação de senha", () => {
  it("com o campo vazio, o rótulo pede o email em vez de deixar errar", () => {
    render(<AuthScreen />);
    expect(botao().textContent).toMatch(/preencha o email/i);
  });

  it("com o email preenchido, ele diz o que vai fazer e para onde", () => {
    render(<AuthScreen />);
    preencherEmail("pietro@exemplo.com");
    expect(botao().textContent).toMatch(/enviar link/i);
    expect(botao().textContent).toContain("pietro@exemplo.com");
  });

  it("e a confirmação repete o endereço, para pegar email digitado errado", async () => {
    render(<AuthScreen />);
    preencherEmail("pietro@exemplo.com");
    await act(async () => {
      fireEvent.click(botao());
    });
    await waitFor(() =>
      expect(document.querySelector(".auth-msg-slot .ok").textContent).toContain(
        "pietro@exemplo.com"
      )
    );
    expect(recuperarSenha).toHaveBeenCalledWith("pietro@exemplo.com");
  });

  // A guarda continua sendo guarda: quem chega pelo teclado, ou clica
  // rápido demais, não dispara pedido sem endereço.
  it("clicar com o campo vazio não chama a rede, e leva o foco ao email", async () => {
    render(<AuthScreen />);
    await act(async () => {
      fireEvent.click(botao());
    });
    expect(recuperarSenha).not.toHaveBeenCalled();
    expect(document.activeElement.id).toBe("auth-email");
    expect(document.querySelector('.auth-msg-slot [role="alert"]').textContent).toMatch(
      /preencha o email/i
    );
  });

  // A primeira versão deste caso cobrava o texto padrão ("Não foi
  // possível enviar o link") para um erro qualquer — e caiu, porque o
  // `mensagemDeAuth` só cai no padrão quando o erro NÃO TEM mensagem;
  // tendo, ele repassa a dela. O teste estava errado, não o código.
  //
  // A propriedade que interessa é outra, e é esta: a tela não reescreve
  // erro de servidor por conta própria. O que ela mostra é exatamente o
  // que a porta única devolve, seja a tradução, o repasse ou o padrão.
  it("e o erro do servidor sai exatamente como a porta única o traduz", async () => {
    const erro = new Error("Unable to validate email address: invalid format");
    recuperarSenha.mockRejectedValue(erro);
    render(<AuthScreen />);
    preencherEmail("p@x.com");
    await act(async () => {
      fireEvent.click(botao());
    });
    await waitFor(() =>
      expect(document.querySelector('.auth-msg-slot [role="alert"]').textContent).toBe(
        mensagemDeAuth(erro, "Não foi possível enviar o link.")
      )
    );
  });

  it("e sem mensagem nenhuma, cai no texto padrão desta ação", async () => {
    recuperarSenha.mockRejectedValue(new Error(""));
    render(<AuthScreen />);
    preencherEmail("p@x.com");
    await act(async () => {
      fireEvent.click(botao());
    });
    await waitFor(() =>
      expect(document.querySelector('.auth-msg-slot [role="alert"]').textContent).toMatch(
        /não foi possível enviar o link/i
      )
    );
  });
});
