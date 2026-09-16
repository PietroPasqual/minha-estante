import { describe, it, expect } from "vitest";
import { destaquesVisiveis, LIMITE_DESTAQUES } from "./destaques";
import { TAG_ARQUIVO } from "./arquivo";

// ---------- a vitrine é uma ESCOLHA, não uma sugestão ----------
// Tudo neste arquivo gira em volta disso: o que a pessoa escolheu
// aparece na ordem em que ela escolheu, e o que deixou de valer some sem
// ser substituído por nada.

const obra = (id, extra = {}) => ({ id, name: `Obra ${id}`, favorite: true, tags: [], ...extra });

describe("a ordem é a que a pessoa escolheu", () => {
  it("não é a ordem da estante", () => {
    const estante = [obra("a"), obra("b"), obra("c")];
    expect(destaquesVisiveis(["c", "a", "b"], estante).map((o) => o.id)).toEqual(["c", "a", "b"]);
  });

  it("uma obra que sumiu não desarruma as outras", () => {
    const estante = [obra("a"), obra("c")];
    expect(destaquesVisiveis(["a", "b", "c"], estante).map((o) => o.id)).toEqual(["a", "c"]);
  });
});

describe("o limite de quatro", () => {
  it("corta o que passar, mesmo vindo do banco", () => {
    const ids = ["a", "b", "c", "d", "e", "f"];
    const estante = ids.map((id) => obra(id));
    const saida = destaquesVisiveis(ids, estante);
    expect(saida).toHaveLength(LIMITE_DESTAQUES);
    expect(saida.map((o) => o.id)).toEqual(["a", "b", "c", "d"]);
  });
});

// ---------- os quatro jeitos de uma obra deixar de valer ----------
// Apagada, desfavoritada, arquivada e invisível para quem está olhando.
// Os dois primeiros e o terceiro dão para distinguir daqui; o quarto
// chega como ausência na lista, exatamente igual ao primeiro — e é por
// isso que a função não tenta separá-los.
describe("o que deixou de valer some em silêncio", () => {
  it("obra apagada", () => {
    expect(destaquesVisiveis(["a", "b"], [obra("b")]).map((o) => o.id)).toEqual(["b"]);
  });

  it("obra desfavoritada", () => {
    const estante = [obra("a", { favorite: false }), obra("b")];
    expect(destaquesVisiveis(["a", "b"], estante).map((o) => o.id)).toEqual(["b"]);
  });

  it("obra arquivada", () => {
    const estante = [obra("a", { tags: [TAG_ARQUIVO] }), obra("b")];
    expect(destaquesVisiveis(["a", "b"], estante).map((o) => o.id)).toEqual(["b"]);
  });

  // O caso do visitante: a `estante_do_perfil` já não devolveu a obra,
  // então ela nem chega aqui. A vitrine não pode ser uma porta lateral
  // para o que a visibilidade fechou.
  it("obra que o visitante não pode ver", () => {
    const oQueOVisitanteRecebeu = [obra("b")];
    expect(destaquesVisiveis(["a", "b"], oQueOVisitanteRecebeu).map((o) => o.id)).toEqual(["b"]);
  });

  it("todas inválidas devolvem vitrine vazia, e não um buraco", () => {
    expect(destaquesVisiveis(["a", "b"], [])).toEqual([]);
  });
});

describe("sem escolha nenhuma", () => {
  // Nunca preenche sozinha: o bloco some, e é o `DestaquesCard` que
  // decide não desenhar nada.
  it.each([
    ["nulo", null],
    ["indefinido", undefined],
    ["lista vazia", []],
  ])("%s devolve vazio", (_, ids) => {
    expect(destaquesVisiveis(ids, [obra("a"), obra("b")])).toEqual([]);
  });

  it("estante ainda não carregada não estoura", () => {
    expect(destaquesVisiveis(["a"], null)).toEqual([]);
  });
});
