import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

const salvarAparencia = vi.hoisted(() => vi.fn());
vi.mock("../../../services/perfilService", () => ({
  salvarAparencia: (...a) => salvarAparencia(...a),
}));

import { useStore } from "../../../store/useStore";
import InsigniasCard from "../config/InsigniasCard";
import NomeComSelo from "../../../components/NomeComSelo";

const obra = (id) => ({ id, name: id, tags: [], status: "lendo", cover_url: null });
const obras = (n) => Array.from({ length: n }, (_, i) => obra(`o${i}`));

const montar = ({ perfil = {}, quantas = 1 } = {}) => {
  useStore.setState({
    user: { id: "eu", user_metadata: { display_name: "Ana" } },
    perfil: { user_id: "eu", insignias: null, ...perfil },
    obras: obras(quantas),
    leituras: [],
    toast: null,
  });
  return render(<InsigniasCard />);
};

// O emoji do chip é `aria-hidden`, então o nome acessível é só o texto —
// que é o certo: um leitor de tela anunciando "livro aberto Primeira
// página" leria a FIGURA antes do nome.
const chip = (nome) => screen.getByRole("button", { name: nome });
const toast = () => String(useStore.getState().toast?.msg || "");
const escolhidas = () => [...document.querySelectorAll(".insignia-nome")].map((n) => n.textContent);

beforeEach(() => {
  vi.clearAllMocks();
  salvarAparencia.mockImplementation(async (id, campos) => ({
    ...useStore.getState().perfil,
    ...campos,
  }));
});
afterEach(cleanup);

describe("só o que foi desbloqueado aparece", () => {
  it("com uma obra, a primeira conquista está lá", () => {
    montar({ quantas: 1 });
    expect(chip("Primeira página")).toBeTruthy();
  });

  it("e a que pede dez obras não", () => {
    montar({ quantas: 1 });
    expect(screen.queryByRole("button", { name: /Colecionador/ })).toBeNull();
  });

  // Estante vazia não é erro: é o primeiro dia de todo mundo.
  it("sem conquista nenhuma, o cartão diz o que esperar", () => {
    montar({ quantas: 0 });
    expect(document.body.textContent).toContain("ainda não desbloqueou");
  });
});

describe("escolher até três", () => {
  it("clicar grava", async () => {
    montar();
    fireEvent.click(chip("Primeira página"));
    await waitFor(() =>
      expect(salvarAparencia).toHaveBeenCalledWith("eu", { insignias: ["primeira-pagina"] })
    );
  });

  it("clicar de novo tira", async () => {
    montar({ perfil: { insignias: ["primeira-pagina"] } });
    fireEvent.click(chip("Primeira página"));
    await waitFor(() => expect(salvarAparencia).toHaveBeenCalledWith("eu", { insignias: [] }));
  });

  // ---------- cheio AVISA, e não empurra ----------
  // Empurrar a mais antiga desfaria uma escolha que ninguém pediu para
  // desfazer, no meio de um clique que a pessoa achou que era de
  // acrescentar.
  it("a quarta avisa em vez de empurrar a primeira", async () => {
    montar({
      quantas: 30,
      perfil: { insignias: ["primeira-pagina", "colecionador", "biblioteca"] },
    });
    fireEvent.click(chip("Malabarista"));
    await waitFor(() => expect(toast()).toContain("Tire uma para pôr outra"));
    expect(salvarAparencia).not.toHaveBeenCalled();
  });
});

// ---------- a ordem é informação, e não arrumação ----------
// Só a primeira aparece em tela estreita. Por isso ela se move por
// botão, e não por arrastar: arrastar não existe para quem usa teclado e
// disputa com a rolagem no celular.
describe("reordenar sem arrastar", () => {
  it("subir troca com a de cima", async () => {
    montar({ quantas: 30, perfil: { insignias: ["primeira-pagina", "colecionador"] } });
    fireEvent.click(screen.getByRole("button", { name: "Subir Colecionador" }));
    await waitFor(() =>
      expect(salvarAparencia).toHaveBeenCalledWith("eu", {
        insignias: ["colecionador", "primeira-pagina"],
      })
    );
  });

  it("a primeira não sobe e a última não desce", () => {
    montar({ quantas: 30, perfil: { insignias: ["primeira-pagina", "colecionador"] } });
    expect(screen.getByRole("button", { name: "Subir Primeira página" }).disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Descer Colecionador" }).disabled).toBe(true);
  });

  // ---------- o nome acessível diz QUAL ----------
  // "Subir", repetido três vezes na tela, não diz nada a quem navega por
  // botão.
  it("cada botão nomeia a insígnia que move", () => {
    montar({ quantas: 30, perfil: { insignias: ["primeira-pagina", "colecionador"] } });
    expect(screen.getByRole("button", { name: "Tirar Colecionador" })).toBeTruthy();
  });
});

describe("uma insígnia que deixou de valer", () => {
  it("some da lista sem sumir do banco", () => {
    montar({ quantas: 1, perfil: { insignias: ["colecionador"] } });
    expect(escolhidas()).toEqual([]);
    expect(useStore.getState().perfil.insignias).toEqual(["colecionador"]);
    expect(salvarAparencia).not.toHaveBeenCalled();
  });
});

describe("banco sem a migração", () => {
  it("a mensagem diz QUAL arquivo falta", async () => {
    salvarAparencia.mockRejectedValue({
      code: "42703",
      message: "column insignias does not exist",
    });
    montar();
    fireEvent.click(chip("Primeira página"));
    await waitFor(() => expect(toast()).toContain("supabase/perfil-fase-2.sql"));
  });
});

// ---------- o emoji sozinho não diz nada a quem ouve ----------
// Um leitor de tela anuncia "🏆" como "troféu" — o nome da FIGURA, não o
// da conquista.
describe("o que o leitor de tela recebe", () => {
  it("cada insígnia tem o nome da conquista, e não o do desenho", () => {
    const { container } = render(<NomeComSelo nome="Ana" insignias={["coruja"]} />);
    const el = screen.getByRole("img", { name: "Insígnia: Coruja" });
    // Traçado, e não emoji: o `IconesConquista.jsx` existe porque 📖 é
    // chapado, 🏆 é lustroso e 🐉 é 3D — três famílias de desenho lado a
    // lado, cada uma renderizada de um jeito diferente em cada aparelho.
    expect(el.querySelector("svg"), "a insígnia voltou a ser emoji").toBeTruthy();
    expect(el.textContent, "sobrou texto dentro da ficha").toBe("");
    // Herda a cor do texto, então funciona nos dois temas sem regra
    // extra — é o contrato dos ícones desta base.
    expect(container.querySelector("svg").getAttribute("stroke")).toBe("currentColor");
  });

  it("e o mesmo texto para quem usa o ponteiro", () => {
    const { container } = render(<NomeComSelo nome="Ana" insignias={["coruja"]} />);
    expect(container.querySelector(".selo-insignia").getAttribute("title")).toBe(
      "Insígnia: Coruja"
    );
  });

  // Da segunda em diante elas ganham a classe que o `@media` esconde em
  // 380px. O corte é por CSS porque a largura muda quando alguém gira o
  // telefone.
  it("da segunda em diante, some em tela estreita", () => {
    const { container } = render(
      <NomeComSelo nome="Ana" insignias={["coruja", "critico", "imortal"]} />
    );
    const todas = [...container.querySelectorAll(".selo-insignia")];
    expect(todas).toHaveLength(3);
    expect(todas.filter((e) => e.className.includes("so-em-tela-larga"))).toHaveLength(2);
  });

  it("sem insígnias, nada é desenhado", () => {
    const { container } = render(<NomeComSelo nome="Ana" />);
    expect(container.querySelector(".selo-insignias")).toBeNull();
  });
});
