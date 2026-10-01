import {
  generosDaObra,
  generosMaisLidos,
  generosMelhorAvaliados,
  porGenero,
} from "@/nucleo/estatisticas";
import { generoDoAniList, generoDoTmdb } from "@/nucleo/generos";
import {
  FONTE_DO_TIPO,
  GENEROS_PARA_COMECAR,
  TIPOS_RECOMENDAVEIS,
  chaveDasPreferencias,
  combinacoesParaVoce,
  diversificar,
  franquiaDe,
  generoNaFonteDe,
  generosDoTipo,
  generosParaVoce,
  itensParaVoce,
  lerPreferencias,
  prepararPreferencias,
  sementesParaVoce,
  tiposParaVoce,
  tiposSemPergunta,
  type GeneroParaVoce,
  type ItemParaVoce,
  type ObraDoGosto,
} from "@/nucleo/gostos";
import type { NomeDeTipo } from "@/nucleo/tipos";
import vetores from "@/nucleo/vetores/gostos.json";

// ---------- o gosto contra a web (ADR 0033) ----------
// O vetor escreve a estante como a web a guarda (`midia_id`); o app chama o
// vínculo de `midiaId`.
type ObraDaWeb = {
  id: string;
  name: string;
  tipo: string | null;
  rating: number | null;
  tags: string[];
  midia_id: string | null;
};
const doApp = (obras: readonly ObraDaWeb[]): ObraDoGosto[] =>
  obras.map(({ midia_id, ...resto }) => ({ ...resto, midiaId: midia_id }));

describe("o gosto responde como a web, estante por estante", () => {
  describe.each(vetores.estantes.map((e) => [e.nome, e] as const))("%s", (_nome, caso) => {
    const obras = doApp(caso.obras as ObraDaWeb[]);

    it("a tabela por gênero e os dois rankings", () => {
      expect(porGenero(obras)).toEqual(caso.porGenero);
      expect(generosMaisLidos(obras)).toEqual(caso.maisLidos);
      expect(generosMaisLidos(obras, 99)).toEqual(caso.maisLidosTodos);
      expect(generosMelhorAvaliados(obras)).toEqual(caso.melhorAvaliados);
      expect(generosMelhorAvaliados(obras, 99, 2)).toEqual(caso.melhorAvaliadosComDois);
    });

    it("os gêneros que viram pergunta, com a frase de cada um", () => {
      expect(generosParaVoce(obras)).toEqual(caso.paraVoce);
      expect(generosParaVoce(obras, [], 8)).toEqual(caso.ranking);
      for (const tipo of TIPOS_RECOMENDAVEIS) {
        expect(generosDoTipo(caso.ranking as GeneroParaVoce[], tipo)).toEqual(
          (caso.porTipo as Record<string, unknown>)[tipo]
        );
      }
    });

    it("os tipos, do mais frequente ao menos", () => {
      expect(tiposParaVoce(obras)).toEqual(caso.tipos);
      expect(tiposParaVoce(obras, 1)).toEqual(caso.umTipo);
    });

    it("as sementes, rodada a rodada", () => {
      for (const { rodada, escolhidas } of caso.sementes) {
        expect(
          sementesParaVoce(obras, rodada).map((s) => ({
            obra: s.obra.id,
            motivo: s.motivo,
            base: s.base,
          }))
        ).toEqual(escolhidas);
      }
    });
  });
});

describe("o que a pessoa escolheu passa na frente", () => {
  const fantasia = doApp(vetores.estantes.find((e) => e.nome === "fantasia")?.obras as ObraDaWeb[]);
  it.each(vetores.escolhas.map((c, i) => [i, c] as const))("caso %i", (_i, caso) => {
    expect(generosParaVoce(fantasia, caso.escolhidos, caso.quantos)).toEqual(caso.generos);
  });
});

describe("o gênero que a fonte de cada tipo entende", () => {
  it.each(vetores.naFonte.map((c) => [String(c.genero), c] as const))("%s", (_g, caso) => {
    for (const tipo of TIPOS_RECOMENDAVEIS) {
      expect(generoNaFonteDe(caso.genero as string, tipo)).toBe(
        (caso.tipos as Record<string, unknown>)[tipo]
      );
    }
  });

  it("o vetor cobre a tabela inteira, e não só o que eu lembrei", () => {
    expect(vetores.naFonte.length).toBeGreaterThan(90);
  });

  it("o nome em inglês NÃO volta: o ranking só fala o canônico", () => {
    expect(generoDoAniList("action")).toBeNull();
    expect(generoDoAniList("Ação")).toBe("Action");
  });

  it("o TMDB fora dos três tipos dele cai na coluna de série", () => {
    expect(generoDoTmdb("Ação", "manga")).toBe(10759);
    expect(generoDoTmdb("Animação", "dorama")).toBeNull();
    expect(generoDoTmdb("Animação", "serie")).toBe(16);
  });

  it("os gêneros oferecidos a quem chega existem no AniList", () => {
    for (const g of GENEROS_PARA_COMECAR) expect(generoDoAniList(g)).not.toBeNull();
  });

  it("cada tipo recomendável tem a sua fonte", () => {
    expect(Object.keys(FONTE_DO_TIPO).sort()).toEqual([...TIPOS_RECOMENDAVEIS].sort());
  });
});

describe("a franquia e a intercalação", () => {
  it.each(vetores.franquias.map((c) => [String(c.titulo), c] as const))("%s", (_t, caso) => {
    expect(franquiaDe(caso.titulo)).toBe(caso.franquia);
  });

  it.each(vetores.intercalacoes.map((c) => [c.nome, c] as const))("%s", (_n, caso) => {
    const listas = caso.listas as { id: string; titulo: string }[][];
    expect(diversificar(listas, caso.teto).map((i) => i.id)).toEqual(caso.saida);
  });

  it("o título dentro do embrulho também corta", () => {
    const listas = vetores.embrulhado.listas as { sug: { id: string; titulo: string } }[][];
    expect(diversificar(listas, undefined, (i) => i.sug.titulo).map((i) => i.sug.id)).toEqual(
      vetores.embrulhado.saida
    );
  });

  it.each(vetores.daObra.map((c, i) => [i, c] as const))("as tags da obra %i", (_i, caso) => {
    expect(generosDaObra({ tags: caso.tags })).toEqual(caso.generos);
  });
});

describe("as preferências guardadas", () => {
  it.each(vetores.lidas.map((c) => [c.conta, c] as const))("o que estava em %s", (_c, caso) => {
    expect(lerPreferencias(caso.texto)).toEqual(caso.preferencias);
  });

  it.each(vetores.gravadas.map((c, i) => [i, c] as const))("o que se grava, %i", (_i, caso) => {
    const limpo = prepararPreferencias(caso.preferencias);
    expect(limpo).toEqual(caso.limpo);
    expect(JSON.stringify(limpo)).toBe(caso.guardado);
  });

  it("a gaveta é da conta", () => {
    expect(chaveDasPreferencias("u1")).toBe("descoberta:u1");
    expect(chaveDasPreferencias("u1")).not.toBe(chaveDasPreferencias("u2"));
  });

  it("o app só guarda texto: o que não é texto, lido, some", () => {
    expect(lerPreferencias('{"dispensadas":[5,"6"],"generos":[true,"Drama"]}')).toEqual({
      dispensadas: ["6"],
      generos: ["Drama"],
    });
  });
});

// ---------- o que é do hook da web, e aqui é função pura ----------
describe("as perguntas, tipo a tipo", () => {
  const g = (genero: string): GeneroParaVoce => ({ genero, motivo: `m ${genero}`, base: "notas" });

  it("cada tipo desce o ranking até achar o que a fonte dele entende", () => {
    const ranking = [g("Sobrenatural"), g("Psicológico"), g("Ação"), g("Drama"), g("Terror")];
    expect(
      combinacoesParaVoce(ranking, ["manga", "serie"]).map((c) => `${c.tipo}:${c.g.genero}`)
    ).toEqual(["manga:Sobrenatural", "manga:Psicológico", "serie:Ação", "serie:Drama"]);
  });

  it("um tipo sem gênero na fonte e sem semente não fez pergunta", () => {
    const ranking = [g("Sobrenatural")];
    const tipos: NomeDeTipo[] = ["manga", "serie", "anime"];
    const combinacoes = combinacoesParaVoce(ranking, ["manga"]);
    const semente = {
      obra: { id: "x", name: "Frieren", tipo: "anime", midiaId: "m" },
      motivo: "",
      base: "semente" as const,
    };
    expect(tiposSemPergunta(tipos, combinacoes, [semente])).toEqual(["serie"]);
  });

  it("a série bem avaliada é semente, mas não pergunta (o AniList não a cobre)", () => {
    const semente = {
      obra: { id: "x", name: "Dark", tipo: "serie", midiaId: "m" },
      motivo: "",
      base: "semente" as const,
    };
    expect(tiposSemPergunta(["serie"], [], [semente])).toEqual(["serie"]);
    // sem tipo, é mangá
    const semTipo = { ...semente, obra: { ...semente.obra, tipo: null } };
    expect(tiposSemPergunta(["manga"], [], [semTipo])).toEqual([]);
  });
});

describe("o que sai da lista, e por quê", () => {
  type S = { id: string; titulo: string };
  const item = (
    id: string,
    titulo: string,
    tipo: NomeDeTipo = "manga",
    motivo = "m"
  ): ItemParaVoce<S> => ({ sug: { id, titulo }, motivo, tipo, base: "notas" });

  it("o que está na estante (pelo nome e pelo tipo do item), e o dispensado", () => {
    const listas = [
      [item("1", "Berserk"), item("2", "Monster"), item("3", "Vinland Saga")],
      [item("4", "Berserk", "anime"), item("5", "Frieren", "anime")],
    ];
    const obras: ObraDoGosto[] = [{ id: "o", name: "berserk!", tipo: "manga" }];
    expect(itensParaVoce(listas, obras, ["2"], null).map((i) => i.sug.id)).toEqual(["3", "4", "5"]);
  });

  it("o filtro tira a lista que não é do tipo, antes de intercalar", () => {
    const listas = [
      [item("1", "A", "manga"), item("2", "B", "manga")],
      [item("3", "C", "anime"), item("4", "D", "anime")],
    ];
    expect(itensParaVoce(listas, [], [], "anime").map((i) => i.sug.id)).toEqual(["3", "4"]);
    expect(itensParaVoce(listas, [], [], null).map((i) => i.sug.id)).toEqual(["1", "3", "2", "4"]);
  });

  it("a franquia repetida sai, pelo título do embrulho", () => {
    const listas = [[item("1", "Fate/Zero")], [item("2", "Fate/stay night")]];
    expect(itensParaVoce(listas, [], [], null).map((i) => i.sug.id)).toEqual(["1"]);
  });
});
