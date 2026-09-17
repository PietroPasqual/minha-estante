import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

const salvarPerfil = vi.hoisted(() => vi.fn(async (id, c) => ({ user_id: id, ...c })));
vi.mock("../../../services/perfilService", () => ({
  buscarPerfil: vi.fn(async () => null),
  salvarPerfil: (...a) => salvarPerfil(...a),
  atualizarConta: vi.fn(async () => {}),
  nickDisponivel: vi.fn(async () => true),
  conferirSenha: vi.fn(async () => true),
  alternarEstantePublica: vi.fn(async () => ({})),
  salvarInscricaoPush: vi.fn(async () => {}),
}));

import { useStore } from "../../../store/useStore";
import PainelPrivacidade from "../config/PainelPrivacidade";

// ---------- O interruptor "Mostrar nível" (Etapa 7, item 4) ----------
// Ele é um botão de liga/desliga que grava NA HORA, como os outros deste
// painel: um controle de privacidade que só vale depois de apertar
// "Salvar" é exatamente o tipo de coisa que faz alguém achar que já está
// protegido quando não está.

const setPerfil = vi.fn();
const mostrarToast = vi.fn();

const montar = (perfil = {}) => {
  useStore.setState({
    user: { id: "u1", email: "p@x.com" },
    perfil: { user_id: "u1", username: "pietro", visibilidade: "amigos", ...perfil },
    obras: [],
    marcarTodasAsNotas: vi.fn(async () => 0),
    mostrarToast,
    setPerfil,
    amizades: [],
    bloqueados: [],
  });
  return render(<PainelPrivacidade />);
};

const oBotao = () => screen.getByRole("button", { name: "Mostrar nível" });

beforeEach(() => {
  vi.clearAllMocks();
  salvarPerfil.mockImplementation(async (id, c) => ({ user_id: id, ...c }));
});
afterEach(cleanup);

describe("o estado que o botão mostra", () => {
  // Antes da migração a coluna não existe e chega `undefined`. Isso quer
  // dizer "mostra", igual ao `default true` do banco — e não "nunca
  // decidiu", que deixaria o botão apagado num perfil que está exibindo
  // o número.
  it("sem a coluna no banco, aparece ligado", () => {
    montar({});
    expect(oBotao().getAttribute("aria-pressed")).toBe("true");
  });

  it("com `true`, ligado", () => {
    montar({ mostrar_nivel: true });
    expect(oBotao().getAttribute("aria-pressed")).toBe("true");
  });

  it("só um `false` explícito o desliga", () => {
    montar({ mostrar_nivel: false });
    expect(oBotao().getAttribute("aria-pressed")).toBe("false");
  });
});

describe("gravar", () => {
  it("o clique grava na hora, sem botão de salvar", async () => {
    montar({ mostrar_nivel: true });
    fireEvent.click(oBotao());
    await waitFor(() => expect(salvarPerfil).toHaveBeenCalledWith("u1", { mostrar_nivel: false }));
  });

  // A tela vira ANTES da rede: o toque tem de responder na hora.
  it("a tela vira antes da resposta chegar", () => {
    montar({ mostrar_nivel: true });
    fireEvent.click(oBotao());
    expect(setPerfil).toHaveBeenCalledWith(expect.objectContaining({ mostrar_nivel: false }));
  });

  it("religar volta a mandar `true`", async () => {
    montar({ mostrar_nivel: false });
    fireEvent.click(oBotao());
    await waitFor(() => expect(salvarPerfil).toHaveBeenCalledWith("u1", { mostrar_nivel: true }));
  });

  // ---------- e o desfazer, que é o que falta quando falta ----------
  // Sem ele, uma falha de rede deixaria o botão dizendo "desligado" com
  // o banco ainda em "ligado" — a pessoa acharia que escondeu o número.
  it("a rede recusando, o botão volta ao que era e avisa", async () => {
    salvarPerfil.mockRejectedValueOnce(new Error("sem rede"));
    montar({ mostrar_nivel: true });
    fireEvent.click(oBotao());
    await waitFor(() => expect(mostrarToast).toHaveBeenCalled());
    expect(setPerfil).toHaveBeenLastCalledWith(expect.objectContaining({ mostrar_nivel: true }));
  });
});

describe("o texto diz o alcance real", () => {
  // Um painel de privacidade que promete segredo onde só há discrição é
  // pior que um que não oferece nada: o nível é uma soma dos mesmos
  // totais que a `estatisticas_publicas` já entrega a quem pode ver a
  // estante.
  it("avisa que esconder o número não esconde o quanto se leu", () => {
    montar({});
    expect(screen.getByText(/tira o número da tela, não do alcance/)).toBeTruthy();
  });
});
