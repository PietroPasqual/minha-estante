import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, act } from "@testing-library/react";

const nickDisponivel = vi.fn(async () => true);
vi.mock("../../../services/perfilService", () => ({
  nickDisponivel: (...a) => nickDisponivel(...a),
}));
vi.mock("../../../services/authService", () => ({
  login: vi.fn(async () => ({})),
  cadastrar: vi.fn(async () => ({})),
  logout: vi.fn(async () => {}),
  recuperarSenha: vi.fn(async () => {}),
  pegarSessao: vi.fn(async () => null),
}));
vi.mock("../../../lib/supabase", () => ({ sb: { auth: {} } }));

import AuthScreen from "../AuthScreen";

beforeEach(() => nickDisponivel.mockReset());
afterEach(cleanup);

const aviso = () => document.getElementById("auth-nick-aviso");
const digitarNick = (v) =>
  fireEvent.change(screen.getByLabelText(/@nick/i), { target: { value: v } });

// ---------- cinco estados, um só tratamento ----------
// "curto", "olhando", "livre", "ocupado" e nenhum saíam todos como texto
// cinza de 12px. "@pietro está livre" é boa notícia e "já está em uso" é
// impedimento, e os dois tinham a mesma cara.
//
// Pior: o comentário do CSS AFIRMAVA que a cor saía do estado ("'livre' é
// uma boa notícia, e pintá-la de erro seria mentir"). A intenção estava
// escrita e nunca implementada — havia `color: var(--muted)` e mais nada.
//
// O teste cobra a distinção pela CLASSE, e não pela cor: é a classe que
// liga o marcador (`!`, `✓`, `···`), e é o marcador que sobrevive ao
// daltonismo. O `css-da-entrada.test.js` guarda o outro lado, que os três
// marcadores existem e são diferentes entre si.
describe("os cinco estados do @nick se distinguem", () => {
  it("sem nada digitado, o aviso existe e está mudo", () => {
    render(<AuthScreen modoInicial="cadastro" />);
    // Sempre no DOM: é a condição do `aria-live` e o que impede o
    // formulário de pular a cada tecla.
    expect(aviso()).toBeTruthy();
    expect(aviso().textContent).toBe("");
    expect(aviso().className).not.toMatch(/err|ok|trabalhando/);
  });

  it("curto demais não é erro nem sucesso: fica neutro", async () => {
    render(<AuthScreen modoInicial="cadastro" />);
    digitarNick("pi");
    await waitFor(() => expect(aviso().textContent).toMatch(/3 caracteres/i));
    // Dois caracteres não são um impedimento — são um caminho ainda não
    // terminado. Pintar de vermelho seria acusar quem está digitando.
    expect(aviso().className).not.toMatch(/err|ok/);
  });

  it("conferindo é `trabalhando`, e vira `ok` quando o @nick está livre", async () => {
    let responder;
    nickDisponivel.mockReturnValue(new Promise((r) => (responder = r)));
    render(<AuthScreen modoInicial="cadastro" />);
    digitarNick("pietro");

    await waitFor(() => expect(aviso().textContent).toMatch(/conferindo/i));
    expect(aviso().className).toMatch(/trabalhando/);

    await act(async () => {
      responder(true);
    });
    await waitFor(() => expect(aviso().textContent).toMatch(/está livre/i));
    expect(aviso().className).toMatch(/\bok\b/);
    expect(aviso().className).not.toMatch(/err/);
  });

  it("ocupado é o único que sai como erro", async () => {
    nickDisponivel.mockResolvedValue(false);
    render(<AuthScreen modoInicial="cadastro" />);
    digitarNick("pietro");
    await waitFor(() => expect(aviso().textContent).toMatch(/já está em uso/i));
    expect(aviso().className).toMatch(/err/);
  });

  it("e os quatro estados não usam o mesmo tratamento", async () => {
    // A pergunta que o defeito original responderia com "sim".
    nickDisponivel.mockResolvedValue(false);
    render(<AuthScreen modoInicial="cadastro" />);
    const vistos = new Set();
    digitarNick("pi");
    await waitFor(() => expect(aviso().textContent).not.toBe(""));
    vistos.add(aviso().className);
    digitarNick("pietro");
    await waitFor(() => expect(aviso().textContent).toMatch(/já está em uso/i));
    vistos.add(aviso().className);
    expect(vistos.size, "curto e ocupado saem iguais na tela").toBe(2);
  });
});
