import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, waitFor } from "@testing-library/react";

const estantePublica = vi.hoisted(() => vi.fn());
const aparenciaPublica = vi.hoisted(() => vi.fn());
vi.mock("../../../services/publicaService", () => ({
  estantePublica: (...a) => estantePublica(...a),
  aparenciaPublica: (...a) => aparenciaPublica(...a),
}));
vi.mock("../../../services/socialService", () => ({
  registrarVisitaShare: vi.fn(async () => {}),
}));

import EstantePublica from "../EstantePublica";
import { PALETA_PERFIL } from "../../../lib/paletaPerfil";

// ---------- a porta sem conta ----------
// O link `?share=` é a única tela que abre sem sessão, e por isso é a que
// mais tem de ser avarenta: tudo que desce aqui desce para a internet.
// A aparência vem de uma função própria que devolve UMA linha com três
// campos — e as capas da vitrine saem dos uuid resolvidos contra a lista
// que já tinha descido, sem pedir nada a mais.

const AMEIXA = PALETA_PERFIL.find((c) => c.id === "ameixa");

const obra = (id, name, extra = {}) => ({
  id,
  name,
  status: "lendo",
  chapter: 1,
  tipo: "manga",
  tags: [],
  favorite: true,
  dono: "Ana",
  cover_url: null,
  updated_at: "2026-01-01T00:00:00Z",
  ...extra,
});

const ACERVO = [obra("o1", "Berserk"), obra("o2", "Vagabond"), obra("o3", "Monster")];

const vitrine = () =>
  [...document.querySelectorAll(".perfil-destaque-nome")].map((n) => n.textContent);
const pagina = () => document.querySelector("#app-view");

beforeEach(() => {
  vi.clearAllMocks();
  estantePublica.mockResolvedValue(ACERVO);
  aparenciaPublica.mockResolvedValue(null);
});
afterEach(cleanup);

describe("quem abre o link vê a aparência de quem é dono dele", () => {
  it("a cor, o selo do título e a vitrine na ordem escolhida", async () => {
    aparenciaPublica.mockResolvedValue({
      titulo: "Maratonista",
      cor: "ameixa",
      destaques: ["o3", "o1"],
    });

    render(<EstantePublica shareId="s1" />);

    await waitFor(() => expect(vitrine()).toEqual(["Monster", "Berserk"]));
    expect(pagina().style.getPropertyValue("--destaque-claro")).toBe(AMEIXA.claro);
    expect(pagina().style.getPropertyValue("--destaque-escuro")).toBe(AMEIXA.escuro);
    expect(document.querySelector(".selo-titulo").textContent).toBe("Maratonista");
  });

  // O nome continua sendo alvo de CSS e de teste por este id — o selo
  // ficou ao lado dele, não no lugar dele.
  it("o nome de quem é dono continua identificável", async () => {
    aparenciaPublica.mockResolvedValue({ titulo: "Maratonista", cor: null, destaques: [] });
    render(<EstantePublica shareId="s1" />);
    await waitFor(() => expect(document.querySelector("#user-name").textContent).toBe("Ana"));
  });
});

describe("a vitrine não é uma porta lateral", () => {
  it("obra que não veio na estante não vira capa", async () => {
    // "o9" não está no acervo: pode ter sido apagada, ou o link pode
    // estar desligado para ela. Some, e as outras mantêm a ordem.
    aparenciaPublica.mockResolvedValue({ titulo: null, cor: null, destaques: ["o9", "o2"] });
    render(<EstantePublica shareId="s1" />);
    await waitFor(() => expect(vitrine()).toEqual(["Vagabond"]));
  });

  it("obra desfavoritada ou arquivada some da vitrine", async () => {
    estantePublica.mockResolvedValue([
      obra("o1", "Berserk", { favorite: false }),
      obra("o2", "Vagabond", { tags: ["_arquivada"] }),
      obra("o3", "Monster"),
    ]);
    aparenciaPublica.mockResolvedValue({ titulo: null, cor: null, destaques: ["o1", "o2", "o3"] });
    render(<EstantePublica shareId="s1" />);
    await waitFor(() => expect(vitrine()).toEqual(["Monster"]));
  });

  it("nenhuma consulta a mais é feita por causa da vitrine", async () => {
    aparenciaPublica.mockResolvedValue({ titulo: null, cor: null, destaques: ["o1", "o2"] });
    render(<EstantePublica shareId="s1" />);
    await waitFor(() => expect(vitrine()).toEqual(["Berserk", "Vagabond"]));
    expect(estantePublica).toHaveBeenCalledTimes(1);
    expect(aparenciaPublica).toHaveBeenCalledTimes(1);
  });
});

// ---------- antes do SQL, e com o link desligado ----------
// Nos dois casos o serviço devolve `null`. A estante é o que a pessoa
// veio ver: não conseguir a cor não pode derrubá-la.
describe("sem a migração, ou sem aparência escolhida", () => {
  it("a estante abre igual à de sempre", async () => {
    aparenciaPublica.mockResolvedValue(null);
    const { container } = render(<EstantePublica shareId="s1" />);
    await waitFor(() => expect(container.textContent).toContain("Berserk"));
    expect(vitrine()).toEqual([]);
    expect(document.querySelector(".selo-titulo")).toBeNull();
    expect(pagina().classList.contains("tem-destaque")).toBe(false);
    expect(pagina().getAttribute("style")).toBeFalsy();
  });
});

// ---------- dois links em sequência ----------
// A mesma armadilha do perfil de amigo: a resposta do primeiro chegando
// depois de a tela já estar no segundo. Aqui a defesa é o carimbo do
// `shareId` — a aparência sabe de qual link ela é.
describe("a aparência de um link não pinta o outro", () => {
  it("a resposta atrasada do primeiro link é ignorada", async () => {
    let responderPrimeiro;
    aparenciaPublica.mockImplementation((id) =>
      id === "s1"
        ? new Promise((r) => (responderPrimeiro = r))
        : Promise.resolve({ titulo: null, cor: null, destaques: [] })
    );

    const tela = render(<EstantePublica shareId="s1" />);
    await waitFor(() => expect(aparenciaPublica).toHaveBeenCalledWith("s1"));

    tela.rerender(<EstantePublica shareId="s2" />);
    await waitFor(() => expect(aparenciaPublica).toHaveBeenCalledWith("s2"));

    responderPrimeiro({ titulo: "Maratonista", cor: "ameixa", destaques: ["o1"] });
    await waitFor(() => expect(pagina()).toBeTruthy());

    expect(pagina().style.getPropertyValue("--destaque-claro")).toBe("");
    expect(document.querySelector(".selo-titulo")).toBeNull();
    expect(vitrine()).toEqual([]);
  });
});
