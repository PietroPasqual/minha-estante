import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

const salvarAparencia = vi.hoisted(() => vi.fn());
const listarColecoes = vi.hoisted(() => vi.fn(async () => []));
vi.mock("../../../services/perfilService", () => ({
  salvarAparencia: (...a) => salvarAparencia(...a),
}));
vi.mock("../../../services/colecaoService", () => ({
  listarColecoes: (...a) => listarColecoes(...a),
}));

import { useStore } from "../../../store/useStore";
import VitrinesCard from "../config/VitrinesCard";
import { OCULTOS } from "../modulos";

// ---------- As três vitrines, em Configurações ----------
// O que se prova aqui é a costura: três grupos, três colunas do banco, e
// o "Não mostrar" de todos gravando na MESMA (`ordem_modulos`). Escolher
// alguma coisa estando escondido liga o bloco de volta, numa gravação
// só.

const obra = (id, name, extra = {}) => ({
  id,
  name,
  tags: [],
  favorite: true,
  status: "lendo",
  ...extra,
});

const montar = ({ perfil = {}, obras = [] } = {}) => {
  useStore.setState({
    user: { id: "eu" },
    perfil: {
      user_id: "eu",
      obra_da_vez: null,
      lista_destaque: null,
      ordem_modulos: null,
      ...perfil,
    },
    obras,
    toast: null,
  });
  return render(<VitrinesCard />);
};

const botao = (nome) => screen.getByRole("button", { name: nome });
const marcado = (nome) => botao(nome).getAttribute("aria-pressed") === "true";
const campos = () => salvarAparencia.mock.calls[0][1];
const toast = () => String(useStore.getState().toast?.msg || "");

beforeEach(() => {
  vi.clearAllMocks();
  listarColecoes.mockResolvedValue([]);
  salvarAparencia.mockImplementation(async (id, c) => ({ ...useStore.getState().perfil, ...c }));
});
afterEach(cleanup);

describe("obra da vez", () => {
  // A MESMA regra da vitrine de destaques: a estante inteira viraria uma
  // parede de botões, e a ★ é o filtro que o app já ensina.
  it("oferece as favoritas", () => {
    montar({ obras: [obra("1", "Berserk"), obra("2", "Duna", { favorite: false })] });
    expect(botao("Berserk")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Duna" })).toBe(null);
  });

  it("sem favorita nenhuma, ensina a ★", () => {
    montar({ obras: [obra("2", "Duna", { favorite: false })] });
    expect(screen.getByText(/Toque na ★/)).toBeTruthy();
  });

  // Sem isso a tela mostraria nada marcado enquanto o banco guarda uma
  // obra que saiu das favoritas.
  it("a escolhida aparece mesmo fora das favoritas", () => {
    montar({
      obras: [obra("1", "Berserk"), obra("2", "Duna", { favorite: false })],
      perfil: { obra_da_vez: "2" },
    });
    expect(marcado("Duna")).toBe(true);
  });

  it("escolher grava o id", async () => {
    montar({ obras: [obra("1", "Berserk")] });
    fireEvent.click(botao("Berserk"));
    await waitFor(() => expect(salvarAparencia).toHaveBeenCalled());
    expect(campos()).toEqual({ obra_da_vez: "1" });
  });

  // Sem isto não haveria como voltar a não ter obra da vez sem esconder
  // o bloco inteiro, que é outra coisa.
  it("tocar na escolhida desescolhe", async () => {
    montar({ obras: [obra("1", "Berserk")], perfil: { obra_da_vez: "1" } });
    fireEvent.click(botao("Berserk"));
    await waitFor(() => expect(salvarAparencia).toHaveBeenCalled());
    expect(campos()).toEqual({ obra_da_vez: null });
  });

  it("'Não mostrar' grava a divisa", async () => {
    montar({ obras: [obra("1", "Berserk")] });
    fireEvent.click(screen.getAllByRole("button", { name: "Não mostrar" })[0]);
    await waitFor(() => expect(salvarAparencia).toHaveBeenCalled());
    expect(campos()).toEqual({ ordem_modulos: [OCULTOS, "obra-da-vez"] });
  });

  it("escolher estando escondido liga o bloco de volta, numa gravação só", async () => {
    montar({
      obras: [obra("1", "Berserk")],
      perfil: { ordem_modulos: [OCULTOS, "obra-da-vez"] },
    });
    fireEvent.click(botao("Berserk"));
    await waitFor(() => expect(salvarAparencia).toHaveBeenCalled());
    expect(salvarAparencia).toHaveBeenCalledTimes(1);
    expect(campos()).toEqual({ obra_da_vez: "1", ordem_modulos: null });
  });
});

describe("maior maratona", () => {
  // Ela não tem o que escolher: só liga e desliga. O interruptor é
  // positivo ("Mostrar") porque o estado padrão é aparecer.
  it("nasce ligada", () => {
    montar();
    expect(marcado("Mostrar no perfil")).toBe(true);
  });

  it("desligar grava a divisa", async () => {
    montar();
    fireEvent.click(botao("Mostrar no perfil"));
    await waitFor(() => expect(salvarAparencia).toHaveBeenCalled());
    expect(campos()).toEqual({ ordem_modulos: [OCULTOS, "maratona"] });
  });

  it("religar limpa a coluna", async () => {
    montar({ perfil: { ordem_modulos: [OCULTOS, "maratona"] } });
    expect(marcado("Mostrar no perfil")).toBe(false);
    fireEvent.click(botao("Mostrar no perfil"));
    await waitFor(() => expect(salvarAparencia).toHaveBeenCalled());
    expect(campos()).toEqual({ ordem_modulos: null });
  });
});

describe("lista em destaque", () => {
  // Oferecer uma pasta "só no perfil" seria oferecer uma escolha que o
  // gatilho do banco recusa: quem lê a vitrine é a `colecao_publica`.
  it("oferece só as publicadas por link", async () => {
    listarColecoes.mockResolvedValue([
      { nome: "Clássicos", visibilidade: "link", share_id: "s1" },
      { nome: "Fechada", visibilidade: "privada", share_id: "s2" },
    ]);
    montar();
    await waitFor(() => expect(botao("Clássicos")).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Fechada" })).toBe(null);
  });

  it("sem pasta publicada, diz onde se publica", async () => {
    montar();
    await waitFor(() => expect(screen.getByText(/ainda não publicou nenhuma pasta/)).toBeTruthy());
  });

  it("escolher grava o share_id", async () => {
    listarColecoes.mockResolvedValue([{ nome: "Clássicos", visibilidade: "link", share_id: "s1" }]);
    montar();
    await waitFor(() => expect(botao("Clássicos")).toBeTruthy());
    fireEvent.click(botao("Clássicos"));
    await waitFor(() => expect(salvarAparencia).toHaveBeenCalled());
    expect(campos()).toEqual({ lista_destaque: "s1" });
  });
});

describe("banco sem a migração", () => {
  it("o gatilho de posse recusando manda rodar o SQL", async () => {
    salvarAparencia.mockRejectedValue({ code: "23514", message: "obra_da_vez precisa ser sua" });
    montar({ obras: [obra("1", "Berserk")] });
    fireEvent.click(botao("Berserk"));
    await waitFor(() => expect(toast()).toMatch(/perfil-fase-2\.sql/));
  });

  it("a escolha volta atrás quando a gravação falha", async () => {
    salvarAparencia.mockRejectedValue({ code: "500", message: "boom" });
    montar({ obras: [obra("1", "Berserk")] });
    fireEvent.click(botao("Berserk"));
    await waitFor(() => expect(toast()).toBe("Não foi possível salvar."));
    expect(useStore.getState().perfil.obra_da_vez).toBe(null);
  });
});
