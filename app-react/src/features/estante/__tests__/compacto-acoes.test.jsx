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

// ---------- a linha compacta deixou de ser cega ----------
// Quem escolhe o compacto tem dezenas ou centenas de obras e quer
// velocidade. A linha só deixava favoritar e apertar −/+: editar,
// pular para um capítulo ou abrir o link de leitura exigia voltar ao
// modo Lista.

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
    viewMode: "compacto",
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
  if (useStore.getState().viewMode === "compacto" && useStore.getState().obras.length)
    await waitFor(() => expect(tela.container.querySelector(".lc-row")).not.toBeNull());
  return tela;
};

beforeEach(() => cleanup());
afterEach(cleanup);

describe("a linha compacta abre, edita e leva ao link", () => {
  it("tocar no nome abre a obra no formulário", async () => {
    await montar();
    fireEvent.click(screen.getByRole("button", { name: "Berserk" }));
    expect(useStore.getState().formAberto?.id).toBe("1");
  });

  it("o ↗ aparece só na obra que tem link", async () => {
    await montar({
      obras: [obra("1", { name: "Berserk", link: "https://exemplo.test/berserk" }), obra("2")],
    });
    const links = document.querySelectorAll(".lc-ler");
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute("href")).toBe("https://exemplo.test/berserk");
  });

  it("o número vira campo, e Enter grava o capítulo digitado", async () => {
    await montar({ obras: [obra("1", { name: "Berserk", chapter: 12 })] });
    fireEvent.click(screen.getByTitle("Editar cap. de Berserk"));
    const campo = screen.getByLabelText("Capítulo atual de Berserk");
    fireEvent.change(campo, { target: { value: "140" } });
    fireEvent.keyDown(campo, { key: "Enter" });
    await waitFor(() => expect(useStore.getState().obras[0].chapter).toBe(140));
  });

  it("Esc desiste sem mudar o capítulo", async () => {
    await montar({ obras: [obra("1", { name: "Berserk", chapter: 12 })] });
    fireEvent.click(screen.getByTitle("Editar cap. de Berserk"));
    const campo = screen.getByLabelText("Capítulo atual de Berserk");
    fireEvent.change(campo, { target: { value: "999" } });
    fireEvent.keyDown(campo, { key: "Escape" });
    await waitFor(() => expect(screen.queryByLabelText("Capítulo atual de Berserk")).toBeNull());
    expect(Number(useStore.getState().obras[0].chapter)).toBe(12);
  });

  it("obra finalizada não oferece editar o número", async () => {
    await montar({
      obras: [obra("1", { name: "Berserk", status: "finalizado", chapter: 10, last_chapter: 10 })],
    });
    expect(screen.queryByTitle("Editar cap. de Berserk")).toBeNull();
  });

  it("a tabela do PC continua com seis colunas", async () => {
    await montar({ obras: [obra("1", { name: "Berserk", link: "https://exemplo.test" })] });
    const classes = [...document.querySelector(".lc-row").children].map(
      (e) => e.className.split(" ")[0]
    );
    expect(classes).toEqual(["lc-status", "lc-nome", "lc-tipo", "lc-cap", "lc-nota", "lc-quando"]);
  });
});

// ---------- a seleção também vale no compacto ----------
describe("a seleção no compacto", () => {
  it("com a seleção ativa, tocar na linha marca e não abre nada", async () => {
    await montar({
      obras: [obra("1", { name: "Berserk" }), obra("2", { name: "Monster" })],
      selecionadas: ["1"],
      formAberto: null,
    });
    fireEvent.click(screen.getByRole("button", { name: "Monster" }));
    expect(useStore.getState().selecionadas.sort()).toEqual(["1", "2"]);
    expect(useStore.getState().formAberto).toBeFalsy();
  });
});
