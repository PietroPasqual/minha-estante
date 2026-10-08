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

// ---------- "não tem como dar favorito nesse que fica menor" ----------
// Pedido do dono, com foto do compacto no celular. A ★ existia ali,
// mas era um SELO: só aparecia quando a obra já era favorita, e o único
// jeito de acender ou apagar era trocar de visualização.
//
// Agora é botão nas três — card, tile e linha compacta.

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

describe("favoritar direto da linha compacta", () => {
  // O selo antigo não existia na obra comum: quem não era favorita não
  // tinha ★ nenhuma, e por isso não tinha onde tocar.
  it("toda linha tem a estrela, favorita ou não", async () => {
    await montar();
    expect(document.querySelectorAll(".lc-fav")).toHaveLength(2);
  });

  it("apagada, ela convida a favoritar", async () => {
    await montar();
    expect(screen.getAllByRole("button", { name: "Favoritar" })).toHaveLength(1);
  });

  it("tocar nela acende o favorito da obra certa", async () => {
    await montar();
    fireEvent.click(screen.getByRole("button", { name: "Favoritar" }));
    const obras = useStore.getState().obras;
    expect(obras.find((o) => o.id === "1").favorite).toBe(true);
    expect(obras.find((o) => o.id === "2").favorite, "a vizinha não foi junto").toBe(true);
  });

  it("e tocar na acesa apaga", async () => {
    await montar();
    fireEvent.click(screen.getByRole("button", { name: "Remover dos favoritos" }));
    expect(useStore.getState().obras.find((o) => o.id === "2").favorite).toBe(false);
  });

  // ---------- e a tabela do PC continua alinhada ----------
  // No PC a linha é uma grade de seis colunas casadas com o cabeçalho.
  // O botão entrou DENTRO do nome justamente por isso: um sétimo filho
  // desalinharia a tabela inteira sem que nada mais acusasse.
  it("a linha continua com seis colunas, e a ★ mora dentro do nome", async () => {
    await montar();
    const linha = document.querySelector(".lc-row");
    const classes = [...linha.children].map((e) => e.className.split(" ")[0]);
    expect(classes).toEqual(["lc-status", "lc-nome", "lc-tipo", "lc-cap", "lc-nota", "lc-quando"]);
    expect(linha.querySelector(".lc-nome > .lc-fav"), "a ★ saiu de dentro do nome").toBeTruthy();
  });

  // O nome precisa continuar sendo cortado com reticência, e quem corta
  // passou a ser o texto — o `overflow: hidden` saiu do `.lc-nome`
  // porque ali ele recortava o expansor do alvo de toque do botão.
  it("o nome tem um envelope só dele para ser cortado", async () => {
    await montar();
    // A favorita vem primeiro na ordem padrão da estante, então a lista
    // é conferida inteira em vez de pela primeira linha.
    const nomes = [...document.querySelectorAll(".lc-nome-txt")].map((e) => e.textContent);
    expect(nomes.sort()).toEqual(["Berserk", "Vinland"]);
  });
});
