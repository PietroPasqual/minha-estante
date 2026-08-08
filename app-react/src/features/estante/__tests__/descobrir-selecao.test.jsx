import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";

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
import Toolbar from "../Toolbar";
import { GUIA, DICAS } from "../../../lib/guia";

const obra = (id) => ({
  id,
  name: "Obra " + id,
  chapter: 1,
  status: "lendo",
  tags: [],
  updated_at: "2026-01-01T12:00:00.000Z",
});

beforeEach(() =>
  useStore.setState({
    user: { id: "u1" },
    obras: [obra("1"), obra("2")],
    selecionadas: [],
    aba: "todos",
    busca: "",
    filtroTipo: "",
    ordem: "recent",
    tagsAtivas: [],
    modoTag: "e",
    notaMin: 0,
    mostrarArquivadas: false,
    viewMode: "lista",
    pendentes: 0,
  })
);
afterEach(cleanup);

const abrirMenu = () => fireEvent.click(screen.getByTitle(/Mais opções/i));

// ---------- nada na tela dizia que a seleção existe ----------
// No celular ela nasce SEGURANDO um card, e o gesto não se anuncia. Quem
// não descobrisse por acidente nunca saberia que a função existe.
describe("como se descobre a seleção múltipla", () => {
  it("o menu diz o gesto ao lado do rótulo", () => {
    render(<Toolbar />);
    abrirMenu();
    expect(screen.getByText(/Selecionar várias/i)).toBeTruthy();
    expect(screen.getByText(/segure um card/i)).toBeTruthy();
  });

  // Já em seleção, "ou segure um card" seria instrução para algo que já
  // aconteceu — ali o botão é a saída, não a entrada.
  it("já em seleção, o menu vira a saída e some com a dica", () => {
    useStore.setState({ selecionadas: ["1"] });
    render(<Toolbar />);
    abrirMenu();
    expect(screen.getByText(/Cancelar seleção/i)).toBeTruthy();
    expect(screen.queryByText(/segure um card/i)).toBe(null);
  });

  it("o guia tem um verbete sobre selecionar várias", () => {
    const verbete = GUIA.find((g) => /selecionar/i.test(g.nome));
    expect(verbete, "o guia não menciona a seleção múltipla").toBeTruthy();
    // e o verbete precisa ensinar o GESTO, não só dizer que existe
    expect(verbete.desc).toMatch(/segure/i);
  });

  it("a dica rotativa também ensina o gesto", () => {
    expect(DICAS.some((d) => /segure um card/i.test(d))).toBe(true);
  });
});
