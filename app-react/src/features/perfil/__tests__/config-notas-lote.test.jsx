import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("../../../services/perfilService", () => ({
  buscarPerfil: vi.fn(async () => null),
  salvarPerfil: vi.fn(async (id, c) => c),
  atualizarConta: vi.fn(async () => {}),
  nickDisponivel: vi.fn(async () => true),
  conferirSenha: vi.fn(async () => true),
  alternarEstantePublica: vi.fn(async () => ({})),
  salvarInscricaoPush: vi.fn(async () => {}),
}));

import { useStore } from "../../../store/useStore";
import { ColunaPublicaAusente } from "../../../services/estanteService";
import PainelPrivacidade from "../config/PainelPrivacidade";

const marcarTodasAsNotas = vi.fn(async () => 0);
const mostrarToast = vi.fn();

const OBRA = (p) => ({ id: p.id, name: p.id, notes: null, notes_publica: false, ...p });

const montar = (obras = []) => {
  useStore.setState({
    user: { id: "u1", email: "p@x.com" },
    perfil: { user_id: "u1", username: "pietro", visibilidade: "amigos" },
    obras,
    marcarTodasAsNotas,
    mostrarToast,
    setPerfil: vi.fn(),
    amizades: [],
    bloqueados: [],
  });
  return render(<PainelPrivacidade />);
};

const botao = (nome) => screen.getByRole("button", { name: nome });

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

// ---------- os dois lados não têm o mesmo peso ----------
// Esconder não expõe ninguém; publicar sim. É por isso que só um dos
// dois pergunta — e é a assimetria que estes testes prendem.
describe("esconder todas é a saída de emergência", () => {
  it("não pergunta nada: fecha na hora", async () => {
    montar([OBRA({ id: "o1", notes: "texto", notes_publica: true })]);
    fireEvent.click(botao("Esconder todas"));
    await waitFor(() => expect(marcarTodasAsNotas).toHaveBeenCalledWith(false));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("mostrar todas pergunta antes", () => {
  it("o clique abre a confirmação, e nada foi publicado ainda", () => {
    montar([OBRA({ id: "o1", notes: "texto" })]);
    fireEvent.click(botao("Mostrar todas no perfil"));
    expect(marcarTodasAsNotas).not.toHaveBeenCalled();
    expect(screen.getByText(/Mostrar 1 anotação no perfil\?/)).toBeTruthy();
  });

  // Um número a pessoa mede contra a própria memória; "todas" ela aceita
  // sem saber o tamanho do que aceitou.
  it("a confirmação diz o número, e conta só o que ainda não está no perfil", () => {
    montar([
      OBRA({ id: "o1", notes: "a" }),
      OBRA({ id: "o2", notes: "b" }),
      OBRA({ id: "o3", notes: "c", notes_publica: true }),
      OBRA({ id: "o4" }),
    ]);
    fireEvent.click(botao("Mostrar todas no perfil"));
    expect(screen.getByText(/Mostrar 2 anotações no perfil\?/)).toBeTruthy();
  });

  it("confirmar publica; cancelar não", async () => {
    montar([OBRA({ id: "o1", notes: "texto" })]);
    fireEvent.click(botao("Mostrar todas no perfil"));
    fireEvent.click(botao("Cancelar"));
    expect(marcarTodasAsNotas).not.toHaveBeenCalled();

    fireEvent.click(botao("Mostrar todas no perfil"));
    fireEvent.click(botao("Mostrar todas"));
    await waitFor(() => expect(marcarTodasAsNotas).toHaveBeenCalledWith(true));
  });

  // Sem nada a publicar, oferecer o botão de publicar é prometer uma
  // ação que não faz nada.
  it("sem nada a publicar, não há botão de confirmar", () => {
    montar([OBRA({ id: "o1", notes: "texto", notes_publica: true })]);
    fireEvent.click(botao("Mostrar todas no perfil"));
    expect(screen.queryByRole("button", { name: "Mostrar todas" })).toBeNull();
    expect(screen.getByText(/já aparecem no perfil/)).toBeTruthy();
  });

  it("sem anotação nenhuma, a confirmação diz isso", () => {
    montar([OBRA({ id: "o1" })]);
    fireEvent.click(botao("Mostrar todas no perfil"));
    expect(screen.getByText(/ainda não escreveu nenhuma anotação/)).toBeTruthy();
  });
});

// ---------- o banco sem o SQL rodado ----------
// A mensagem tem de apontar a saída. "Não deu" mandaria a pessoa
// procurar defeito na tela que está certa.
describe("quando o banco ainda não sabe publicar", () => {
  it("o aviso nomeia o SQL que falta", async () => {
    marcarTodasAsNotas.mockRejectedValueOnce(new ColunaPublicaAusente());
    montar([OBRA({ id: "o1", notes: "texto" })]);
    fireEvent.click(botao("Esconder todas"));
    await waitFor(() => expect(mostrarToast).toHaveBeenCalled());
    expect(mostrarToast.mock.calls[0][0]).toMatch(/notas-no-perfil\.sql/);
  });

  // Sem o `finally`, um erro deixaria os botões mortos e a pessoa sem
  // saída a não ser recarregar.
  it("depois do erro os botões voltam a funcionar", async () => {
    marcarTodasAsNotas.mockRejectedValueOnce(new Error("boom"));
    montar([OBRA({ id: "o1", notes: "texto" })]);
    fireEvent.click(botao("Esconder todas"));
    await waitFor(() => expect(mostrarToast).toHaveBeenCalled());
    expect(botao("Esconder todas").disabled).toBe(false);
  });
});
