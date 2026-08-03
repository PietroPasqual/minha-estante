import { describe, it, expect } from "vitest";
import { quebrarLinhas, destaques, legenda, linhaGrande, tamanhoQueCabe } from "./story";

// medida de mentira: cada caractere vale 10, para os testes não
// dependerem de fonte nem de navegador
const medir = (t) => t.length * 10;

describe("quebrarLinhas", () => {
  it("quebra quando a linha estoura a largura", () => {
    expect(quebrarLinhas("um dois tres quatro", medir, 100))
      .toEqual(["um dois", "tres", "quatro"]);
  });

  it("texto que cabe fica numa linha só", () => {
    expect(quebrarLinhas("cabe", medir, 100)).toEqual(["cabe"]);
  });

  // palavra maior que a largura não trava nem some: ocupa a linha dela
  it("palavra sozinha maior que a largura vira a própria linha", () => {
    expect(quebrarLinhas("supercalifragilistico", medir, 50))
      .toEqual(["supercalifragilistico"]);
  });

  it("espaço sobrando não vira linha vazia", () => {
    expect(quebrarLinhas("  um   dois  ", medir, 1000)).toEqual(["um dois"]);
  });

  it("texto vazio, nulo ou indefinido devolvem lista vazia", () => {
    expect(quebrarLinhas("", medir, 100)).toEqual([]);
    expect(quebrarLinhas(null, medir, 100)).toEqual([]);
    expect(quebrarLinhas(undefined, medir, 100)).toEqual([]);
  });
});

// O Wrapped tem até nove telas e num story cabem poucas. As que valem
// são as que têm número: "132 capítulos" diz mais num print do que
// "seu formato favorito".
describe("destaques: o que entra no cartão", () => {
  const comNum = (n) => ({ emoji: "📚", num: n, txt: "obras" });
  const semNum = (d) => ({ emoji: "✨", num: "", titulo: "Formato:", destaque: d });

  it("prioriza os que têm número", () => {
    const r = destaques([semNum("Mangá"), comNum(10), semNum("Anime"), comNum(20)], 2);
    expect(r.map((s) => s.num)).toEqual([10, 20]);
  });

  it("completa com os sem número quando faltam", () => {
    const r = destaques([comNum(10), semNum("Mangá")], 4);
    expect(r).toHaveLength(2);
    expect(r[1].destaque).toBe("Mangá");
  });

  it("respeita o limite", () => {
    expect(destaques([comNum(1), comNum(2), comNum(3), comNum(4), comNum(5)], 4)).toHaveLength(4);
  });

  it("lista vazia ou indefinida não estoura", () => {
    expect(destaques([], 4)).toEqual([]);
    expect(destaques(undefined, 4)).toEqual([]);
  });

  it("ignora buracos na lista", () => {
    expect(destaques([null, comNum(3), undefined], 4)).toHaveLength(1);
  });
});

// As telas do Wrapped têm dois formatos: umas trazem NÚMERO ("47 obras")
// e outras trazem um NOME ("Sua obra mais acompanhada: <título>").
// Tratar as duas igual fazia o título inteiro sair no tamanho de número
// — estourando as bordas da imagem — e ainda repetido logo abaixo.
describe("linhaGrande e legenda", () => {
  const comNumero = { emoji: "📚", num: 47, txt: "obras na sua estante" };
  const comNome = { emoji: "📖", num: "", titulo: "Sua obra mais acompanhada:", destaque: "Berserk" };

  it("com número: o número em cima, o texto embaixo", () => {
    expect(linhaGrande(comNumero)).toBe("47");
    expect(legenda(comNumero)).toBe("obras na sua estante");
  });

  it("sem número: o destaque sobe, e a legenda NÃO o repete", () => {
    expect(linhaGrande(comNome)).toBe("Berserk");
    expect(legenda(comNome)).toBe("Sua obra mais acompanhada");
  });

  it("com número e sem txt, a legenda junta rótulo e destaque", () => {
    expect(legenda({ num: 5, titulo: "Formato:", destaque: "Mangá" })).toBe("Formato: Mangá");
  });

  it("slide vazio ou ausente não estoura", () => {
    expect(linhaGrande({})).toBe("");
    expect(linhaGrande(null)).toBe("");
    expect(legenda({})).toBe("");
    expect(legenda(null)).toBe("");
  });
});

// Canvas não quebra nem encolhe texto sozinho: sem isto, "The Knight
// Only Lives Today" saía a 116px cortado pelas duas bordas da imagem.
describe("tamanhoQueCabe", () => {
  // largura de mentira: proporcional ao tamanho e ao número de letras
  const medirCom = (texto) => (t) => texto.length * t * 0.5;

  it("texto curto fica no tamanho máximo", () => {
    expect(tamanhoQueCabe("47", medirCom("47"), { max: 116, min: 40, largura: 960 })).toBe(116);
  });

  it("texto longo encolhe até caber", () => {
    const texto = "The Knight Only Lives Today";
    const tam = tamanhoQueCabe(texto, medirCom(texto), { max: 116, min: 40, largura: 960 });
    expect(tam).toBeLessThan(116);
    expect(texto.length * tam * 0.5).toBeLessThanOrEqual(960);
  });

  it("texto absurdo para no mínimo em vez de sumir", () => {
    const texto = "x".repeat(400);
    expect(tamanhoQueCabe(texto, medirCom(texto), { max: 116, min: 40, largura: 960 })).toBe(40);
  });

  it("texto vazio devolve o máximo, sem laço", () => {
    expect(tamanhoQueCabe("", () => 9999, { max: 116, min: 40, largura: 960 })).toBe(116);
  });
});
