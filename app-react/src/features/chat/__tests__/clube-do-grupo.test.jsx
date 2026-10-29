import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { render, cleanup, waitFor, screen, fireEvent } from "@testing-library/react";

const listarMensagensGrupo = vi.hoisted(() => vi.fn());
vi.mock("../../../services/chatService", () => ({
  listarMensagens: vi.fn(async () => []),
  listarMensagensGrupo: (...a) => listarMensagensGrupo(...a),
  enviarMensagem: vi.fn(async () => {}),
  enviarMensagemGrupo: vi.fn(async () => {}),
  assinarChat: vi.fn(() => () => {}),
  marcarLidaNoServidor: vi.fn(async () => {}),
}));
const obrasDoClube = vi.hoisted(() => vi.fn());
const definirObraDoClube = vi.hoisted(() => vi.fn());
vi.mock("../../../services/socialService", () => ({
  outroLado: (a, meu) => (a.de === meu ? a.para : a.de),
}));
vi.mock("../../../services/clubeService", () => ({
  obrasDoClube: (...a) => obrasDoClube(...a),
  definirObraDoClube: (...a) => definirObraDoClube(...a),
}));

import { useStore } from "../../../store/useStore";
import Conversa from "../Conversa";

// ---------- o grupo como clube de leitura ----------
const grupo = (extra = {}) => ({ id: "g1", nome: "Clube", dono: "u1", ...extra });

const montar = (g, minhas = []) => {
  useStore.setState({
    user: { id: "u1" },
    nomes: { u2: { nome: "Ana" } },
    toast: null,
    amizades: [],
    naoLidas: [],
    grupos: [g],
    membrosGrupo: { g1: ["u1", "u2"] },
    obras: minhas,
    chatAberto: { tipo: "grupo", id: "g1", nome: "Clube" },
    carregarSocial: vi.fn(async () => {}),
    mostrarToast: vi.fn(),
  });
  return render(<Conversa />);
};

beforeEach(() => {
  vi.clearAllMocks();
  listarMensagensGrupo.mockResolvedValue([]);
  obrasDoClube.mockResolvedValue({});
});
afterEach(cleanup);

describe("a obra do clube", () => {
  it("mostra onde cada membro está nela", async () => {
    obrasDoClube.mockResolvedValue({
      u1: [{ id: "a", name: "Berserk", tipo: "manga", chapter: 40, last_chapter: 300 }],
      u2: [{ id: "b", name: "Berserk", tipo: "manga", chapter: 120, last_chapter: 300 }],
    });
    montar(grupo({ obra_nome: "Berserk", obra_tipo: "manga" }));
    await waitFor(() => expect(screen.getByText("cap. 120")).toBeTruthy());
    expect(screen.getByText("Lendo junto")).toBeTruthy();
    expect(screen.getByText("cap. 40")).toBeTruthy();
  });

  it("o dono escolhe a obra entre as que está acompanhando", async () => {
    definirObraDoClube.mockResolvedValue();
    montar(grupo(), [{ id: "m1", name: "Frieren", tipo: "anime", status: "lendo" }]);
    fireEvent.change(await screen.findByLabelText("Escolher a obra que o grupo vai ler junto"), {
      target: { value: "m1" },
    });
    await waitFor(() =>
      expect(definirObraDoClube).toHaveBeenCalledWith(
        "g1",
        expect.objectContaining({ name: "Frieren", tipo: "anime" })
      )
    );
  });

  it("quem não é dono não vê nada num grupo sem obra", async () => {
    montar(grupo({ dono: "u2" }));
    await waitFor(() => expect(listarMensagensGrupo).toHaveBeenCalled());
    expect(screen.queryByLabelText("Escolher a obra que o grupo vai ler junto")).toBeNull();
  });
});

describe("a mensagem marcada como spoiler", () => {
  it("fica coberta para quem ainda não chegou ao capítulo", async () => {
    listarMensagensGrupo.mockResolvedValue([
      { id: "x1", de: "u2", texto: "[cap. 100] o eclipse!", created_at: "2026-10-01T10:00:00Z" },
      { id: "x2", de: "u2", texto: "[cap. 10] cedo", created_at: "2026-10-01T10:01:00Z" },
    ]);
    montar(grupo({ obra_nome: "Berserk", obra_tipo: "manga" }), [
      { id: "a", name: "Berserk", tipo: "manga", status: "lendo", chapter: 40 },
    ]);
    await waitFor(() => expect(screen.getByText(/cedo/)).toBeTruthy());
    const coberta = document.querySelectorAll(".spoiler-blur");
    expect(coberta).toHaveLength(1);
    expect(coberta[0].textContent).toContain("eclipse");
  });
});
