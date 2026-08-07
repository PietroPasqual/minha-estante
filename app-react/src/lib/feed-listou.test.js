import { describe, it, expect } from "vitest";
import { agruparFeed, fraseDoFeed, eventoDeLista, temMais, cursorDe, TIPOS_PADRAO } from "./feed";

let n = 0;
const ev = (p = {}) => ({
  id: `e${++n}`,
  user_id: "u1",
  tipo: "adicionou",
  obra_id: "o1",
  obras: { id: "o1", name: "Berserk", tipo: "manga", cover_url: null },
  dados: {},
  created_at: "2026-08-06T12:00:00.000Z",
  ...p,
});

// Como o banco devolve um `listou`: sem obra, com coleção.
const listou = (nome = "Berserk", p = {}) =>
  ev({ tipo: "listou", obra_id: null, obras: null, colecao: nome, ...p });

describe("o evento de publicar uma lista", () => {
  it("nasce sem obra e com o nome da coleção", () => {
    expect(eventoDeLista("Berserk")).toEqual([
      { tipo: "listou", obra_id: null, colecao: "Berserk", dados: {} },
    ]);
  });

  it("sem nome não nasce evento nenhum", () => {
    expect(eventoDeLista("")).toEqual([]);
    expect(eventoDeLista(null)).toEqual([]);
    expect(eventoDeLista(undefined)).toEqual([]);
  });

  // O CHECK do banco é (tipo = 'listou') = (colecao is not null): um
  // evento sem coleção seria recusado no insert.
  it("o evento sempre leva coleção", () => {
    expect(eventoDeLista("A")[0].colecao).toBe("A");
  });

  // Publicar a lista e ANUNCIAR que publicou são decisões diferentes.
  it("não está no padrão: é opt-in, como todos fora de iniciar/terminar", () => {
    expect(TIPOS_PADRAO).not.toContain("listou");
  });
});

describe("a frase do listou", () => {
  it("diz qual lista foi", () => {
    const [l] = agruparFeed([listou("Clássicos dos anos 90")]);
    expect(fraseDoFeed(l, {})).toEqual({
      acao: "publicou a lista Clássicos dos anos 90",
      comObra: false,
    });
  });

  // `comObra: false` porque o assunto é a coleção. Com true, a tela
  // tentaria colar o nome de uma obra que não existe nesse evento.
  it("nunca pede o nome de uma obra", () => {
    const [l] = agruparFeed([listou()]);
    expect(fraseDoFeed(l, {}).comObra).toBe(false);
  });

  it("sem o nome da coleção, ainda vira frase — não 'mexeu em'", () => {
    const [l] = agruparFeed([listou(null, { colecao: null })]);
    expect(fraseDoFeed(l, {}).acao).toBe("publicou uma lista");
  });

  // Dois `listou` seguidos são duas listas diferentes; juntá-los daria
  // "publicou 2 obras", que é falso duas vezes.
  it("não se agrupa com outro listou", () => {
    const linhas = agruparFeed([listou("A"), listou("B")]);
    expect(linhas).toHaveLength(2);
    expect(linhas.map((l) => fraseDoFeed(l, {}).acao)).toEqual([
      "publicou a lista A",
      "publicou a lista B",
    ]);
  });
});

// Isto era o `obras!inner` da consulta. Ele teve de sair porque
// descartava todo evento de `obra_id` nulo — e o `listou` é um.
describe("a obra que a RLS escondeu", () => {
  it("evento com obra escondida não vira linha", () => {
    expect(agruparFeed([ev({ obras: null })])).toEqual([]);
  });

  it("evento SEM obra passa: não há o que esconder", () => {
    const linhas = agruparFeed([listou()]);
    expect(linhas).toHaveLength(1);
    expect(linhas[0].tipo).toBe("listou");
  });

  it("evento com obra visível passa, como sempre", () => {
    expect(agruparFeed([ev()])).toHaveLength(1);
  });

  it("na mesma página, some só o escondido", () => {
    const linhas = agruparFeed([ev({ obras: null }), listou("A"), ev()]);
    expect(linhas.map((l) => l.tipo)).toEqual(["listou", "adicionou"]);
  });

  // A regra mora no agrupamento e NÃO na consulta: filtrar antes faria a
  // página voltar mais curta que o limite, e a paginação lê a página
  // crua. Estes dois testes são o que segura essa separação.
  it("o cursor sai da página crua, incluindo o evento escondido", () => {
    const escondido = ev({ obras: null, id: "ultimo" });
    const pagina = [ev(), escondido];
    expect(cursorDe(pagina).id).toBe("ultimo");
    expect(agruparFeed(pagina)).toHaveLength(1);
  });

  it("página cheia de escondidos ainda pede a próxima", () => {
    const pagina = Array.from({ length: 20 }, () => ev({ obras: null }));
    expect(temMais(pagina, 20)).toBe(true);
    expect(agruparFeed(pagina)).toEqual([]);
  });
});
