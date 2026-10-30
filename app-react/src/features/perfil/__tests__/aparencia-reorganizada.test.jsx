import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, act } from "@testing-library/react";

vi.mock("../../../services/socialService", () => ({
  estatisticasDe: vi.fn(async () => null),
  outroLado: (a, m) => (a.de === m ? a.para : a.de),
  listarAmizades: vi.fn(async () => []),
  listarGrupos: vi.fn(async () => ({ grupos: [], membros: {} })),
  nomesDe: vi.fn(async () => ({})),
  totalVisitas: vi.fn(async () => 0),
  registrarVisita: vi.fn(),
}));
const salvarAparencia = vi.hoisted(() => vi.fn(async (id, c) => ({ user_id: id, ...c })));
vi.mock("../../../services/perfilService", () => ({
  buscarPerfil: vi.fn(async () => null),
  salvarPerfil: vi.fn(async (id, c) => c),
  salvarAparencia: (...a) => salvarAparencia(...a),
  salvarTitulo: vi.fn(async () => ({})),
}));
const enviarBanner = vi.hoisted(() => vi.fn());
const descartarBanner = vi.hoisted(() => vi.fn(async () => {}));
const limparBannersAntigos = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../../../services/avatarService", () => ({
  enviarBanner: (...a) => enviarBanner(...a),
  descartarBanner: (...a) => descartarBanner(...a),
  limparBannersAntigos: (...a) => limparBannersAntigos(...a),
}));
vi.mock("../../../lib/reduzirImagem", () => ({ reduzirParaCorte: async (f) => f }));

import { useStore } from "../../../store/useStore";
import Perfil from "../Perfil";
import PainelAparencia from "../config/PainelAparencia";
import BannerCard from "../config/BannerCard";
import { posicaoDoModulo, OCULTOS } from "../modulos";
import { ler } from "../../../lib/armazenamento";

const obra = (p = {}) => ({
  id: "o1",
  name: "Solo Leveling",
  chapter: 12,
  status: "lendo",
  favorite: true,
  tags: [],
  cover_url: null,
  tipo: "manga",
  updated_at: "2026-01-04T12:00:00.000Z",
  created_at: "2026-01-01T12:00:00.000Z",
  ...p,
});

const base = (perfil = {}) =>
  useStore.setState({
    user: {
      id: "u1",
      created_at: "2020-01-01T00:00:00.000Z",
      user_metadata: { display_name: "Pietro" },
    },
    perfil: { user_id: "u1", username: "pietro", bio: "", destaques: ["o1"], ...perfil },
    obras: [obra()],
    leituras: [],
    amizades: [],
    grupos: [],
    nomes: {},
    abaPerfil: "perfil",
    painelConfig: null,
    campoConfig: null,
    aparencias: {},
    toast: null,
  });

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});
afterEach(cleanup);

// ---------- duas metades, e o que mudou de lugar ----------
describe("o painel Aparência reorganizado", () => {
  it("separa o que é do aparelho do que vai para o perfil", () => {
    base();
    render(<PainelAparencia />);
    const titulos = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titulos).toEqual(["Neste aparelho", "No seu perfil"]);
  });

  it("a cor de destaque vem antes da moldura, e a prévia abre a seção", () => {
    base();
    const { container } = render(<PainelAparencia />);
    const ordem = [...container.querySelectorAll(".aparencia-previa, #g-cor-destaque, #g-moldura")];
    expect(ordem.map((e) => e.id || "previa")).toEqual(["previa", "g-cor-destaque", "g-moldura"]);
    expect(container.querySelector(".aparencia-previa").classList.contains("presa")).toBe(true);
  });

  it("o título agora se escolhe aqui", () => {
    base();
    render(<PainelAparencia />);
    expect(document.getElementById("g-titulo")).toBeTruthy();
  });

  it("as dicas religam, e a aba de abertura é gravada", () => {
    localStorage.setItem("estante:dicas-off", "1");
    base();
    render(<PainelAparencia />);
    const dicas = screen.getByRole("button", { name: "Mostrar dicas no topo da estante" });
    expect(dicas.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(dicas);
    expect(ler("estante:dicas-off")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Sempre em Lendo" }));
    expect(ler("estante:aba-inicial")).toBe("lendo");
    fireEvent.click(screen.getByRole("button", { name: "Última aba usada" }));
    expect(ler("estante:aba-inicial")).toBeNull();
  });
});

// ---------- o selo de onde o bloco aparece ----------
describe("posicaoDoModulo", () => {
  it("sem ordem, a posição padrão e visível", () => {
    expect(posicaoDoModulo(null, "lendo-agora")).toEqual({
      visivel: true,
      posicao: 5,
      familia: "identidade",
    });
  });
  it("escondido diz que está escondido", () => {
    expect(posicaoDoModulo([OCULTOS, "maratona"], "maratona").visivel).toBe(false);
  });
});

// ---------- do Perfil direto ao controle ----------
describe("os atalhos ✎ do próprio perfil", () => {
  it("Trocar nos Destaques abre Aparência pousando nos destaques", async () => {
    base();
    render(<Perfil />);
    fireEvent.click(screen.getByRole("button", { name: "Trocar os destaques" }));
    const s = useStore.getState();
    expect(s.abaPerfil).toBe("config");
    expect(s.painelConfig).toBe("aparencia");
    // a ConfiguracoesTab pousa no campo e limpa o pedido
    await waitFor(() => expect(useStore.getState().campoConfig).toBeNull());
    expect(document.activeElement.closest(".field").querySelector("#g-destaques")).toBeTruthy();
  });

  it("o título no Perfil é só leitura, com o atalho", () => {
    base();
    render(<Perfil />);
    expect(screen.queryByRole("combobox", { name: "Título da conta" })).toBeNull();
    expect(screen.getByRole("button", { name: "Trocar o título" })).toBeTruthy();
  });
});

// ---------- o banner ----------
describe("o banner do perfil", () => {
  const escolher = (container) =>
    act(async () => {
      fireEvent.change(container.querySelector('input[type="file"]'), {
        target: { files: [new File(["x"], "b.png", { type: "image/png" })] },
      });
    });

  it("envia, grava no perfil e só então faxina os antigos", async () => {
    enviarBanner.mockResolvedValue({ url: "https://x.supabase.co/b.png", caminho: "u1/b.png" });
    base();
    const { container } = render(<BannerCard />);
    await escolher(container);
    await waitFor(() =>
      expect(salvarAparencia).toHaveBeenCalledWith("u1", {
        banner_url: "https://x.supabase.co/b.png",
      })
    );
    expect(limparBannersAntigos).toHaveBeenCalledWith("u1", "u1/b.png");
  });

  it("se o perfil recusar, o arquivo novo sai e o antigo fica", async () => {
    enviarBanner.mockResolvedValue({ url: "https://x.supabase.co/b.png", caminho: "u1/b.png" });
    salvarAparencia.mockRejectedValueOnce(new Error("recusado"));
    base({ banner_url: "https://x.supabase.co/velho.png" });
    const { container } = render(<BannerCard />);
    await escolher(container);
    await waitFor(() => expect(descartarBanner).toHaveBeenCalledWith("u1/b.png"));
    expect(limparBannersAntigos).not.toHaveBeenCalled();
    expect(useStore.getState().perfil.banner_url).toBe("https://x.supabase.co/velho.png");
  });

  it("remover limpa a coluna e a pasta", async () => {
    base({ banner_url: "https://x.supabase.co/velho.png" });
    render(<BannerCard />);
    fireEvent.click(screen.getByRole("button", { name: "Remover banner" }));
    await waitFor(() => expect(salvarAparencia).toHaveBeenCalledWith("u1", { banner_url: null }));
    expect(limparBannersAntigos).toHaveBeenCalledWith("u1", null);
  });
});

// ---------- o cabeçalho do próprio perfil ----------
describe("os atalhos do HeroCard", () => {
  it("'+ Status' abre a Aparência no status, e 'Editar perfil' abre Sua conta", () => {
    base();
    render(<Perfil />);
    fireEvent.click(screen.getByRole("button", { name: "+ Status" }));
    expect(useStore.getState().painelConfig).toBe("aparencia");
    expect(useStore.getState().campoConfig).toBe("g-status");
    cleanup();
    base();
    render(<Perfil />);
    fireEvent.click(screen.getByRole("button", { name: /Editar perfil/ }));
    expect(useStore.getState().painelConfig).toBe("conta");
  });
});
