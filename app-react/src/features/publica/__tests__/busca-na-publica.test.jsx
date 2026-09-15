import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, waitFor, fireEvent, act } from "@testing-library/react";

const estantePublica = vi.hoisted(() => vi.fn());
vi.mock("../../../services/publicaService", () => ({
  estantePublica: (...a) => estantePublica(...a),
  // A tela passou a buscar também a aparência de quem é dono do link
  // (cor, selo e vitrine). Aqui ela responde "nenhuma", que é o estado
  // de quem não escolheu nada — e o que estes testes medem é a busca.
  aparenciaPublica: vi.fn(async () => null),
}));
vi.mock("../../../services/socialService", () => ({
  registrarVisitaShare: vi.fn(async () => {}),
}));

import EstantePublica from "../EstantePublica";

// ---------- 177.363 px de rolagem, e nenhuma forma de procurar --------
// A maior estante pública do projeto exigia rolar o equivalente a 46
// telas de celular para chegar ao fim, sem busca nenhuma. O dono conhece
// a própria estante de cor; quem abre o link, não — e é justamente para
// quem abre o link que esta tela existe.
const obra = (name, extra = {}) => ({
  id: name,
  name,
  status: "lendo",
  chapter: 1,
  tipo: "manga",
  tags: [],
  dono: "Fulano",
  updated_at: "2026-01-01T00:00:00Z",
  ...extra,
});

const ACERVO = [
  obra("Berserk", { serie: "Clássicos" }),
  obra("Vinland Saga", { tags: ["histórico"] }),
  obra("Vagabond", { serie: "Clássicos" }),
  obra("Escondida", { tags: ["_arquivada"] }),
];

const titulos = () => screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);

beforeEach(() => {
  vi.clearAllMocks();
  estantePublica.mockResolvedValue(ACERVO);
});
afterEach(cleanup);

const abrir = async () => {
  render(<EstantePublica shareId="s1" />);
  await waitFor(() => expect(screen.getByRole("searchbox")).toBeTruthy());
};

// `fireEvent.change` é o padrão do projeto (ver `paleta.test.jsx`); não
// vale acrescentar o `user-event` como dependência só para digitar.
const digitar = (valor) =>
  act(async () => {
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: valor } });
  });

describe("dá para procurar na estante de outra pessoa", () => {
  it("com o campo vazio, a lista é a que veio do servidor — inteira e na mesma ordem", async () => {
    await abrir();
    // Sem reordenar: a `estante_publica` não tem `order by`, então a
    // ordem que chega é a única que existe. Reordenar faria a lista
    // pular de lugar quando alguém apagasse o que digitou.
    expect(titulos()).toEqual(["Berserk", "Vinland Saga", "Vagabond", "Escondida"]);
  });

  it("procurar por pedaço do nome filtra", async () => {
    await abrir();
    await digitar("vin");
    await waitFor(() => expect(titulos()).toEqual(["Vinland Saga"]));
  });

  it("procurar por pasta acha as obras dela", async () => {
    await abrir();
    await digitar("clássicos");
    await waitFor(() => expect(titulos()).toEqual(["Berserk", "Vagabond"]));
  });

  it("`#tag` procura a tag exata", async () => {
    await abrir();
    await digitar("#histórico");
    await waitFor(() => expect(titulos()).toEqual(["Vinland Saga"]));
  });

  // ---------- a tag reservada não pode ser porta de entrada ----------
  // `_arquivada` é como o app esconde uma obra da própria lista do dono.
  // Se a busca olhasse as tags CRUAS, um estranho digitaria `_arquivada`
  // no link público e veria exatamente o que o dono tirou da frente.
  //
  // Medido no banco em 03/09/2026: 22 obras arquivadas, e uma delas já
  // está sob um link público ativo.
  it("ninguém acha o que foi arquivado digitando a tag reservada", async () => {
    await abrir();
    await digitar("_arquivada");
    await waitFor(() =>
      expect(screen.getByText(/nada com esse nome/i), "a tag reservada virou busca").toBeTruthy()
    );
    expect(screen.queryByText("Escondida")).toBeNull();
  });

  it("o número acompanha o filtro, em vez de mentir o total", async () => {
    await abrir();
    expect(screen.getByRole("status").textContent).toMatch(/^4 obras/);
    await digitar("clássicos");
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("2 de 4 obras"));
    await digitar("vagabond");
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("1 de 4 obras"));
  });

  it("sem resultado, diz o que fazer em vez de mostrar o vazio", async () => {
    await abrir();
    await digitar("zzzzz");
    await waitFor(() => expect(screen.getByText(/nada com esse nome/i)).toBeTruthy());
    expect(screen.getByText(/#tag/)).toBeTruthy();
  });

  it("apagar a busca devolve a estante inteira", async () => {
    await abrir();
    await digitar("berserk");
    await waitFor(() => expect(titulos()).toEqual(["Berserk"]));
    await digitar("");
    await waitFor(() => expect(titulos()).toHaveLength(4));
  });

  it("o campo é alcançável por leitor de tela", async () => {
    await abrir();
    expect(screen.getByLabelText(/buscar obra nesta estante/i)).toBeTruthy();
  });
});
