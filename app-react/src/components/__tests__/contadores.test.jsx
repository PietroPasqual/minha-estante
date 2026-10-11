import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";

vi.mock("../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

import { useStore } from "../../store/useStore";
import Tabs from "../Tabs";
import Toolbar from "../../features/estante/Toolbar";
import { TAG_ARQUIVO } from "../../lib/arquivo";

const obra = (id, p = {}) => ({
  id,
  name: "Obra " + id,
  chapter: 1,
  status: "lendo",
  favorite: false,
  tags: [],
  cover_url: null,
  updated_at: "2026-01-01T12:00:00.000Z",
  created_at: "2026-01-01T12:00:00.000Z",
  ...p,
});

const contagens = (container) =>
  Object.fromEntries(
    [...container.querySelectorAll(".tab")].map((t) => [
      t.dataset.tab,
      t.querySelector(".count").textContent,
    ])
  );

// O número da aba tem de bater com a lista que ela abre. Contando a
// lista crua, uma obra arquivada aparecia em "TODOS 7" e em "LENDO 3"
// sem nunca aparecer na tela — dava a impressão de obra sumida.
describe("contadores das abas x lista mostrada", () => {
  beforeEach(() =>
    useStore.setState({
      user: { id: "u1" },
      secao: "lib",
      aba: "todos",
      mostrarArquivadas: false,
      busca: "",
      filtroTipo: "",
      tagsAtivas: [],
      notaMin: 0,
      ordem: "recent",
      obras: [
        obra("1", { status: "lendo", favorite: true }),
        obra("2", { status: "lendo" }),
        obra("3", { status: "finalizado" }),
        obra("4", { status: "lendo", tags: [TAG_ARQUIVO], favorite: true }),
      ],
    })
  );
  afterEach(cleanup);

  it("não conta a arquivada na estante normal", () => {
    const { container } = render(<Tabs />);
    const c = contagens(container);
    expect(c.todos).toBe("3");
    expect(c.lendo).toBe("2");
    expect(c.favoritos).toBe("1");
  });

  it("vendo o arquivo, conta só as arquivadas", () => {
    useStore.setState({ mostrarArquivadas: true });
    const { container } = render(<Tabs />);
    const c = contagens(container);
    expect(c.todos).toBe("1");
    expect(c.lendo).toBe("1");
    expect(c.favoritos).toBe("1");
    expect(c.finalizado).toBe("0");
  });

  it("sem nada arquivado, conta tudo", () => {
    useStore.setState({ obras: [obra("1"), obra("2", { status: "finalizado" })] });
    const { container } = render(<Tabs />);
    expect(contagens(container).todos).toBe("2");
  });

  it("o total da barra descreve o arquivo quando ele está aberto", () => {
    useStore.setState({
      mostrarArquivadas: true,
      obras: [obra("1", { tags: [TAG_ARQUIVO] }), obra("2", { tags: [TAG_ARQUIVO] })],
    });
    render(<Toolbar />);
    expect(screen.getByText("2 obras · vendo o arquivo")).toBeTruthy();
  });

  it("filtrar o arquivo compara o resultado com o total de arquivadas", () => {
    useStore.setState({
      mostrarArquivadas: true,
      busca: "Obra 1",
      obras: [obra("1", { tags: [TAG_ARQUIVO] }), obra("2", { tags: [TAG_ARQUIVO] })],
    });
    render(<Toolbar />);
    expect(screen.getByText("1 de 2 obras · vendo o arquivo")).toBeTruthy();
  });
});
