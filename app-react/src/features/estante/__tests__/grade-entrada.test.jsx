import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, waitFor } from "@testing-library/react";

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

// ---------- a entrada das capas acontece UMA vez por sessão ----------
// As capas deslizam para a tábua ao abrir a estante. Filtrar, trocar de
// aba ou voltar do formulário remonta a grade, e aí a animação NÃO se
// repete: ela é da abertura, não de cada mudança de tela.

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

describe("a entrada das capas na grade", () => {
  it("só a primeira montagem da grade leva a classe `entrando`", async () => {
    const primeira = await montar();
    expect(primeira.container.querySelector(".grade").classList.contains("entrando")).toBe(true);
    cleanup();
    const segunda = await montar();
    expect(segunda.container.querySelector(".grade").classList.contains("entrando")).toBe(false);
  });

  it("cada capa carrega o índice do atraso, limitado a doze", async () => {
    const obras = Array.from({ length: 15 }, (_, i) => obra(String(i + 1)));
    const { container } = await montar({ obras });
    const tiles = [...container.querySelectorAll(".tile")];
    expect(tiles[0].style.getPropertyValue("--i")).toBe("0");
    expect(tiles[14].style.getPropertyValue("--i")).toBe("12");
  });
});
