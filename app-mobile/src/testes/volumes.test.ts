import {
  ROTULOS,
  normalizar,
  prefixoDaTemporada,
  rotuloDe,
  seloDoVolume,
  volumeDe,
} from "@/nucleo/volumes";
import vetores from "@/nucleo/vetores/volumes.json";

// ---------- os volumes contra a web (ADR 0030) ----------
describe("o mapa de volumes responde como a web", () => {
  it("os rótulos são os mesmos dois", () => {
    expect(Object.keys(ROTULOS)).toEqual(vetores.rotulos_conhecidos);
  });

  it.each(vetores.normalizados.map((c) => [c.nome, c] as const))(
    "normalizar: %s",
    (_nome, caso) => {
      expect(normalizar(caso.mapa)).toEqual(caso.normalizado);
    }
  );

  it.each(vetores.volumes.map((c) => [`${c.nome} no capítulo ${JSON.stringify(c.capitulo)}`, c]))(
    "volumeDe: %s",
    (_nome, caso) => {
      expect(volumeDe(caso.mapa, caso.capitulo)).toBe(caso.volume);
    }
  );

  it.each(vetores.rotulos.map((c) => [String(c.tipo), c] as const))("rotuloDe: %s", (_n, caso) => {
    const r = rotuloDe(caso.tipo);
    expect({ um: r.um, plural: r.plural, selo3: r.selo(3), selo12: r.selo(12.5) }).toEqual({
      um: caso.um,
      plural: caso.plural,
      selo3: caso.selo3,
      selo12: caso.selo12,
    });
  });
});

describe("o selo do card", () => {
  const mapa = [
    { v: 1, de: 1, ate: 4 },
    { v: 2, de: 5, ate: 10 },
  ];

  it("diz o volume do capítulo atual, com o nome do tipo", () => {
    expect(seloDoVolume({ tipo: "manga", chapter: 6, volumes: mapa })).toBe("vol. 2");
    expect(seloDoVolume({ tipo: "anime", chapter: 2, volumes: mapa })).toBe("T1");
  });

  it("some sem mapa, fora do mapa, e quando a obra já É uma temporada", () => {
    expect(seloDoVolume({ tipo: "manga", chapter: 6, volumes: null })).toBeNull();
    expect(seloDoVolume({ tipo: "manga", chapter: 11, volumes: mapa })).toBeNull();
    expect(seloDoVolume({ tipo: "serie", chapter: 6, volumes: mapa, temporada: 2 })).toBeNull();
  });

  it("a temporada só entra em quem tem temporada", () => {
    expect(prefixoDaTemporada({ tipo: "serie", temporada: 2 })).toBe("T2 · ");
    expect(prefixoDaTemporada({ tipo: "anime", temporada: null })).toBe("");
    // trocou de série para livro e a coluna ficou: lixo, não "T2 · 130 pág."
    expect(prefixoDaTemporada({ tipo: "livro", temporada: 2 })).toBe("");
  });
});
