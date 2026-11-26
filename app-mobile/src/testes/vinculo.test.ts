import { cortar, resumo } from "@/nucleo/catalogo/sinopse";
import { seloDaComunidade } from "@/nucleo/comunidade";
import { emPortugues } from "@/nucleo/generos";
import { PUB, ehPublicacao } from "@/nucleo/publicacao";
import {
  chaveDaMidia,
  idsParaVincular,
  indiceDaEstante,
  type MidiaDoIndice,
} from "@/nucleo/vinculo";
import vetores from "@/nucleo/vetores/vinculo.json";

// ---------- a descoberta contra a web (ADR 0031) ----------
// A estante do vetor fala como a web (`midia_id`); a do app, `midiaId`.
const estante = vetores.estante.map((o) => ({ ...o, midiaId: o.midia_id }));
const indice = indiceDaEstante(estante);

describe("a mídia já está na estante?", () => {
  it.each(vetores.vinculos.map((c, i) => [i, JSON.stringify(c.midia), c] as const))(
    "%i: %s",
    (_i, _nome, caso) => {
      expect(indice.obraDe(caso.midia as MidiaDoIndice | null)?.id ?? null).toBe(caso.obra);
      expect(chaveDaMidia(caso.midia as MidiaDoIndice | null)).toBe(caso.chave);
    }
  );

  it("a cópia devolvida é a obra da estante, e não uma cópia", () => {
    expect(indice.obraDe({ titulo: "Berserk", tipo: "manga" })).toBe(estante[2]);
  });

  it("estante vazia ou nula não acha nada", () => {
    expect(indiceDaEstante(null).obraDe({ titulo: "Berserk" })).toBeNull();
  });
});

describe("o que sobe para vincular", () => {
  it.each(vetores.vincular.map((c, i) => [i, c] as const))("sugestão %i", (_i, caso) => {
    expect(idsParaVincular(caso.sugestao)).toEqual(caso.ids);
  });
});

describe("o selo da comunidade", () => {
  it.each(vetores.notas.map((c) => [JSON.stringify(c.nota), c] as const))("%s", (_n, caso) => {
    expect(seloDaComunidade(caso.nota)).toEqual(caso.selo);
  });
});

describe("a situação da publicação", () => {
  it("os três rótulos são os da web", () => {
    expect(PUB).toEqual(vetores.pub);
  });

  it("só os três valores do banco são situação", () => {
    expect(["lancamento", "finalizada", "pausada"].every(ehPublicacao)).toBe(true);
    expect(["toString", "", null, "lançamento"].some(ehPublicacao)).toBe(false);
  });
});

describe("a sinopse curta", () => {
  it.each(vetores.sinopses.map((c, i) => [i, c] as const))("caso %i", (_i, caso) => {
    expect(resumo(caso.texto, caso.max)).toBe(caso.resumo);
    expect(cortar(caso.texto, caso.max)).toBe(caso.cortar);
  });
});

describe("o gênero do catálogo, em português", () => {
  it.each(vetores.generos.map((c) => [JSON.stringify(c.g), c] as const))("%s", (_n, caso) => {
    expect(emPortugues(caso.g)).toBe(caso.pt);
  });
});
