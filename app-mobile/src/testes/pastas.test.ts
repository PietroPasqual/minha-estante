import { agruparEmPastas, totalLido } from "@/nucleo/pastas";
import vetores from "@/nucleo/vetores/pastas.json";

// ---------- as pastas contra a web (ADR 0030) ----------
type ObraDoVetor = { id: string; serie: string | null; tipo: string; chapter: number };

const resumo = (lista: readonly ObraDoVetor[]) =>
  agruparEmPastas(lista).map((e) =>
    e.tipo === "pasta"
      ? { tipo: "pasta", serie: e.serie, membros: e.membros.map((m) => m.id) }
      : { tipo: "obra", id: e.it.id }
  );

describe("o agrupamento em pastas responde como a web", () => {
  it.each(vetores.agrupamentos.map((c) => [c.nome, c] as const))("%s", (_nome, caso) => {
    expect(resumo(caso.lista as ObraDoVetor[])).toEqual(caso.entradas);
  });

  it("os membros são as obras de verdade, e não cópias", () => {
    const a = { id: "a", serie: "X" };
    const b = { id: "b", serie: "X" };
    const [pasta] = agruparEmPastas([a, b]);
    expect(pasta).toEqual({ tipo: "pasta", serie: "X", membros: [a, b] });
    expect(pasta?.tipo === "pasta" && pasta.membros[0]).toBe(a);
  });

  it("nada na entrada é nada na saída", () => {
    expect(agruparEmPastas(null)).toEqual([]);
    expect(agruparEmPastas(undefined)).toEqual([]);
  });

  // Fora do vetor porque a web ESTOURA aqui (ver gerar-pastas.mjs): o nome
  // de pasta que colide com uma chave de Object.prototype.
  it("uma pasta chamada 'constructor' é só um nome", () => {
    const lista = [
      { id: "a", serie: "constructor" },
      { id: "b", serie: "constructor" },
      { id: "c", serie: "__proto__" },
      { id: "d", serie: "toString" },
    ];
    expect(resumo(lista as ObraDoVetor[])).toEqual([
      { tipo: "pasta", serie: "constructor", membros: ["a", "b"] },
      { tipo: "obra", id: "c" },
      { tipo: "obra", id: "d" },
    ]);
  });
});

describe("o quanto a pasta já leu", () => {
  it.each(vetores.totais.map((c) => [JSON.stringify(c.obras), c] as const))("%s", (_nome, caso) => {
    expect(totalLido(caso.obras as { tipo: string | null; chapter: number }[])).toBe(caso.texto);
  });
});
