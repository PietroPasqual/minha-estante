import {
  ROTULOS,
  deTexto,
  faixaDe,
  familiaDoMapa,
  mapaDoAggregate,
  normalizar,
  paraTexto,
  problemas,
  totalDeVolumes,
  ultimoCapitulo,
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
    expect({
      um: r.um,
      oUm: r.oUm,
      plural: r.plural,
      formato: r.formato,
      exemplo: r.exemplo,
      selo3: r.selo(3),
      selo12: r.selo(12.5),
      familia: familiaDoMapa(caso.tipo),
    }).toEqual({
      um: caso.um,
      oUm: caso.oUm,
      plural: caso.plural,
      formato: caso.formato,
      exemplo: caso.exemplo,
      selo3: caso.selo3,
      selo12: caso.selo12,
      familia: caso.familia,
    });
  });
});

// ---------- o editor do mapa (Passo 9h, ADR 0034) ----------
describe("o editor do mapa responde como a web", () => {
  it.each(vetores.textos.map((c) => [JSON.stringify(c.texto), c] as const))(
    "deTexto: %s",
    (_t, caso) => {
      expect(deTexto(caso.texto)).toEqual(caso.mapa);
    }
  );

  it.each(vetores.escritos.map((c, i) => [i, c] as const))("paraTexto %i", (_i, caso) => {
    expect(paraTexto(caso.mapa)).toBe(caso.texto);
  });

  it.each(vetores.leituras.map((c) => [c.nome, c] as const))("o que se diz de: %s", (_n, caso) => {
    expect(totalDeVolumes(caso.mapa)).toBe(caso.total);
    expect(ultimoCapitulo(caso.mapa)).toBe(caso.ultimo);
    expect(problemas(caso.mapa)).toEqual(caso.problemas);
    for (const { volume, faixa } of caso.faixas) {
      expect(faixaDe(caso.mapa, volume)).toEqual(faixa);
    }
  });

  it.each(vetores.agregados.map((c) => [c.nome, c] as const))("MangaDex: %s", (_n, caso) => {
    expect(mapaDoAggregate(caso.agg)).toEqual(caso.mapa);
  });

  it("ida e volta: o texto escrito lê o mesmo mapa", () => {
    const mapa = deTexto("1:1-4, 2:5, 3:6-9.5");
    expect(deTexto(paraTexto(mapa))).toEqual(mapa);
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
