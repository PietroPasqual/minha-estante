import { paramsParaEstante, pedidoDosParams, tagsDoGenero } from "@/nucleo/irParaEstante";

describe("tagsDoGenero", () => {
  it("junta as grafias de um gênero, sem repetir a mesma em minúsculas", () => {
    const obras = [
      { tags: ["Ação", "Drama"] },
      { tags: ["acao", "ação"] },
      { tags: ["Action"] },
      { tags: null },
      { tags: ["reler depois"] },
    ];
    expect(tagsDoGenero(obras, "Ação")).toEqual(["Ação", "acao", "Action"]);
    expect(tagsDoGenero(obras, "Drama")).toEqual(["Drama"]);
    expect(tagsDoGenero(obras, "Terror")).toEqual([]);
  });
});

describe("o pedido viaja como parâmetros", () => {
  it("ida e volta, com tag que tem vírgula", () => {
    const p = paramsParaEstante({ tags: ["Ação, aventura", "x"], notaMin: 8 }, 5);
    expect(p.vez).toBe("5");
    expect(pedidoDosParams(p)).toEqual({ tags: ["Ação, aventura", "x"], notaMin: 8 });
  });
  it("a vez muda a cada pedido, mesmo igual", () => {
    expect(paramsParaEstante({ notaMin: 8 }, 1).vez).not.toBe(
      paramsParaEstante({ notaMin: 8 }, 2).vez
    );
  });
  it("lixo vira 'sem pedido'", () => {
    expect(pedidoDosParams({})).toBeNull();
    expect(pedidoDosParams({ filtroNota: "0" })).toBeNull();
    expect(pedidoDosParams({ filtroNota: "11" })).toBeNull();
    expect(pedidoDosParams({ filtroNota: "x", filtroTags: "{não é json" })).toBeNull();
    expect(pedidoDosParams({ filtroTags: JSON.stringify([1, "a"]) })).toEqual({ tags: ["a"] });
    expect(pedidoDosParams({ filtroNota: ["7", "9"] })).toEqual({ notaMin: 7 });
  });
});
