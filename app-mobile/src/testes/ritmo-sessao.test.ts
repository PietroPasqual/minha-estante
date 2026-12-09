import {
  metasDaSessao,
  progressoDaMeta,
  resumoDaSessao,
  ritmoDaSessao,
  saltoDaSessao,
} from "@/nucleo/ritmoDaSessao";
import vetores from "@/nucleo/vetores/ritmo-sessao.json";

// ---------- o ritmo da sessão fala como a web (ADR 0007 e 0085) ----------
// Tudo vem de vetores/ritmo-sessao.json, gerado rodando o
// `lib/ritmoDaSessao.js` real da web. A frase tem de sair igual, vírgula
// por vírgula: é a mesma pessoa lendo nas duas telas.
describe("o ritmo em palavras", () => {
  it.each(vetores.ritmos.map((r) => [JSON.stringify([r.minutos, r.antes, r.depois, r.total]), r]))(
    "%s",
    (_, r) => {
      expect(ritmoDaSessao(r.minutos, r.antes, r.depois, r.total, r.unidadeLonga)).toBe(r.frase);
    }
  );
});

describe("a linha viva da sessão", () => {
  it.each(vetores.resumos.map((r) => [JSON.stringify([r.minutos, r.antes, r.depois, r.total]), r]))(
    "%s",
    (_, r) => {
      expect(resumoDaSessao(r.minutos, r.antes, r.depois, r.total, r.unidade, r.unidadeLonga)).toBe(
        r.frase
      );
    }
  );
});

describe("o salto e as metas rápidas, por tipo", () => {
  it.each(vetores.tipos.map((t) => [JSON.stringify(t.tipo), t] as const))("%s", (_, t) => {
    expect({ salto: saltoDaSessao(t.tipo), metas: metasDaSessao(t.tipo) }).toEqual({
      salto: t.salto,
      metas: t.metas,
    });
  });

  it("sem tipo nenhum, é capítulo", () => {
    expect(saltoDaSessao(undefined)).toBe(5);
    expect(metasDaSessao(undefined)).toEqual([3, 5, 10]);
  });
});

describe("quanto da meta já foi", () => {
  it.each(vetores.progressos.map((p) => [JSON.stringify([p.feito, p.meta]), p] as const))(
    "%s",
    (_, p) => {
      expect(progressoDaMeta(p.feito, p.meta)).toEqual(p.progresso);
    }
  );
});
