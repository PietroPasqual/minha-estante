import { describe, it, expect } from "vitest";
import { totalDoStatus, estadoDoStatus, lerSerie, ehQuadrinho } from "./mangaupdates";

// Resposta REAL da API, copiada da série 35590700362. É o caso que
// motivou tudo isto: o app mostrava 76 (MangaDex), o campo numérico da
// MangaUpdates diz 108, e o número certo — 112 — só existe no texto.
const REAL = {
  title: "The Knight Only Lives Today",
  type: "Manhwa",
  latest_chapter: 108,
  completed: false,
  status: "112 Chapters + Prologue (On Hiatus)\n\nS1: 112 Chapters (1 ~112)\nS2: TBA",
};

describe("totalDoStatus: achar a contagem no texto livre", () => {
  it("lê o caso real", () => {
    expect(totalDoStatus(REAL.status)).toBe(112);
  });

  it("pega o maior quando há várias temporadas", () => {
    expect(totalDoStatus("S1: 60 Chapters\nS2: 85 Chapters\nS3: TBA")).toBe(85);
  });

  // volume é outra contagem: confundir daria um número muito menor
  it("não confunde volume com capítulo", () => {
    expect(totalDoStatus("12 Volumes (Complete)")).toBe(0);
    expect(totalDoStatus("12 Volumes / 98 Chapters (Complete)")).toBe(98);
  });

  it("aceita capítulo com decimal", () => {
    expect(totalDoStatus("112.5 Chapters (Ongoing)")).toBe(112.5);
  });

  it("singular também conta", () => {
    expect(totalDoStatus("1 Chapter (Complete)")).toBe(1);
  });

  it("texto sem número devolve zero", () => {
    expect(totalDoStatus("Ongoing")).toBe(0);
    expect(totalDoStatus("")).toBe(0);
    expect(totalDoStatus(null)).toBe(0);
    expect(totalDoStatus(undefined)).toBe(0);
  });
});

describe("estadoDoStatus: em que pé está a publicação", () => {
  it("lê o caso real como hiato", () => {
    expect(estadoDoStatus(REAL.status, false)).toBe("pausada");
  });

  it("reconhece os rótulos da MangaUpdates", () => {
    expect(estadoDoStatus("112 Chapters (Complete)", true)).toBe("finalizada");
    expect(estadoDoStatus("45 Chapters (Ongoing)", false)).toBe("lancamento");
    expect(estadoDoStatus("30 Chapters (Cancelled)", false)).toBe("pausada");
  });

  // hiato vence: uma obra pode estar marcada como não-completa E parada
  it("hiato tem prioridade sobre o resto do texto", () => {
    expect(estadoDoStatus("112 Chapters (On Hiatus) - Ongoing in Korea", false)).toBe("pausada");
  });

  it("sem texto, cai no booleano completed", () => {
    expect(estadoDoStatus("", true)).toBe("finalizada");
    expect(estadoDoStatus(null, false)).toBe("lancamento");
  });
});

describe("lerSerie: junta os dois campos", () => {
  it("no caso real, o texto (112) vence o campo numérico (108)", () => {
    expect(lerSerie(REAL)).toEqual({
      titulo: "The Knight Only Lives Today",
      total: 112,
      aprox: true,
      pub: "pausada",
    });
  });

  // o inverso também acontece: texto sem contagem, campo em dia
  it("quando o texto não traz número, usa o campo", () => {
    const r = lerSerie({
      title: "X",
      type: "Manga",
      latest_chapter: 45,
      completed: false,
      status: "Ongoing",
    });
    expect(r.total).toBe(45);
    expect(r.pub).toBe("lancamento");
  });

  it("obra completa não é marcada como aproximada", () => {
    const r = lerSerie({
      title: "X",
      type: "Manhua",
      latest_chapter: 98,
      completed: true,
      status: "98 Chapters (Complete)",
    });
    expect(r).toEqual({ titulo: "X", total: 98, aprox: false, pub: "finalizada" });
  });

  it("sem detalhe nenhum, devolve null", () => {
    expect(lerSerie(null)).toBeNull();
    expect(lerSerie(undefined)).toBeNull();
  });

  // objeto vazio não tem `type`, e sem ele a leitura recusa — ver o
  // bloco abaixo sobre função de borda desatualizada
  it("detalhe vazio não estoura, e não é aproveitado", () => {
    expect(lerSerie({})).toBeNull();
  });

  it("com tipo válido, um detalhe sem contagem devolve zero em vez de estourar", () => {
    expect(lerSerie({ type: "Manga" })).toEqual({
      titulo: "",
      total: 0,
      aprox: true,
      pub: "lancamento",
    });
  });
});

// A MangaUpdates cataloga a NOVELA e a adaptação em quadrinhos como
// entradas separadas, com títulos quase iguais, e a novela costuma vir
// primeiro na relevância. Relatado no app: um manhwa que está no
// capítulo 270 apareceu com 890 — a contagem da web novel.
describe("recusa o que não é história em quadrinhos", () => {
  it("novela é descartada mesmo com contagem e título certos", () => {
    expect(
      lerSerie({
        title: "X",
        type: "Novel",
        latest_chapter: 890,
        status: "890 Chapters (Complete)",
        completed: true,
      })
    ).toBeNull();
  });

  it("os tipos de quadrinho passam, inclusive os regionais", () => {
    for (const tipo of ["Manhwa", "Manga", "Manhua", "OEL", "Filipino"]) {
      expect(ehQuadrinho(tipo)).toBe(true);
    }
  });

  it("artbook, doujinshi e drama CD também ficam de fora", () => {
    expect(ehQuadrinho("Artbook")).toBe(false);
    expect(ehQuadrinho("Doujinshi")).toBe(false);
    expect(ehQuadrinho("Drama CD")).toBe(false);
  });

  // Resposta de uma versão ANTIGA da função de borda, que não mandava o
  // campo. Aceitar aqui foi um erro meu que chegou a produção: a versão
  // antiga é justamente a que não filtra novela, então "tipo
  // desconhecido" e "provavelmente novela" são o mesmo caso. Recusando,
  // o app cai para as outras fontes até a função ser republicada.
  it("sem o campo type, RECUSA — é sinal de função desatualizada", () => {
    expect(ehQuadrinho(undefined)).toBe(false);
    expect(ehQuadrinho("")).toBe(false);
    expect(ehQuadrinho(null)).toBe(false);
    expect(
      lerSerie({ title: "X", latest_chapter: 890, status: "890 Chapters (Complete)" })
    ).toBeNull();
  });

  it("comparação não depende de maiúscula", () => {
    expect(ehQuadrinho("NOVEL")).toBe(false);
    expect(ehQuadrinho("novel")).toBe(false);
  });
});
