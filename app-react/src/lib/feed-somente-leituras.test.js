import { describe, it, expect } from "vitest";
import { agruparFeed, somenteLeituras, TIPOS_DO_FEED, fraseDoFeed } from "./feed";

// ---------- "somente o que cada um viu ou tá vendo" ----------
// A frase é do dono, e esta é a peça que a cumpre. O que ela guarda não
// é a lista em si — é a promessa que a lista faz: nada que seja um POST
// entra no feed, por caminho nenhum.
//
// Há um segundo filtro, no `paginaDoFeed` (services/feedService.js), que
// pede ao banco só estes tipos. Os dois existem de propósito: aquele é
// economia (a página não vem cheia de linha que seria jogada fora) e
// este é a tranca — uma lista vinda de cache, de um teste ou de um
// serviço novo não tem como contrabandear um post para dentro da tela.

const ev = (tipo, extra = {}) => ({
  id: `e-${tipo}`,
  user_id: "u1",
  tipo,
  obra_id: "o1",
  obras: { id: "o1", name: "Berserk", tipo: "manga" },
  dados: {},
  created_at: "2026-09-10T12:00:00.000Z",
  ...extra,
});

describe("o que passa", () => {
  it("iniciou, releu e finalizou — e são exatamente esses", () => {
    expect(TIPOS_DO_FEED).toEqual(["iniciou", "releu", "finalizou"]);
  });

  it.each(TIPOS_DO_FEED)("%s passa", (tipo) => {
    expect(somenteLeituras([ev(tipo)])).toHaveLength(1);
  });
});

describe("o que não passa", () => {
  // Cada um destes é uma decisão registrada no cabeçalho do
  // `TIPOS_DO_FEED`. O teste existe para que tirar um deles de lá seja
  // uma escolha, e não um descuido.
  it.each([
    ["postou", "texto livre — é o post em pessoa"],
    ["repostou", "empresta a linha do tempo para um post alheio"],
    ["listou", "é sobre uma coleção, não sobre o que se viu"],
    ["avaliou", "juízo sobre a obra, não o ato de vê-la"],
    ["resenhou", "um texto — post com outro nome"],
    ["favoritou", "fala de gosto"],
    ["adicionou", "é a fila, não a leitura"],
  ])("%s fica de fora (%s)", (tipo) => {
    expect(somenteLeituras([ev(tipo)])).toEqual([]);
  });

  // Tipo que o banco aceita e esta versão do app não conhece
  // (`conquistou`). A lista é FECHADA: o desconhecido fica de fora, e
  // não "passa até alguém proibir".
  it("um tipo que esta versão não conhece fica de fora", () => {
    expect(somenteLeituras([ev("conquistou")])).toEqual([]);
  });
});

describe("a entrada podre não derruba nada", () => {
  it("nulo, indefinido e lista que não é lista", () => {
    expect(somenteLeituras(null)).toEqual([]);
    expect(somenteLeituras(undefined)).toEqual([]);
    expect(somenteLeituras("nada disso")).toEqual([]);
    expect(somenteLeituras([null, undefined, {}])).toEqual([]);
  });
});

describe("misturado com o resto, a ordem sobrevive", () => {
  it("as leituras saem na mesma ordem em que entraram", () => {
    const pagina = [
      ev("postou", { id: "p1" }),
      ev("finalizou", { id: "f1" }),
      ev("adicionou", { id: "a1" }),
      ev("iniciou", { id: "i1" }),
    ];
    expect(somenteLeituras(pagina).map((e) => e.id)).toEqual(["f1", "i1"]);
  });

  // ---------- e por que ele NÃO mora dentro do agruparFeed ----------
  // Agrupar é sobre volume e sobre datas; escolher o que o feed mostra é
  // decisão de produto. Juntar as duas na mesma função faria uma mudar a
  // outra sem querer — e o `agruparFeed` é usado com qualquer lista de
  // eventos, não só com a do feed.
  it("o agruparFeed continua agrupando o que receber", () => {
    const lote = [ev("adicionou", { id: "a1" }), ev("adicionou", { id: "a2" })];
    expect(agruparFeed(lote)).toHaveLength(1);
    expect(agruparFeed(somenteLeituras(lote))).toEqual([]);
  });

  it("uma página só de post vira feed vazio, e não uma tela quebrada", () => {
    const so = [ev("postou", { id: "p1" }), ev("repostou", { id: "r1", obra_id: null })];
    expect(agruparFeed(somenteLeituras(so))).toEqual([]);
  });
});

describe("as frases dos três continuam valendo", () => {
  // O `fraseDoFeed` conhece tipos que o feed não mostra mais. Isso é de
  // propósito — ele é do lib, e o histórico e a tela de comentários
  // continuam existindo —, mas os três que ficaram têm de continuar
  // dizendo frase de gente.
  it.each([
    ["iniciou", "começou a ler"],
    ["finalizou", "terminou"],
  ])("%s diz %s", (tipo, esperado) => {
    const [l] = agruparFeed(somenteLeituras([ev(tipo)]));
    expect(fraseDoFeed(l, { infinitivo: "ler" }).acao).toBe(esperado);
    expect(fraseDoFeed(l, { infinitivo: "ler" }).comObra).toBe(true);
  });

  it("releu diz de que leitura se trata", () => {
    const [l] = agruparFeed(somenteLeituras([ev("releu", { dados: { n: 3 } })]));
    expect(fraseDoFeed(l, { reNome: "leitura" }).acao).toBe("começou a 3ª leitura de");
  });
});
