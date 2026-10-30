import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { montarTrilhas } from "../../../lib/trilha";

const abrirChat = vi.fn();
const NOMES = { u2: { nome: "Duller" }, u3: { nome: "Zulli" } };
let dados = { minhas: [], deles: [] };

vi.mock("../../../hooks/useTrilhas", () => ({
  useTrilhas: () => ({
    trilhas: montarTrilhas(dados.minhas, dados.deles, NOMES),
    carregando: false,
  }),
}));
vi.mock("../../../store/useStore", () => ({
  useStore: (sel) => sel({ carregarSocial: () => {}, abrirChat }),
}));

const { default: Trilha } = await import("../Trilha");

const obra = (nome, cap, extra = {}) => ({
  id: "m-" + nome,
  name: nome,
  chapter: cap,
  status: "lendo",
  updated_at: "2026-08-14T12:00:00Z",
  ...extra,
});
const amigo = (uid, nome, cap, extra = {}) => ({
  user_id: uid,
  name: nome,
  chapter: cap,
  updated_at: "2026-08-13T12:00:00Z",
  ...extra,
});

const montar = (minhas, deles) => {
  dados = { minhas, deles };
  return render(<Trilha />);
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-08-15T12:00:00Z"));
  abrirChat.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

// ---------- a Trilha era um placar; agora é uma corrida ----------
// "cap. 205" não diz o que fazer hoje à noite. A distância diz.
describe("a linha da disputa", () => {
  it("atrás: diz quantos capítulos e de quem", () => {
    montar([obra("Berserk", 100)], [amigo("u2", "Berserk", 103)]);
    expect(screen.getByText("3 cap. atrás de Duller")).toBeTruthy();
  });

  it("na frente: a mesma frase, do outro lado", () => {
    montar([obra("Berserk", 103)], [amigo("u2", "Berserk", 100)]);
    expect(screen.getByText("3 cap. à frente de Duller")).toBeTruthy();
  });

  it("empate não vira '0 capítulos'", () => {
    montar([obra("Berserk", 100)], [amigo("u2", "Berserk", 100)]);
    expect(screen.getByText("empatado com Duller")).toBeTruthy();
  });

  // A unidade é da obra: numa trilha de anime o número é episódio, e
  // chamar de "cap." era o defeito que o `tipoDe` já resolve nos cards.
  it("respeita a unidade da obra", () => {
    montar([obra("Frieren", 10, { tipo: "anime" })], [amigo("u2", "Frieren", 12)]);
    expect(screen.getByText("2 ep. atrás de Duller")).toBeTruthy();
  });
});

describe("o botão de cutucar", () => {
  it("abre a conversa do rival com o recado pronto", () => {
    montar([obra("Berserk", 100)], [amigo("u2", "Berserk", 103)]);
    fireEvent.click(screen.getByRole("button", { name: /Cutucar/ }));
    expect(abrirChat).toHaveBeenCalledWith(
      "amigo",
      "u2",
      "Duller",
      "Tô 3 cap. atrás de você em Berserk 👀"
    );
  });

  // O recado é escrito do ponto de vista de QUEM RECEBE: quem está na
  // frente manda "tô na frente", e não "você está atrás".
  it("liderando, o recado é o de quem lidera", () => {
    montar([obra("Berserk", 103)], [amigo("u2", "Berserk", 100)]);
    fireEvent.click(screen.getByRole("button", { name: /Cutucar/ }));
    expect(abrirChat.mock.calls[0][3]).toBe("Tô 3 cap. na frente em Berserk 😎");
  });
});

describe("a tabela", () => {
  it("empatados usam a mesma medalha", () => {
    const { container } = montar([obra("Berserk", 346)], [amigo("u2", "Berserk", 346)]);
    const classes = [...container.querySelectorAll(".trilha-medalha")].map((m) =>
      m.getAttribute("class")
    );
    expect(classes).toEqual(["trilha-medalha pos-1", "trilha-medalha pos-1"]);
  });

  // A cor é o que separa 1º de 2º de 3º, então a classe da posição é a
  // única coisa que carrega essa informação para o CSS.
  it("cada posição leva a sua classe de cor", () => {
    const { container } = montar(
      [obra("Berserk", 100)],
      [amigo("u2", "Berserk", 300), amigo("u3", "Berserk", 200)]
    );
    const classes = [...container.querySelectorAll(".trilha-medalha")].map((m) =>
      m.getAttribute("class")
    );
    expect(classes).toEqual([
      "trilha-medalha pos-1",
      "trilha-medalha pos-2",
      "trilha-medalha pos-3",
    ]);
  });

  // Quem não separa as três cores ainda precisa saber o lugar.
  it("a posição também vai escrita, para quem não vê a cor", () => {
    montar([obra("Berserk", 100)], [amigo("u2", "Berserk", 300)]);
    expect(screen.getByLabelText("1º lugar")).toBeTruthy();
    expect(screen.getByLabelText("2º lugar")).toBeTruthy();
  });

  // Quem está em zero ainda não entrou na corrida: dar medalha a ele
  // seria premiar quem só adicionou a obra.
  it("quem está em zero não ganha medalha", () => {
    const { container } = montar([obra("Berserk", 5)], [amigo("u2", "Berserk", 0)]);
    expect(container.querySelectorAll(".trilha-medalha")).toHaveLength(1);
    expect(container.querySelector(".trilha-row:last-child .trilha-medalha")).toBeNull();
  });

  // Da quarta posição em diante o nome vai sozinho.
  it("só as três primeiras posições ganham medalha", () => {
    const { container } = montar(
      [obra("Berserk", 1)],
      [amigo("u2", "Berserk", 4), amigo("u3", "Berserk", 3), amigo("u4", "Berserk", 2)]
    );
    expect(container.querySelectorAll(".trilha-medalha")).toHaveLength(3);
  });

  it("mostra quando cada um mexeu pela última vez", () => {
    montar([obra("Berserk", 5)], [amigo("u2", "Berserk", 9)]);
    expect(screen.getByText("há 1 d")).toBeTruthy();
    expect(screen.getByText("há 2 d")).toBeTruthy();
  });

  it("sua posição fica no cabeçalho", () => {
    montar([obra("Berserk", 5)], [amigo("u2", "Berserk", 9), amigo("u3", "Berserk", 7)]);
    expect(screen.getByText(/3º de 3/)).toBeTruthy();
  });
});

describe("a ordem dos cards", () => {
  it("a disputa mais apertada aparece em cima", () => {
    const { container } = montar(
      [obra("Berserk", 100), obra("Vagabond", 100)],
      [amigo("u2", "Berserk", 300), amigo("u2", "Vagabond", 101)]
    );
    const titulos = [...container.querySelectorAll(".card-title")].map((t) => t.textContent);
    expect(titulos).toEqual(["Vagabond", "Berserk"]);
  });
});

// ---------- disputa ativa ou todas em comum ----------
describe("o filtro da trilha", () => {
  const titulos = () => screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);

  it("abre na disputa ativa (o que você está lendo) e mostra todas no outro botão", () => {
    montar(
      [obra("Berserk", 10), obra("Monster", 162, { status: "finalizado" })],
      [amigo("u2", "Berserk", 12), amigo("u2", "Monster", 162)]
    );
    expect(titulos()).toEqual(["Berserk"]);
    fireEvent.click(screen.getByRole("radio", { name: /Todas em comum/ }));
    expect(titulos().sort()).toEqual(["Berserk", "Monster"]);
  });

  it("sem diferença entre os dois, o filtro nem aparece", () => {
    montar([obra("Berserk", 10)], [amigo("u2", "Berserk", 12)]);
    expect(screen.queryByRole("radio", { name: /Disputa ativa/ })).toBeNull();
  });
});
