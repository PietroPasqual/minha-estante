import { continuaUmaSessao, JANELA_DA_SESSAO_MS } from "@/nucleo/sessaoDeEpisodios";

// O Mentalista na Netflix (dez/2026): E12 marcado, E13 com o título da
// Netflix diferente do catálogo ("O quadro" x "Pinte de Vermelho").
const HORA = 3_600_000;
const e12 = {
  streaming: "netflix",
  temporada: 1,
  episodio: 12,
  contadoEm: 10 * HORA,
  status: "marcado",
  obraIdMarcada: "mentalista",
};
const e13 = { streaming: "netflix", temporada: 1, episodio: 13, contadoEm: 11 * HORA };
const proximo = { tipo: "episodio", de: 12, para: 13 };

describe("continuaUmaSessao", () => {
  it("o E13 logo depois do E12 da mesma obra, no mesmo streaming", () => {
    expect(continuaUmaSessao(e13, "mentalista", proximo, [e12])).toBe(true);
  });

  it.each([
    ["outra obra", [{ ...e12, obraIdMarcada: "outra" }]],
    ["outro streaming", [{ ...e12, streaming: "max" }]],
    ["outra temporada", [{ ...e12, temporada: 2 }]],
    ["não o anterior", [{ ...e12, episodio: 11 }]],
    [
      "anterior só pendente ou dispensado",
      [
        { ...e12, status: "pendente" },
        { ...e12, status: "dispensado" },
      ],
    ],
    ["anterior velho demais", [{ ...e12, contadoEm: e13.contadoEm - JANELA_DA_SESSAO_MS - 1 }]],
    ["nada contado", []],
  ])("não continua: %s", (_, contados) => {
    expect(continuaUmaSessao(e13, "mentalista", proximo, contados)).toBe(false);
  });

  it("só para o próximo episódio da obra", () => {
    expect(
      continuaUmaSessao(e13, "mentalista", { tipo: "episodio", de: 10, para: 13 }, [e12])
    ).toBe(false);
    expect(continuaUmaSessao(e13, "mentalista", { tipo: "ja-esta" }, [e12])).toBe(false);
  });

  it("sem número publicado (o palpite pelo título provisório) nunca continua", () => {
    const semNumero = { ...e13, temporada: null, episodio: null };
    expect(continuaUmaSessao(semNumero, "mentalista", proximo, [{ ...e12, temporada: null }])).toBe(
      false
    );
  });

  it("na Crunchyroll, só com o número do episódio", () => {
    const ep10 = {
      ...e12,
      streaming: "crunchyroll",
      temporada: null,
      episodio: 10,
      obraIdMarcada: "overgeared",
    };
    const ep11 = { streaming: "crunchyroll", temporada: null, episodio: 11, contadoEm: 11 * HORA };
    expect(
      continuaUmaSessao(ep11, "overgeared", { tipo: "episodio", de: 10, para: 11 }, [ep10])
    ).toBe(true);
  });
});
