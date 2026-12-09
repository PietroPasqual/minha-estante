import { cronometroEmCena } from "@/nucleo/cronometroEmCena";
import type { EstadoDaSessao, Timer } from "@/nucleo/sessaoLeitura";
import vetores from "@/nucleo/vetores/cronometro-em-cena.json";

// ---------- o cartão único mostra o mesmo cronômetro que a web ----------
// Os casos vêm da web executada (gerar-cronometro-em-cena.mjs): cada sessão
// tem o estado e os dois cronômetros, e a resposta é qual deles ocupa o
// cartão `[ Foco | Pausa ]` e se ele já terminou.
type Caso = {
  nome: string;
  sessao: { estado: EstadoDaSessao; limiteLeitura: Timer; cronometroPausa: Timer };
  cena: { modo: "foco" | "pausa"; terminou: boolean } | null;
};

describe("o cronômetro em cena", () => {
  it.each((vetores.casos as Caso[]).map((c) => [c.nome, c] as const))("%s", (_nome, caso) => {
    const cena = cronometroEmCena(caso.sessao);
    expect(cena ? { modo: cena.modo, terminou: Boolean(cena.terminou) } : null).toEqual(caso.cena);
    // e o cronômetro em cena é o do modo, o próprio objeto da sessão
    if (cena) {
      expect(cena.timer).toBe(
        cena.modo === "foco" ? caso.sessao.limiteLeitura : caso.sessao.cronometroPausa
      );
    }
  });

  it("os vetores cobrem os dois modos, terminado e nada em cena", () => {
    const cenas = (vetores.casos as Caso[]).map((c) => c.cena);
    expect(cenas).toContainEqual({ modo: "foco", terminou: false });
    expect(cenas).toContainEqual({ modo: "pausa", terminou: false });
    expect(cenas).toContainEqual({ modo: "foco", terminou: true });
    expect(cenas).toContainEqual({ modo: "pausa", terminou: true });
    expect(cenas).toContain(null);
  });
});
