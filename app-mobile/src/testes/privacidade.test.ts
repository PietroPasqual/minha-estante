import {
  ESTANTES,
  ESTANTE_PADRAO,
  VISIBILIDADES,
  VISIBILIDADE_PADRAO,
  estanteVisivelDe,
  podeVerEstante,
  podeVerPerfil,
  quemVe,
  sugeridaAEstranhos,
  visibilidadeDe,
  type Relacao,
} from "@/nucleo/privacidade";
import vetores from "@/nucleo/vetores/privacidade.json";

// ---------- quem vê o quê, contra a web (ADR 0007 e 0040) ----------
describe("os valores e os padrões", () => {
  it("os mesmos da web", () => {
    expect([...VISIBILIDADES]).toEqual(vetores.VISIBILIDADES);
    expect([...ESTANTES]).toEqual(vetores.ESTANTES);
    expect(VISIBILIDADE_PADRAO).toBe(vetores.VISIBILIDADE_PADRAO);
    expect(ESTANTE_PADRAO).toBe(vetores.ESTANTE_PADRAO);
  });

  it.each(vetores.lidos.map((c, i) => [i, c] as const))("leitura %i", (_i, caso) => {
    expect(visibilidadeDe(caso.perfil)).toBe(caso.visibilidade);
    expect(estanteVisivelDe(caso.perfil)).toBe(caso.estante);
  });
});

describe("as regras", () => {
  const relacoes = vetores.relacoes as Record<string, Relacao | null>;
  it.each(vetores.quemVe.map((c) => [`${c.relacao} × ${JSON.stringify(c.valor)}`, c] as const))(
    "%s",
    (_n, caso) => {
      const relacao = relacoes[caso.relacao];
      expect(podeVerPerfil(relacao, caso.valor)).toBe(caso.perfil);
      expect(podeVerEstante(relacao, caso.valor)).toBe(caso.estante);
    }
  );
});

describe("o resumo da tela", () => {
  it("as três pessoas, com as escolhas de agora", () => {
    expect(quemVe("amigos", "amigos")).toEqual([
      { quem: "Um amigo", perfil: true, estante: true },
      { quem: "Quem só segue você", perfil: true, estante: false },
      { quem: "Qualquer pessoa com conta", perfil: false, estante: false },
    ]);
    expect(quemVe("publico", "privado")).toEqual([
      { quem: "Um amigo", perfil: true, estante: false },
      { quem: "Quem só segue você", perfil: true, estante: false },
      { quem: "Qualquer pessoa com conta", perfil: true, estante: false },
    ]);
    expect(quemVe("privado", "publico")).toEqual([
      { quem: "Um amigo", perfil: true, estante: true },
      { quem: "Quem só segue você", perfil: false, estante: true },
      { quem: "Qualquer pessoa com conta", perfil: false, estante: true },
    ]);
  });

  it("sugerida a estranhos só com os dois públicos", () => {
    for (const v of VISIBILIDADES) {
      for (const e of ESTANTES) {
        expect([v, e, sugeridaAEstranhos(v, e)]).toEqual([
          v,
          e,
          v === "publico" && e === "publico",
        ]);
      }
    }
  });
});
