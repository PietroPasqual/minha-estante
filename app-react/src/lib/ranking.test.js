import { describe, it, expect } from "vitest";
import { montarRanking, posicaoDe } from "./ranking";

const obra = (chapter, p = {}) => ({
  chapter,
  status: "lendo",
  updated_at: new Date().toISOString(),
  ...p,
});

describe("ranking entre amigos", () => {
  const nomes = { a: { nome: "Ana" }, b: { nome: "Bruno" } };

  it("ordena por capítulos acumulados", () => {
    const r = montarRanking({ a: [obra(100)], b: [obra(500)], eu: [obra(300)] }, nomes, "eu");
    expect(r.map((l) => l.nome)).toEqual(["Bruno", "Você", "Ana"]);
  });

  it("marca quem sou eu", () => {
    const r = montarRanking({ eu: [obra(10)] }, nomes, "eu");
    expect(r[0].eu).toBe(true);
    expect(r[0].nome).toBe("Você");
  });

  it("soma os capítulos de todas as obras", () => {
    const r = montarRanking({ a: [obra(10), obra(20), obra(5)] }, nomes, "eu");
    expect(r[0].caps).toBe(35);
    expect(r[0].obras).toBe(3);
  });

  it("conta finalizadas", () => {
    const r = montarRanking({ a: [obra(10, { status: "finalizado" }), obra(5)] }, nomes, "eu");
    expect(r[0].finalizadas).toBe(1);
  });

  it("conta obras mexidas na última semana", () => {
    const antigo = new Date(Date.now() - 30 * 86400000).toISOString();
    const r = montarRanking({ a: [obra(10), obra(5, { updated_at: antigo })] }, nomes, "eu");
    expect(r[0].ativas).toBe(1);
  });

  it("quem não tem nome vira 'Leitor'", () => {
    const r = montarRanking({ zzz: [obra(1)] }, {}, "eu");
    expect(r[0].nome).toBe("Leitor");
  });

  it("posição começa em 1", () => {
    const r = montarRanking({ a: [obra(100)], b: [obra(50)] }, nomes, "eu");
    expect(posicaoDe(r, "a")).toBe(1);
    expect(posicaoDe(r, "b")).toBe(2);
  });

  // ---------- a posição que vira medalha ----------
  // Ela sai do TOTAL, e não da ordem na lista. Pelo índice, duas pessoas
  // com o mesmo número recebiam 🥇 e 🥈 — numa tela que existe para
  // comparar, é o que não pode errar.
  it("empatados dividem a posição", () => {
    const r = montarRanking({ a: [obra(100)], b: [obra(100)] }, nomes, "eu");
    expect(r.map((l) => l.pos)).toEqual([1, 1]);
  });

  // Ranking de competição: depois de dois em primeiro vem o TERCEIRO.
  it("depois do empate, a posição seguinte pula", () => {
    const r = montarRanking(
      { a: [obra(100)], b: [obra(100)], c: [obra(50)] },
      { ...nomes, c: { nome: "Carla" } },
      "eu"
    );
    expect(r.map((l) => `${l.nome}:${l.pos}`)).toEqual(["Ana:1", "Bruno:1", "Carla:3"]);
  });
});

// ---------- o ranking da semana ----------
describe("montarRankingDaSemana", () => {
  it("ordena pelo XP da semana, e não pelo número cru", async () => {
    const { montarRankingDaSemana } = await import("./ranking");
    // 120 minutos de filme são 10 XP; 15 capítulos de mangá são 15.
    const linhas = montarRankingDaSemana(
      { a: { filme: 120 }, b: { manga: 15 } },
      ["a", "b"],
      { a: { nome: "Ana" }, b: { nome: "Bia" } },
      "eu"
    );
    expect(linhas.map((l) => [l.nome, l.xp, l.pos])).toEqual([
      ["Bia", 15, 1],
      ["Ana", 10, 2],
      ["Você", 0, 3],
    ]);
  });

  it("amigo que não leu nada na semana entra com zero", async () => {
    const { montarRankingDaSemana } = await import("./ranking");
    const linhas = montarRankingDaSemana({ eu: { manga: 3 } }, ["a"], {}, "eu");
    expect(linhas.find((l) => l.uid === "a")).toMatchObject({ xp: 0, nome: "Leitor" });
  });
});

// ---------- os recortes por mídia ----------
describe("montarRankingPorMidia", () => {
  it("Animes/Séries soma anime, série e dorama; quem não tem nenhum fica fora", async () => {
    const { montarRankingPorMidia } = await import("./ranking");
    const linhas = montarRankingPorMidia(
      { a: { anime: 24, serie: 10, manga: 900 }, b: { manga: 50 } },
      [{ tipo: "dorama", chapter: 16 }],
      { a: { nome: "Ana" } },
      "eu",
      "video"
    );
    expect(linhas.map((l) => [l.nome, l.pontos, l.pos])).toEqual([
      ["Ana", 34, 1],
      ["Você", 16, 2],
    ]);
  });

  it("Livros conta páginas, e arquivada fica de fora da sua linha", async () => {
    const { montarRankingPorMidia } = await import("./ranking");
    const linhas = montarRankingPorMidia(
      {},
      [
        { tipo: "livro", chapter: 300 },
        { tipo: "livro", chapter: 100, tags: ["_arquivada"] },
      ],
      {},
      "eu",
      "livros"
    );
    expect(linhas).toEqual([expect.objectContaining({ nome: "Você", pontos: 300, pos: 1 })]);
  });
});
