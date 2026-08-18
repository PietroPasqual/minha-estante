import { describe, expect, it } from "vitest";
import {
  caminhoDaPasta,
  descendentesDaPasta,
  filhosDaPasta,
  nomeDuplicadoEntreIrmas,
  normalizarNomePasta,
  obrasDaArvore,
  opcoesDePasta,
  pastaIdDaObra,
  podeMoverPasta,
} from "./hierarquiaPastas";

const pastas = [
  { id: "a", nome: "Biblioteca", parent_id: null },
  { id: "b", nome: "Mangás", parent_id: "a" },
  { id: "c", nome: "Em andamento", parent_id: "b" },
  { id: "d", nome: "Livros", parent_id: "a" },
];

describe("hierarquia de pastas", () => {
  it("normaliza caixa e espaços ao comparar irmãs", () => {
    expect(normalizarNomePasta("  EM   Andamento ")).toBe("em andamento");
    expect(nomeDuplicadoEntreIrmas(pastas, " mangás ", "a")).toBe(true);
    expect(nomeDuplicadoEntreIrmas(pastas, "Mangás", null)).toBe(false);
  });

  it("monta caminho com três níveis", () => {
    expect(caminhoDaPasta(pastas, "c").map((pasta) => pasta.nome)).toEqual([
      "Biblioteca",
      "Mangás",
      "Em andamento",
    ]);
  });

  it("lista filhos e opções na ordem da árvore", () => {
    expect(filhosDaPasta(pastas, "a").map((pasta) => pasta.id)).toEqual(["d", "b"]);
    expect(opcoesDePasta(pastas).map((pasta) => pasta.rotulo)).toEqual([
      "Biblioteca",
      "— Livros",
      "— Mangás",
      "— — Em andamento",
    ]);
  });

  it("impede mover uma pasta para ela mesma ou uma descendente", () => {
    expect(podeMoverPasta(pastas, "a", "a")).toBe(false);
    expect(podeMoverPasta(pastas, "a", "c")).toBe(false);
    expect(podeMoverPasta(pastas, "c", "d")).toBe(true);
  });

  it("conta obras de toda a subárvore sem misturar irmãs", () => {
    const obras = [
      { id: "1", pasta_id: "a" },
      { id: "2", pasta_id: "b" },
      { id: "3", pasta_id: "c" },
      { id: "4", pasta_id: null },
    ];
    expect([...descendentesDaPasta(pastas, "b")]).toEqual(["c"]);
    expect(obrasDaArvore(obras, pastas, "b").map((obra) => obra.id)).toEqual(["2", "3"]);
  });

  it("mantém a leitura compatível com cache legado sem pasta_id", () => {
    const migradas = [{ id: "m", nome: "Mangás", origem_serie: "Mangás", parent_id: null }];
    expect(pastaIdDaObra({ serie: "  MANGÁS " }, migradas)).toBe("m");
  });
});
