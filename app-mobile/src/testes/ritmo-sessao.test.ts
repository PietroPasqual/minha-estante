import {
  metasDaSessao,
  progressoDaMeta,
  resumoDaSessao,
  ritmoCurto,
  ritmoDaSessao,
  saltoDaSessao,
  relogioDaSessao,
  tempoDaSessao,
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

describe("os números do recibo", () => {
  it.each(vetores.curtos.map((c) => [JSON.stringify([c.minutos, c.lidos, c.unidade]), c] as const))(
    "ritmo curto %s",
    (_, c) => {
      expect(ritmoCurto(c.minutos, c.lidos, c.unidade)).toBe(c.ritmo);
    }
  );

  it.each(vetores.tempos.map((t) => [JSON.stringify(t.ms), t] as const))("tempo %s", (_, t) => {
    expect(tempoDaSessao(t.ms)).toBe(t.texto);
  });
});

describe("o relógio da sessão", () => {
  it.each(vetores.relogios.map((r) => [JSON.stringify(r.ms), r] as const))(
    "relógio %s",
    (_, r) => {
      expect(relogioDaSessao(r.ms)).toBe(r.texto);
    }
  );
});
