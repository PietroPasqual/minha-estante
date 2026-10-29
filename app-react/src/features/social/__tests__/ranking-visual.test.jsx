import { describe, it, expect, vi, afterEach } from "vitest";
import { render, waitFor, cleanup } from "@testing-library/react";

const obra = (chapter, tipo = "manga") => ({
  chapter,
  tipo,
  status: "lendo",
  updated_at: new Date().toISOString(),
});

let estantesDosAmigos = {};

vi.mock("../../../services/socialService", () => ({
  // `null` = banco sem a função: o teste continua medindo o caminho
  // antigo, que é o que ele sempre mediu.
  resumoDosAmigos: vi.fn(async () => null),
  outroLado: (a, meu) => (a.de === meu ? a.para : a.de),
  estantesDe: async () => estantesDosAmigos,
}));
import { useStore } from "../../../store/useStore";
// Era o RankingModal; virou a aba Ranking do Social (30/09). O desenho
// das linhas e das medalhas é o mesmo.
const { default: Ranking } = await import("../Ranking");

const montar = async (minhas, amigos, nomes) => {
  estantesDosAmigos = amigos;
  useStore.setState({
    user: { id: "eu" },
    amizades: Object.keys(amigos).map((p) => ({ de: "eu", para: p, status: "aceita" })),
    nomes,
    obras: minhas,
  });
  const r = render(<Ranking />);
  await waitFor(() => {
    if (!r.container.querySelector(".rank-linha")) throw new Error("ainda não");
  });
  return r;
};

afterEach(cleanup);

// ---------- o pódio ----------
// O emoji 🥇🥈🥉 muda de desenho em cada sistema e traz a cor embutida.
// Aqui é o mesmo ícone da Trilha, pintado pela posição.
describe("as medalhas do ranking", () => {
  it("as três primeiras posições ganham o ícone, com a cor da posição", async () => {
    const { container } = await montar(
      [obra(300)],
      { a: [obra(500)], b: [obra(400)], c: [obra(10)] },
      { a: { nome: "Ana" }, b: { nome: "Bruno" }, c: { nome: "Carla" } }
    );
    const classes = [...container.querySelectorAll(".rank-medalha")].map((m) =>
      m.getAttribute("class")
    );
    expect(classes).toEqual(["rank-medalha pos-1", "rank-medalha pos-2", "rank-medalha pos-3"]);
  });

  it("do 4º em diante volta a ser número", async () => {
    const { container } = await montar(
      [obra(1)],
      { a: [obra(500)], b: [obra(400)], c: [obra(300)] },
      { a: { nome: "Ana" }, b: { nome: "Bruno" }, c: { nome: "Carla" } }
    );
    expect(container.querySelectorAll(".rank-medalha")).toHaveLength(3);
    const ultima = [...container.querySelectorAll(".rank-linha")].pop();
    expect(ultima.querySelector(".rank-pos").textContent).toBe("4º");
  });

  // Este era o defeito: pelo índice da lista, dois com o mesmo total
  // recebiam ouro e prata.
  it("empatados recebem a mesma medalha", async () => {
    const { container } = await montar([obra(100)], { a: [obra(100)] }, { a: { nome: "Ana" } });
    const classes = [...container.querySelectorAll(".rank-medalha")].map((m) =>
      m.getAttribute("class")
    );
    expect(classes).toEqual(["rank-medalha pos-1", "rank-medalha pos-1"]);
  });

  it("a posição vai escrita, para quem não separa as três cores", async () => {
    const { getByLabelText } = await montar(
      [obra(100)],
      { a: [obra(500)] },
      { a: { nome: "Ana" } }
    );
    expect(getByLabelText("1º lugar")).toBeTruthy();
    expect(getByLabelText("2º lugar")).toBeTruthy();
  });
});

// ---------- nome e números pararam de brigar ----------
// Lado a lado, a linha de números espremia o nome até ele quebrar no
// meio da palavra: "Você" saía como "Vo / cê".
describe("o nome fica inteiro", () => {
  it("nome e números ficam em caixas separadas", async () => {
    const { container } = await montar([obra(100)], { a: [obra(500)] }, { a: { nome: "Ana" } });
    const linha = container.querySelector(".rank-linha");
    expect(linha.querySelector(".rank-corpo .rank-nome")).toBeTruthy();
    expect(linha.querySelector(".rank-corpo .rank-dados")).toBeTruthy();
  });

  it("o nome não fica dentro da caixa dos números", async () => {
    const { container } = await montar([obra(100)], { a: [obra(500)] }, { a: { nome: "Ana" } });
    expect(container.querySelector(".rank-dados .rank-nome")).toBeNull();
  });
});

// ---------- quem está na frente, a um toque ----------
describe("o nome no ranking abre o mini-perfil", () => {
  it("tocar no amigo abre o mini-perfil dele", async () => {
    const abrirMiniPerfil = vi.fn();
    useStore.setState({ abrirMiniPerfil });
    const { getByRole } = await montar([obra(1)], { a: [obra(500)] }, { a: { nome: "Ana" } });
    getByRole("button", { name: /Ana/ }).click();
    expect(abrirMiniPerfil).toHaveBeenCalledWith("a", "Ana", expect.anything());
  });

  it("a sua própria linha não vira botão", async () => {
    useStore.setState({ abrirMiniPerfil: vi.fn() });
    const { container } = await montar([obra(1)], { a: [obra(500)] }, { a: { nome: "Ana" } });
    expect(container.querySelector(".rank-linha.eu .rank-quem")).toBeNull();
  });
});
