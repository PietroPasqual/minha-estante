import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("../../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../../../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "../../../store/useStore";
import Estante from "../Estante";

// ---------- +1 na capa, sem abrir nada ----------
// Na grade, avançar um capítulo era abrir o formulário inteiro.

const obra = (id, p = {}) => ({
  id,
  name: "Obra " + id,
  chapter: 1,
  status: "lendo",
  favorite: false,
  tags: [],
  cover_url: null,
  link: "",
  rating: null,
  notes: null,
  last_chapter: null,
  pub_status: "lancamento",
  tipo: "manga",
  temporada: null,
  serie: null,
  updated_at: "2026-01-01T12:00:00.000Z",
  created_at: "2026-01-01T12:00:00.000Z",
  ...p,
});

const montar = async (p = {}) => {
  useStore.setState({
    obras: [obra("1", { name: "Berserk" }), obra("2", { name: "Vinland", favorite: true })],
    carregando: false,
    viewMode: "grade",
    aba: "todos",
    busca: "",
    filtroTipo: "",
    tagsAtivas: [],
    modoTag: "ou",
    notaMin: 0,
    ordem: "recent",
    mostrarArquivadas: false,
    pastaAberta: null,
    novidades: {},
    selecionadas: [],
    confirmarId: null,
    ...p,
  });
  const tela = render(<Estante />);
  if (useStore.getState().obras.length)
    await waitFor(() => expect(tela.container.querySelector(".tile")).not.toBeNull());
  return tela;
};

beforeEach(() => cleanup());
afterEach(cleanup);

describe("o +1 da capa na grade", () => {
  it("avança a obra certa e não abre o formulário", async () => {
    await montar({ obras: [obra("1", { name: "Berserk", chapter: 12 })] });
    fireEvent.click(screen.getByRole("button", { name: "Mais um capítulo em Berserk" }));
    await waitFor(() => expect(useStore.getState().obras[0].chapter).toBe(13));
    expect(useStore.getState().formAberto, "a capa não abriu o formulário").toBeFalsy();
  });

  it("obra finalizada não tem +1", async () => {
    await montar({
      obras: [obra("1", { name: "Berserk", status: "finalizado", chapter: 10, last_chapter: 10 })],
    });
    expect(screen.queryByRole("button", { name: /Mais um/ })).toBeNull();
  });
});

// ---------- a seleção também vale na grade ----------
describe("a seleção na grade", () => {
  it("com a seleção ativa, tocar no tile marca em vez de abrir o formulário", async () => {
    await montar({
      obras: [obra("1", { name: "Berserk" }), obra("2", { name: "Monster" })],
      selecionadas: ["1"],
      formAberto: null,
    });
    fireEvent.click(screen.getByRole("button", { name: "Editar Monster" }));
    expect(useStore.getState().selecionadas.sort()).toEqual(["1", "2"]);
    expect(useStore.getState().formAberto).toBeFalsy();
  });
});
