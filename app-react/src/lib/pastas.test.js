import { describe, it, expect } from "vitest";
import { agruparEmPastas, obrasDaPasta, nomesDasPastas, capasDaPasta } from "./pastas";

const obra = (id, serie = null) => ({ id, name: "Obra " + id, serie });

describe("pilhas de coleção", () => {
  it("respeita a sequência salva, ignora IDs antigos e acrescenta novas obras em A–Z", () => {
    const obras = [obra("a", "A"), obra("z", "A"), obra("b", "A"), obra("c", "A")];
    expect(obrasDaPasta(obras, "A", false, ["removida", "z", "a", "z"]).map((o) => o.id)).toEqual([
      "z",
      "a",
      "b",
      "c",
    ]);
    expect(obras.map((o) => o.id)).toEqual(["a", "z", "b", "c"]);
  });

  it("mantém a ordem do arquivo sem misturar obras ativas", () => {
    const obras = [
      obra("a", "A"),
      ...["b", "c"].map((id) => ({ ...obra(id, "A"), tags: ["_arquivada"] })),
    ];
    expect(obrasDaPasta(obras, "A", true, ["c", "a", "b"]).map((o) => o.id)).toEqual(["c", "b"]);
  });

  it("mantém três capas empilhadas e completa a escolha com as outras obras", () => {
    const membros = [obra("a", "A"), obra("b", "A"), obra("c", "A"), obra("d", "A")];
    expect(capasDaPasta(membros).map((o) => o.id)).toEqual(["a", "b", "c"]);
    expect(capasDaPasta(membros, ["d", "apagada", "d"]).map((o) => o.id)).toEqual(["d", "a", "b"]);
    expect(membros.map((o) => o.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("a escolha de capas é independente da sequência de leitura", () => {
    const membros = [obra("a", "A"), obra("b", "A"), obra("c", "A"), obra("d", "A")];
    expect(capasDaPasta(membros, ["d", "b", "c"]).map((o) => o.id)).toEqual(["d", "b", "c"]);
    expect(obrasDaPasta(membros, "A", false, ["c", "a", "b", "d"]).map((o) => o.id)).toEqual([
      "c",
      "a",
      "b",
      "d",
    ]);
  });

  it("une pastas criadas, antigas e arquivadas sem mudar seus nomes", () => {
    const obras = [
      obra("1", " A "),
      obra("2", "a"),
      { ...obra("3", "Arquivo"), tags: ["_arquivada"] },
    ];
    expect(nomesDasPastas(obras, [{ nome: "Vazia" }, { nome: "a" }])).toEqual([
      " A ",
      "a",
      "Arquivo",
      "Vazia",
    ]);
  });

  it("uma pasta cadastrada aparece com uma obra ou sem obras", () => {
    const membros = [obra("1", "A")];
    expect(agruparEmPastas(membros, ["A", "Vazia"], true)).toEqual([
      { tipo: "pasta", serie: "A", membros },
      { tipo: "pasta", serie: "Vazia", membros: [] },
    ]);
    expect(agruparEmPastas([], ["Vazia"])).toEqual([]);
  });

  it("duas ou mais da mesma coleção viram uma pilha", () => {
    const r = agruparEmPastas([obra("1", "Berserk"), obra("2", "Berserk")]);
    expect(r).toHaveLength(1);
    expect(r[0].tipo).toBe("pasta");
    expect(r[0].membros).toHaveLength(2);
  });

  it("sozinha na coleção continua sendo obra", () => {
    const r = agruparEmPastas([obra("1", "Berserk"), obra("2")]);
    expect(r.map((e) => e.tipo)).toEqual(["obra", "obra"]);
  });

  it("a pilha entra na posição da primeira, preservando a ordenação", () => {
    const r = agruparEmPastas([obra("1"), obra("2", "Miura"), obra("3"), obra("4", "Miura")]);
    expect(r.map((e) => e.tipo)).toEqual(["obra", "pasta", "obra"]);
    expect(r[1].serie).toBe("Miura");
  });

  it("coleções diferentes não se misturam", () => {
    const r = agruparEmPastas([obra("1", "A"), obra("2", "A"), obra("3", "B"), obra("4", "B")]);
    expect(r).toHaveLength(2);
    expect(r.map((e) => e.serie)).toEqual(["A", "B"]);
  });

  it.each(["constructor", "toString", "__proto__"])(
    "aceita %s como nome de coleção sem derrubar a estante",
    (serie) => {
      const membros = [obra("1", serie), obra("2", serie)];
      expect(agruparEmPastas(membros)).toEqual([{ tipo: "pasta", serie, membros }]);
      expect(agruparEmPastas([membros[0]])).toEqual([{ tipo: "obra", it: membros[0] }]);
    }
  );

  it("cada obra aparece uma vez só", () => {
    const r = agruparEmPastas([obra("1", "A"), obra("2", "A"), obra("3", "A")]);
    const ids = r.flatMap((e) => (e.tipo === "pasta" ? e.membros.map((m) => m.id) : [e.it.id]));
    expect(ids).toEqual(["1", "2", "3"]);
    expect(new Set(ids).size).toBe(3);
  });

  it("lista vazia ou ausente não quebra", () => {
    expect(agruparEmPastas([])).toEqual([]);
    expect(agruparEmPastas(null)).toEqual([]);
  });

  it("abrir uma pasta preserva A–Z e a escolha entre obras ativas e arquivadas", () => {
    const obras = [
      { ...obra("z", "Coleção"), name: "Z", tags: [] },
      { ...obra("outra", "Outra"), name: "Outra", tags: [] },
      { ...obra("guardada", "Coleção"), name: "Guardada", tags: ["_arquivada"] },
      { ...obra("a", "Coleção"), name: "A", tags: [] },
    ];
    expect(obrasDaPasta(obras, "Coleção").map((o) => o.id)).toEqual(["a", "z"]);
    expect(obrasDaPasta(obras, "Coleção", true).map((o) => o.id)).toEqual(["guardada"]);
    expect(obras.map((o) => o.id)).toEqual(["z", "outra", "guardada", "a"]);
  });
});
