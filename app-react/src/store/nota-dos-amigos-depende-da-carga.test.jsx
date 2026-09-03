import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";

const obrasDeVarios = vi.hoisted(() => vi.fn(async () => []));
vi.mock("../services/socialService", async (real) => ({
  ...(await real()),
  listarAmizades: vi.fn(async () => [{ de: "eu", para: "amigo-1", status: "aceita" }]),
  listarGrupos: vi.fn(async () => ({ grupos: [], membros: {} })),
  nomesDe: vi.fn(async () => ({ "amigo-1": { nome: "Fulano", nick: "fulano" } })),
  ultimaObraDeCada: vi.fn(async () => []),
  obrasDeVarios: (...a) => obrasDeVarios(...a),
  totalVisitas: vi.fn(async () => 0),
  quemEuSigo: vi.fn(async () => new Set()),
}));
vi.mock("../services/chatService", () => ({
  listarConversas: vi.fn(async () => []),
  naoLidasDoServidor: vi.fn(async () => []),
  marcarLidaNoServidor: vi.fn(async () => {}),
}));

import { useStore } from "./useStore";
import NotasCard from "../features/stats/NotasCard";

// ---------- a comparação de notas mora em OUTRA tela ----------
// O `nota-dos-amigos.test.jsx` guarda o `NotasCard` com `obrasAmigos`
// posto à mão, e por isso não enxerga o caminho: quem PREENCHE
// `obrasAmigos` é a carga do Social, no login.
//
// O `NotasCard` fica em Estatísticas, não na Trilha. Ninguém precisa
// abrir a Trilha para ver a própria página de notas — e, se as estantes
// dos amigos só descerem quando a Trilha for aberta, a linha "média dos
// seus amigos" some para quem nunca entra lá.
//
// É a mesma ausência silenciosa do #219, entrando por outra porta: não
// há erro, não há espaço vazio, não há nada. Por isso o teste é aqui, no
// caminho, e não na tela.
const obra = (rating) => ({
  id: String(Math.random()),
  name: "Obra",
  tipo: "manga",
  status: "finalizado",
  chapter: 10,
  tags: [],
  rating,
});

const minhas = [obra(9), obra(9), obra(10), obra(8), obra(9)];

afterEach(cleanup);
beforeEach(() => {
  localStorage.clear();
  obrasDeVarios.mockClear();
  // O mock responde ao ARGUMENTO, e não a qualquer chamada: pedir a
  // estante de ninguém devolve nada. Sem isto o teste passa mesmo se o
  // login pedir a lista errada — foi o que a mutação mostrou.
  obrasDeVarios.mockImplementation(async (ids) =>
    ids?.length ? [obra(5), obra(6), obra(5), obra(6), obra(5)] : []
  );
  useStore.setState({
    user: { id: "eu" },
    amizades: [],
    nomes: {},
    grupos: [],
    obrasAmigos: null,
    atividade: {},
  });
});

describe("entrar no app basta para a comparação de notas existir", () => {
  it("depois da carga do Social, as notas dos amigos estão no store", async () => {
    await useStore.getState().carregarSocial(true);
    // As chamadas soltas dentro do `carregarSocial` não são esperadas
    // por ele; um tique da fila de microtarefas basta para elas caírem.
    await new Promise((r) => setTimeout(r, 0));

    expect(
      Array.isArray(useStore.getState().obrasAmigos),
      "as estantes dos amigos não desceram no login: a página de notas fica sem comparação"
    ).toBe(true);
    expect(obrasDeVarios).toHaveBeenCalledWith(["amigo-1"]);
  });

  it("e a linha da média aparece em Estatísticas, sem abrir a Trilha", async () => {
    await useStore.getState().carregarSocial(true);
    await new Promise((r) => setTimeout(r, 0));

    render(<NotasCard obras={minhas} />);
    expect(screen.queryByText(/média dos seus amigos/i)).toBeTruthy();
  });
});
