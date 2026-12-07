import { TETO_DA_MESA, obrasParaFoco } from "@/nucleo/obrasParaFoco";
import type { ObraFiltravel } from "@/nucleo/filtros";

const obra = (id: string, status: string, extra: Partial<ObraFiltravel> = {}) =>
  ({
    id,
    name: `Obra ${id}`,
    status,
    tipo: "manga",
    favorite: false,
    rating: null,
    tags: [],
    serie: null,
    chapter: 0,
    lastChapter: null,
    ...extra,
  }) as unknown as ObraFiltravel;

describe("obrasParaFoco", () => {
  it("Lendo primeiro, depois a Fila e o resto; finalizadas ficam fora", () => {
    const r = obrasParaFoco([
      obra("a", "comecar"),
      obra("b", "lendo"),
      obra("c", "finalizado"),
      obra("d", "em_pausa"),
      obra("e", "lendo"),
    ]);
    expect(r.map((o) => o.id)).toEqual(["b", "e", "a", "d"]);
  });

  it("quem tem tudo na Fila não vê lista vazia", () => {
    expect(obrasParaFoco([obra("a", "comecar"), obra("b", "comecar")])).toHaveLength(2);
  });

  it("sem busca, o teto é o da web", () => {
    const muitas = Array.from({ length: 30 }, (_, i) => obra(String(i), "lendo"));
    expect(obrasParaFoco(muitas)).toHaveLength(TETO_DA_MESA);
  });

  it("a busca acha qualquer obra, sem teto, e as finalizadas vão por último", () => {
    const muitas = Array.from({ length: 30 }, (_, i) => obra(`x${i}`, "comecar"));
    const r = obrasParaFoco(
      [
        obra("z", "finalizado", { name: "Xis final" }),
        ...muitas,
        obra("l", "lendo", { name: "Xis" }),
      ],
      "xis"
    );
    expect(r.map((o) => o.id)).toEqual(["l", "z"]);
    expect(obrasParaFoco(muitas, "OBRA x")).toHaveLength(30);
    expect(obrasParaFoco(muitas, "nada disso")).toEqual([]);
  });

  it("#tag procura a tag exata", () => {
    const r = obrasParaFoco(
      [obra("a", "comecar", { tags: ["isekai"] }), obra("b", "comecar")],
      "#isekai"
    );
    expect(r.map((o) => o.id)).toEqual(["a"]);
  });
});
