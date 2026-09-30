import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, act } from "@testing-library/react";

const resumoDosAmigos = vi.hoisted(() => vi.fn());
const rankingMangasDosAmigos = vi.hoisted(() => vi.fn());
const estantesDe = vi.hoisted(() => vi.fn());

vi.mock("../../../services/socialService", () => ({
  resumoDosAmigos: (...a) => resumoDosAmigos(...a),
  rankingMangasDosAmigos: (...a) => rankingMangasDosAmigos(...a),
  estantesDe: (...a) => estantesDe(...a),
  outroLado: (a, meu) => (a.de === meu ? a.para : a.de),
  COLUNAS_RANKING_MANGAS: "user_id,chapter,status,updated_at,tipo,tags,last_chapter,finalizacoes",
}));
vi.mock("../../../components/Modal", () => ({
  default: ({ children }) => <div className="modal">{children}</div>,
}));

import { useStore } from "../../../store/useStore";
const { default: RankingModal } = await import("../RankingModal");

// ---------- o recorte "Mangás/Manhwas" no modal ----------
// Geral continua sendo o que abre, intacto. O recorte só vai à rede
// quando é escolhido, pelo banco quando a função existe e pelo cálculo
// local quando não existe — e a sua linha sai da memória nos dois.

const agora = new Date().toISOString();
const m = (chapter, extra = {}) => ({
  tipo: "manga",
  status: "lendo",
  chapter,
  last_chapter: null,
  tags: [],
  finalizacoes: [],
  updated_at: agora,
  ...extra,
});

const montar = (minhas) => {
  useStore.setState({
    user: { id: "eu" },
    amizades: [
      { de: "eu", para: "ana", status: "aceita" },
      { de: "bia", para: "eu", status: "aceita" },
      // pendente não entra: os ids vêm só de amizade aceita (D9)
      { de: "eu", para: "caio", status: "pendente" },
    ],
    nomes: { ana: { nome: "Ana" }, bia: { nome: "Bia" }, caio: { nome: "Caio" } },
    obras: minhas,
    perfil: null,
    fecharRanking: () => {},
  });
  return render(<RankingModal />);
};

const linhas = () =>
  [...document.querySelectorAll(".rank-linha")].map((l) => ({
    nome: l.querySelector(".rank-nome").textContent,
    dados: l.querySelector(".rank-dados").textContent,
  }));

beforeEach(() => {
  vi.clearAllMocks();
  resumoDosAmigos.mockResolvedValue(null);
  estantesDe.mockResolvedValue({ ana: [m(10)], bia: [m(20)] });
});
afterEach(cleanup);

describe("o controle do recorte", () => {
  it("abre no Geral, com as duas opções", async () => {
    montar([m(5)]);
    const geral = screen.getByRole("radio", { name: "Geral" });
    expect(geral.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("radio", { name: "Mangás/Manhwas" })).toBeTruthy();
    await waitFor(() => expect(linhas()).toHaveLength(3));
    // o recorte de mangás não foi à rede sem ser escolhido
    expect(rankingMangasDosAmigos).not.toHaveBeenCalled();
  });
});

describe("Mangás/Manhwas, somado no banco", () => {
  it("mostra pontos e finalizados, na ordem dos pontos", async () => {
    rankingMangasDosAmigos.mockResolvedValue({
      ana: { pontos: 300, finalizadas: 2, mangas: 5 },
      bia: { pontos: 10.5, finalizadas: 0, mangas: 2 },
    });
    montar([m(50), m(40, { status: "finalizado" }), m(999, { tipo: "anime" })]);
    fireEvent.click(screen.getByRole("radio", { name: "Mangás/Manhwas" }));

    await waitFor(() => expect(linhas()[0].nome).toBe("Ana"));
    expect(rankingMangasDosAmigos).toHaveBeenCalledWith(["ana", "bia"]);
    expect(linhas()).toEqual([
      { nome: "Ana", dados: "300 cap. · 2 finalizados" },
      { nome: "Você", dados: "90 cap. · 1 finalizado" },
      { nome: "Bia", dados: "10.5 cap. · 0 finalizados" },
    ]);
    expect(screen.getByText(/Fila e Dropado não contam/)).toBeTruthy();
    // e não baixou estante de mangá nenhuma: a única chamada é a do
    // Geral, que continua no caminho de sempre (sem opções)
    for (const chamada of estantesDe.mock.calls) expect(chamada).toHaveLength(1);
  });

  it("voltar para o Geral devolve o ranking de sempre", async () => {
    rankingMangasDosAmigos.mockResolvedValue({ ana: { pontos: 1, finalizadas: 0, mangas: 2 } });
    montar([m(5), m(6)]);
    fireEvent.click(screen.getByRole("radio", { name: "Mangás/Manhwas" }));
    await waitFor(() => expect(linhas()[0].dados).toMatch(/finalizad/));
    fireEvent.click(screen.getByRole("radio", { name: "Geral" }));
    await waitFor(() => expect(linhas()[0].dados).toMatch(/\d+ obras?/));
    expect(screen.getByText("Comparação por capítulos acumulados nas estantes.")).toBeTruthy();
  });
});

describe("Mangás/Manhwas, sem a função no banco", () => {
  it("cai no cálculo local, pedindo só as colunas e o tipo da regra", async () => {
    rankingMangasDosAmigos.mockResolvedValue(null);
    estantesDe.mockImplementation(async (ids, opcoes) =>
      opcoes
        ? {
            ana: [m(10), m(99, { status: "dropado" }), m(7, { tags: ["_arquivada"] })],
            bia: [
              m(3, { last_chapter: 80, finalizacoes: ["2026-01-01"] }),
              m(0, { status: "comecar" }),
            ],
          }
        : { ana: [m(10)], bia: [m(20)] }
    );
    montar([m(50), m(0, { status: "dropado" })]);
    fireEvent.click(screen.getByRole("radio", { name: "Mangás/Manhwas" }));

    await waitFor(() => expect(linhas()[0].nome).toBe("Bia"));
    expect(estantesDe).toHaveBeenLastCalledWith(["ana", "bia"], {
      colunas: "user_id,chapter,status,updated_at,tipo,tags,last_chapter,finalizacoes",
      tipo: "manga",
    });
    expect(linhas().map((l) => `${l.nome}: ${l.dados}`)).toEqual([
      "Bia: 80 cap. · 0 finalizados",
      "Você: 50 cap. · 0 finalizados",
      "Ana: 10 cap. · 0 finalizados",
    ]);
  });

  it("empatados dividem a medalha", async () => {
    rankingMangasDosAmigos.mockResolvedValue({
      ana: { pontos: 50, finalizadas: 0, mangas: 2 },
      bia: { pontos: 50, finalizadas: 0, mangas: 3 },
    });
    const { container } = montar([m(10), m(0, { status: "comecar" })]);
    fireEvent.click(screen.getByRole("radio", { name: "Mangás/Manhwas" }));
    await waitFor(() => expect(container.querySelectorAll(".rank-medalha")).toHaveLength(3));
    const classes = [...container.querySelectorAll(".rank-medalha")].map((e) =>
      e.getAttribute("class")
    );
    expect(classes).toEqual(["rank-medalha pos-1", "rank-medalha pos-1", "rank-medalha pos-3"]);
  });

  it("erro na rede vira lista vazia, e não carregando para sempre", async () => {
    rankingMangasDosAmigos.mockRejectedValue(new Error("rede"));
    montar([m(10)]);
    fireEvent.click(screen.getByRole("radio", { name: "Mangás/Manhwas" }));
    await waitFor(() => expect(screen.getByText(/Nenhum amigo entra neste recorte/)).toBeTruthy());
  });
});

// ---------- o mínimo de 2 mangás na estante ----------
describe("quem entra no recorte", () => {
  it("amigo com um mangá só fica de fora do cálculo local", async () => {
    rankingMangasDosAmigos.mockResolvedValue(null);
    estantesDe.mockImplementation(async (ids, opcoes) =>
      opcoes ? { ana: [m(900)], bia: [m(1), m(2)] } : { ana: [m(10)], bia: [m(20)] }
    );
    montar([m(50), m(5)]);
    fireEvent.click(screen.getByRole("radio", { name: "Mangás/Manhwas" }));
    await waitFor(() => expect(linhas()[0].dados).toMatch(/finalizad/));
    expect(linhas().map((l) => l.nome)).toEqual(["Você", "Bia"]);
  });

  it("com menos de 2 mangás, a sua linha sai e a tela diz quanto falta", async () => {
    rankingMangasDosAmigos.mockResolvedValue({
      ana: { pontos: 10, finalizadas: 0, mangas: 2 },
      bia: { pontos: 5, finalizadas: 0, mangas: 2 },
    });
    montar([m(300), m(999, { tipo: "anime" })]);
    fireEvent.click(screen.getByRole("radio", { name: "Mangás/Manhwas" }));
    await waitFor(() => expect(linhas()[0].nome).toBe("Ana"));
    expect(linhas().map((l) => l.nome)).toEqual(["Ana", "Bia"]);
    expect(
      screen.getByText("Você ainda não entra neste recorte: falta 1 mangá na sua estante.")
    ).toBeTruthy();
  });

  it("com o mínimo, nenhum aviso", async () => {
    rankingMangasDosAmigos.mockResolvedValue({ ana: { pontos: 10, finalizadas: 0, mangas: 2 } });
    montar([m(3), m(0, { status: "comecar" })]);
    fireEvent.click(screen.getByRole("radio", { name: "Mangás/Manhwas" }));
    await waitFor(() => expect(linhas()).toHaveLength(2));
    expect(screen.queryByText(/ainda não entra/)).toBeNull();
    expect(screen.getByText(/pelo menos 2 mangás na estante/)).toBeTruthy();
  });
});

// ---------- os dois achados da revisão do PR #326 ----------
describe("o vazio e a lista de amigos que muda", () => {
  // Você fora (um mangá só) e um único amigo dentro: a lista tem UMA
  // linha, e ela é o amigo. Com `linhas.length <= 1` a tela o escondia.
  it("um único amigo que entra aparece, mesmo sem a sua linha", async () => {
    rankingMangasDosAmigos.mockResolvedValue({ ana: { pontos: 42, finalizadas: 0, mangas: 2 } });
    montar([m(300)]);
    fireEvent.click(screen.getByRole("radio", { name: "Mangás/Manhwas" }));
    await waitFor(() => expect(linhas()).toHaveLength(1));
    expect(linhas()[0].nome).toBe("Ana");
    expect(screen.queryByText(/Adicione amigos/)).toBeNull();
  });

  it("amigos que não entram: a tela diz por quê, e não manda adicionar amigos", async () => {
    rankingMangasDosAmigos.mockResolvedValue({});
    montar([m(3), m(4)]);
    fireEvent.click(screen.getByRole("radio", { name: "Mangás/Manhwas" }));
    await waitFor(() =>
      expect(screen.getByText(/Nenhum amigo entra neste recorte ainda/)).toBeTruthy()
    );
  });

  it("sem amigo nenhum, continua 'Adicione amigos'", async () => {
    rankingMangasDosAmigos.mockResolvedValue({});
    useStore.setState({
      user: { id: "eu" },
      amizades: [],
      nomes: {},
      obras: [m(3), m(4)],
      perfil: null,
      fecharRanking: () => {},
    });
    render(<RankingModal />);
    fireEvent.click(screen.getByRole("radio", { name: "Mangás/Manhwas" }));
    await waitFor(() => expect(screen.getByText(/Adicione amigos/)).toBeTruthy());
  });

  // O resultado é da lista de amigos que o produziu. Amizade nova com o
  // modal aberto (ou amizades que terminam de carregar depois dele)
  // tem de buscar de novo, e não ficar no resultado antigo.
  it("amizade nova com o modal aberto busca de novo", async () => {
    rankingMangasDosAmigos.mockImplementation(async (ids) =>
      Object.fromEntries(ids.map((id) => [id, { pontos: 10, finalizadas: 0, mangas: 2 }]))
    );
    montar([m(3), m(4)]);
    fireEvent.click(screen.getByRole("radio", { name: "Mangás/Manhwas" }));
    await waitFor(() => expect(linhas()).toHaveLength(3));

    act(() =>
      useStore.setState({
        amizades: [
          { de: "eu", para: "ana", status: "aceita" },
          { de: "bia", para: "eu", status: "aceita" },
          { de: "eu", para: "caio", status: "aceita" },
        ],
      })
    );
    await waitFor(() => expect(linhas()).toHaveLength(4));
    expect(rankingMangasDosAmigos).toHaveBeenLastCalledWith(["ana", "bia", "caio"]);
    expect(linhas().map((l) => l.nome)).toContain("Caio");
  });
});
