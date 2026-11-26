import { describe, it, expect } from "vitest";
import { estadoDoAvisoDeCapas, MINIMO_SEM_CAPA } from "./avisoDeCapas";

describe("o estado do aviso de capas", () => {
  it("só oferece buscar a partir do mínimo", () => {
    expect(
      estadoDoAvisoDeCapas({ calado: false, preenchendo: null, faltando: MINIMO_SEM_CAPA })
    ).toBe("falta");
    expect(
      estadoDoAvisoDeCapas({ calado: false, preenchendo: null, faltando: MINIMO_SEM_CAPA - 1 })
    ).toBe(null);
  });

  // Quem tocou em "Buscar capas" quer ver o andamento, mesmo que a
  // contagem já tenha caído abaixo do mínimo no meio da busca.
  it("a busca em andamento passa na frente da contagem", () => {
    expect(
      estadoDoAvisoDeCapas({ calado: false, preenchendo: { feitas: 1, total: 9 }, faltando: 0 })
    ).toBe("buscando");
  });

  it("calado, não diz nada — nem o andamento", () => {
    expect(
      estadoDoAvisoDeCapas({ calado: true, preenchendo: { feitas: 1, total: 9 }, faltando: 50 })
    ).toBe(null);
  });
});
