import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { render, cleanup, waitFor, fireEvent, act } from "@testing-library/react";

vi.mock("../../../services/chatService", () => ({
  listarMensagens: vi.fn(async () => []),
  listarMensagensGrupo: vi.fn(async () => []),
  enviarMensagem: vi.fn(async () => {}),
  enviarMensagemGrupo: vi.fn(async () => {}),
  assinarChat: vi.fn(() => () => {}),
  // O `abrirChat` marca a conversa como lida no servidor desde o bloco 6.
  // Sem esta linha o mock não tem o export, o vitest lança ao ACESSAR a
  // propriedade, e o resultado é uma rejeição solta — a suíte segue
  // dizendo "passou" e o processo sai com 1.
  marcarLidaNoServidor: vi.fn(async () => {}),
}));
vi.mock("../../../services/socialService", () => ({
  outroLado: (a, meu) => (a.de === meu ? a.para : a.de),
}));

import { useStore } from "../../../store/useStore";
import Conversa from "../Conversa";

const base = {
  user: { id: "u1" },
  nomes: {},
  toast: null,
  amizades: [],
  grupos: [],
  naoLidas: [],
};

const abrir = (id, nome, rascunho = "") =>
  act(() => useStore.getState().abrirChat("amigo", id, nome, rascunho));

const caixaDe = (container) => container.querySelector("textarea, input[type=text]");

beforeEach(() => useStore.setState(base));
afterEach(cleanup);

// ---------- o que está escrito pertence a UMA conversa ----------
// A coluna da direita não remonta ao trocar de pessoa: é o mesmo
// componente com outro alvo. O texto ficava na tela, então uma mensagem
// endereçada ao Duller aparecia na caixa da conversa do Zulli.
describe("a caixa de mensagem acompanha a conversa aberta", () => {
  it("trocar de conversa não leva o texto junto", async () => {
    abrir("duller", "Duller");
    const { container } = render(<Conversa />);
    await waitFor(() => expect(caixaDe(container)).toBeTruthy());

    fireEvent.change(caixaDe(container), { target: { value: "isso é pro Duller" } });
    expect(caixaDe(container).value).toBe("isso é pro Duller");

    abrir("zulli", "Zulli");
    await waitFor(() => expect(caixaDe(container).value).toBe(""));
  });

  // O botão de cutucar da Trilha manda o recado pronto: a pessoa só
  // revisa e envia.
  it("o rascunho do cutucar chega escrito na caixa", async () => {
    abrir("duller", "Duller", "Tô 3 cap. atrás de você em Berserk 👀");
    const { container } = render(<Conversa />);
    await waitFor(() => expect(caixaDe(container)).toBeTruthy());
    expect(caixaDe(container).value).toBe("Tô 3 cap. atrás de você em Berserk 👀");
  });

  it("o que a pessoa escreve por cima do rascunho fica", async () => {
    abrir("duller", "Duller", "recado pronto");
    const { container } = render(<Conversa />);
    await waitFor(() => expect(caixaDe(container)).toBeTruthy());
    fireEvent.change(caixaDe(container), { target: { value: "minha versão" } });
    expect(caixaDe(container).value).toBe("minha versão");
  });

  // ---------- cutucar duas vezes ----------
  // A comparação é por identidade do objeto `chatAberto`, e o
  // `abrirChat` monta um novo a cada chamada. Sem isso, apagar o recado e
  // cutucar de novo deixaria a caixa vazia — o botão pareceria quebrado.
  it("cutucar de novo traz o recado de volta", async () => {
    abrir("duller", "Duller", "recado pronto");
    const { container } = render(<Conversa />);
    await waitFor(() => expect(caixaDe(container)).toBeTruthy());

    fireEvent.change(caixaDe(container), { target: { value: "" } });
    expect(caixaDe(container).value).toBe("");

    abrir("duller", "Duller", "recado pronto");
    await waitFor(() => expect(caixaDe(container).value).toBe("recado pronto"));
  });
});
