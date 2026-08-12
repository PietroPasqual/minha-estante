import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";

import { useStore } from "../../../store/useStore";
import ListasOrfasCard from "../ListasOrfasCard";

const obra = (id, serie) => ({ id, name: "Obra " + id, serie, tags: [] });
const linha = (nome, visibilidade = "link") => ({ nome, visibilidade, share_id: "tok-" + nome });
const removerColecao = vi.fn();

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "eu" },
    obras: [],
    colecoes: [],
    colecaoOcupada: new Set(),
    removerColecao,
    carregarColecoes: vi.fn(),
    ...p,
  });

const chips = (c) => [...c.querySelectorAll(".chip")];

beforeEach(() => {
  vi.clearAllMocks();
  montar();
});
afterEach(cleanup);

describe("as listas publicadas que perderam a coleção", () => {
  it("sem órfã, o cartão não aparece", () => {
    const { container } = montarE([obra("1", "Berserk"), obra("2", "Berserk")], [linha("Berserk")]);
    expect(container.innerHTML).toBe("");
  });

  it("a pasta renomeada deixa a lista velha à mostra", () => {
    const { container } = montarE(
      [obra("1", "Berserk (Miura)"), obra("2", "Berserk (Miura)")],
      [linha("Berserk")]
    );
    expect(chips(container).map((c) => c.textContent)).toEqual(["Berserk ✕"]);
  });

  it("clicar remove a linha pelo nome", () => {
    const { container } = montarE([], [linha("Berserk")]);
    fireEvent.click(chips(container)[0]);
    expect(removerColecao).toHaveBeenCalledWith("Berserk");
  });

  // Linha privada apontando para nome que não existe não prende ninguém
  // em estado nenhum: não é órfã, é lixo inofensivo.
  it("linha privada sem coleção não aparece", () => {
    const { container } = montarE([], [linha("Berserk", "privada")]);
    expect(container.innerHTML).toBe("");
  });

  // Antes da resposta não dá para afirmar que não há órfã — mas também
  // não dá para mostrar um cartão que vai sumir. Fica fora até saber.
  it("enquanto não sabe, não aparece", () => {
    const { container } = montarE([], null);
    expect(container.innerHTML).toBe("");
  });

  it("removendo esta, o chip dela trava e os outros não", () => {
    const { container } = montarE([], [linha("A"), linha("B")], {
      colecaoOcupada: new Set(["A"]),
    });
    const [a, b] = chips(container);
    expect(a.disabled).toBe(true);
    expect(b.disabled).toBe(false);
  });

  it("lista várias", () => {
    const { container } = montarE([], [linha("A"), linha("B"), linha("C", "privada")]);
    expect(chips(container).map((c) => c.textContent)).toEqual(["A ✕", "B ✕"]);
  });
});

function montarE(obras, colecoes, extra = {}) {
  montar({ obras, colecoes, ...extra });
  return render(<ListasOrfasCard />);
}
