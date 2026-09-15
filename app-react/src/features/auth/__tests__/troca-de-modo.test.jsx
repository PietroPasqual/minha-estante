import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";

vi.mock("../../../services/authService", () => ({
  login: vi.fn(async () => ({})),
  cadastrar: vi.fn(async () => ({})),
  logout: vi.fn(async () => {}),
  recuperarSenha: vi.fn(async () => {}),
  pegarSessao: vi.fn(async () => null),
}));
vi.mock("../../../lib/supabase", () => ({ sb: { auth: {} } }));

import AuthScreen from "../AuthScreen";

afterEach(cleanup);

// As abas do topo do cartão: `role="tab"`, e não mais o "Não tem
// conta? Criar conta" do rodapé. O que a troca faz não mudou.
const trocar = (nome) => fireEvent.click(screen.getByRole("tab", { name: nome }));

// ---------- trocar de modo virava a tela e não avisava ninguém ----------
// Dois campos aparecem ou somem, o título muda, o botão muda de texto — e
// o foco ficava parado no botão de troca, que agora diz outra coisa. Para
// quem navega por teclado a tela inteira mudou embaixo do cursor.
describe("a troca entre entrar e criar conta", () => {
  it("leva o foco para o primeiro campo que apareceu", () => {
    render(<AuthScreen />);
    trocar(/^Criar conta$/);
    // O primeiro do CADASTRO é o "Nome de usuário": mandar o foco para o
    // email pularia os dois campos que acabaram de nascer.
    expect(document.activeElement.id).toBe("auth-name");
  });

  it("e de volta ao login vai para o email, que ali é o primeiro", () => {
    render(<AuthScreen modoInicial="cadastro" />);
    trocar(/^Entrar$/);
    expect(document.activeElement.id).toBe("auth-email");
  });

  // O defeito oposto, e pior: roubar o foco de quem acabou de abrir a
  // página. Ela pode estar lendo o título, ou vindo de um gerenciador de
  // senhas.
  it("mas NÃO rouba o foco na primeira montagem", () => {
    render(<AuthScreen modoInicial="cadastro" />);
    expect(document.activeElement.id).not.toBe("auth-name");
    expect(document.activeElement).toBe(document.body);
  });

  it("anuncia qual formulário passou a estar na tela", () => {
    render(<AuthScreen />);
    const regiao = document.querySelector('.sr-only[role="status"]');
    // Existe desde a montagem e nasce muda: `aria-live` só anuncia se o
    // elemento já estava lá quando o texto mudou.
    expect(regiao, "a região do anúncio sumiu").toBeTruthy();
    expect(regiao.textContent).toBe("");

    trocar(/^Criar conta$/);
    expect(document.querySelector('.sr-only[role="status"]').textContent).toMatch(/criar conta/i);
    trocar(/^Entrar$/);
    expect(document.querySelector('.sr-only[role="status"]').textContent).toMatch(/entrar/i);
  });

  // ---------- as abas dizem qual está escolhida ----------
  // E tocar na que já está escolhida não é troca: nem anuncia, nem apaga
  // mensagem, nem mexe no foco.
  it("a aba escolhida é a do modo, e tocar nela de novo não faz nada", () => {
    render(<AuthScreen />);
    const entrar = screen.getByRole("tab", { name: /^Entrar$/ });
    const criar = screen.getByRole("tab", { name: /^Criar conta$/ });
    expect(entrar.getAttribute("aria-selected")).toBe("true");
    expect(criar.getAttribute("aria-selected")).toBe("false");
    fireEvent.click(entrar);
    expect(document.activeElement).toBe(document.body);
    expect(document.querySelector('.sr-only[role="status"]').textContent).toBe("");
  });

  // O que não pode: o clique esperar a animação. `setModo` é síncrono, e
  // a animação corre por cima — os campos novos já estão no DOM no mesmo
  // instante do clique.
  it("os campos novos existem no mesmo instante do clique, sem esperar animação", () => {
    render(<AuthScreen />);
    expect(document.getElementById("auth-name")).toBeNull();
    trocar(/^Criar conta$/);
    expect(document.getElementById("auth-name")).toBeTruthy();
    expect(document.getElementById("auth-nick")).toBeTruthy();
    // E são eles que carregam a animação de entrada, não o cartão: altura
    // não é uma das duas propriedades baratas que o D12 fixou.
    expect(document.getElementById("auth-name").closest(".field").className).toContain(
      "campo-novo"
    );
  });
});
