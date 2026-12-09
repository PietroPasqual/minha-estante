import { agruparMarcados, rotuloDosEpisodios, type MarcadoParaResumo } from "@/nucleo/contados";

function marcado(id: string, parcial: Partial<MarcadoParaResumo>): MarcadoParaResumo {
  return {
    id,
    streaming: "netflix",
    tipo: "episodio",
    filme: null,
    serie: null,
    temporada: 1,
    episodio: 1,
    tituloDoEpisodio: null,
    obraIdMarcada: null,
    criadoEm: 0,
    ...parcial,
  };
}

const nomes: Record<string, string> = { mentalista: "O Mentalista", og: "Overgeared" };
const nomeDaObra = (id: string) => nomes[id] ?? null;

describe("rotuloDosEpisodios", () => {
  it("um episódio", () => {
    expect(rotuloDosEpisodios([{ temporada: 1, episodio: 12 }])).toBe("T1:E12");
  });
  it("sequência na mesma temporada vira faixa, fora de ordem e com repetido", () => {
    expect(
      rotuloDosEpisodios([
        { temporada: 1, episodio: 12 },
        { temporada: 1, episodio: 10 },
        { temporada: 1, episodio: 9 },
        { temporada: 1, episodio: 11 },
        { temporada: 1, episodio: 11 },
      ])
    ).toBe("T1:E9 a E12");
  });
  it("com buraco: até três pelo nome; mais, a conta", () => {
    expect(
      rotuloDosEpisodios([
        { temporada: 1, episodio: 2 },
        { temporada: 1, episodio: 5 },
      ])
    ).toBe("T1:E2, T1:E5");
    expect(rotuloDosEpisodios([1, 3, 5, 7].map((episodio) => ({ temporada: 2, episodio })))).toBe(
      "4 episódios"
    );
  });
  it("sem temporada (Crunchyroll)", () => {
    expect(
      rotuloDosEpisodios([
        { temporada: null, episodio: 10 },
        { temporada: null, episodio: 11 },
      ])
    ).toBe("E10 a E11");
  });
});

describe("agruparMarcados", () => {
  it("a maratona do print vira uma linha: O Mentalista · Netflix · T1:E9 a E12", () => {
    const grupos = agruparMarcados(
      [
        marcado("a", {
          episodio: 12,
          obraIdMarcada: "mentalista",
          criadoEm: 40,
          tituloDoEpisodio: "Vítimas inocentes",
        }),
        // sem a série e com o título do episódio: era o cartão "Um caso pessoal"
        marcado("b", {
          episodio: 11,
          obraIdMarcada: "mentalista",
          criadoEm: 30,
          tituloDoEpisodio: "Um caso pessoal",
        }),
        marcado("c", { episodio: 10, obraIdMarcada: "mentalista", criadoEm: 20 }),
        marcado("d", { episodio: 9, obraIdMarcada: "mentalista", criadoEm: 10 }),
      ],
      nomeDaObra
    );
    expect(grupos).toEqual([
      {
        chave: "obra:mentalista",
        nome: "O Mentalista",
        detalhe: "Netflix · T1:E9 a E12",
        ids: ["a", "b", "c", "d"],
        ultimoEm: 40,
      },
    ]);
  });

  it("obras diferentes, a mais recente primeiro", () => {
    const grupos = agruparMarcados(
      [
        marcado("a", { obraIdMarcada: "mentalista", criadoEm: 10 }),
        marcado("b", {
          streaming: "crunchyroll",
          temporada: null,
          episodio: 11,
          obraIdMarcada: "og",
          criadoEm: 50,
        }),
      ],
      nomeDaObra
    );
    expect(grupos.map((g) => [g.nome, g.detalhe])).toEqual([
      ["Overgeared", "Crunchyroll · E11"],
      ["O Mentalista", "Netflix · T1:E1"],
    ]);
  });

  it("obra que saiu da estante: agrupa pelo nome que o streaming deu", () => {
    const grupos = agruparMarcados(
      [
        marcado("a", { serie: "Dark", episodio: 1, obraIdMarcada: "apagada" }),
        marcado("b", { serie: "Dark", episodio: 2, obraIdMarcada: "apagada" }),
      ],
      nomeDaObra
    );
    expect(grupos).toHaveLength(1);
    expect(grupos[0]).toMatchObject({ nome: "Dark", detalhe: "Netflix · T1:E1 a E2" });
  });

  it("filme é uma linha por filme", () => {
    const grupos = agruparMarcados(
      [
        marcado("a", {
          streaming: "max",
          tipo: "filme",
          filme: "Duna",
          temporada: null,
          episodio: null,
        }),
        marcado("b", {
          streaming: "max",
          tipo: "filme",
          filme: "Duna",
          temporada: null,
          episodio: null,
        }),
      ],
      nomeDaObra
    );
    expect(grupos.map((g) => g.detalhe)).toEqual(["HBO Max · Filme", "HBO Max · Filme"]);
  });
});
