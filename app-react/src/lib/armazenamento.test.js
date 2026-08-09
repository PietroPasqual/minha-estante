import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { ler, escrever, remover, chaves, lerJson, escreverJson, _reiniciar } from "./armazenamento";
import { criarUiSlice } from "../store/uiSlice";

// ---------- o navegador pode negar o armazenamento ----------
// No Chrome, com "bloquear todos os cookies e dados de sites", quem lança
// não é o `setItem`: é o ACESSO à propriedade `window.localStorage`, com
// um `SecurityError`.
//
// Isso derrubava o app inteiro. O `criarUiSlice` lê seis chaves no corpo
// do objeto, e esse corpo roda quando o store é CRIADO, durante o import
// — antes de existir árvore de componentes, então nem o ErrorBoundary
// pegava. Medido: `SecurityError`, store não nasce, tela branca.

const real = Object.getOwnPropertyDescriptor(globalThis, "localStorage");

const negar = () =>
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw new DOMException("Access is denied for this document.", "SecurityError");
    },
  });

// O Safari antigo em navegação privada ENTREGAVA o objeto e recusava a
// gravação — por isso a sonda do `deposito()` grava de verdade em vez de
// só conferir se a propriedade existe.
const aceitarLeituraRecusarGravacao = () =>
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => null,
      setItem: () => {
        throw new DOMException("QuotaExceededError", "QuotaExceededError");
      },
      removeItem: () => {},
    },
  });

const devolver = () => {
  if (real) Object.defineProperty(globalThis, "localStorage", real);
};

beforeEach(() => {
  devolver();
  localStorage.clear();
  _reiniciar();
});
afterEach(() => {
  devolver();
  _reiniciar();
});

describe("com armazenamento disponível, nada muda", () => {
  it("grava e lê pelo localStorage de verdade", () => {
    escrever("k", "v");
    expect(localStorage.getItem("k")).toBe("v");
    expect(ler("k")).toBe("v");
  });

  it("chave que não existe devolve null", () => {
    expect(ler("nunca-gravada")).toBe(null);
  });

  it("remover apaga dos dois lados", () => {
    escrever("k", "v");
    remover("k");
    expect(localStorage.getItem("k")).toBe(null);
    expect(ler("k")).toBe(null);
  });

  it("escrever diz que persistiu", () => {
    expect(escrever("k", "v")).toBe(true);
  });
});

describe("com o acesso negado, o app segue de pé", () => {
  it("o store nasce com os padrões", () => {
    negar();
    const estado = criarUiSlice(
      () => {},
      () => ({})
    );
    expect(estado.aba).toBe("todos");
    expect(estado.ordem).toBe("recent");
    expect(estado.viewMode).toBe("lista");
    // primeira visita: sem a chave gravada, o guia se abre — que é o
    // comportamento certo para quem chega sem histórico nenhum
    expect(estado.guiaAberto).toBe(true);
  });

  it("ler não lança", () => {
    negar();
    expect(() => ler("k")).not.toThrow();
    expect(ler("k")).toBe(null);
  });

  // ---------- por que memória, e não só engolir ----------
  // Devolver `null` em tudo faria a pessoa perder a aba, a ordenação e o
  // tema A CADA TOQUE: a gravação falha, a leitura seguinte não acha
  // nada, e a tela volta ao padrão sozinha. Com o espelho em memória, a
  // sessão inteira se comporta normal; some só entre uma visita e outra.
  it("o que foi escrito na sessão continua legível", () => {
    negar();
    escrever("estante:tab", "lendo");
    expect(ler("estante:tab")).toBe("lendo");
    remover("estante:tab");
    expect(ler("estante:tab")).toBe(null);
  });

  it("escrever avisa que NÃO persistiu", () => {
    negar();
    expect(escrever("k", "v")).toBe(false);
  });

  it("chaves() devolve o que há em memória", () => {
    negar();
    escrever("a", "1");
    escrever("b", "2");
    expect(chaves().sort()).toEqual(["a", "b"]);
  });
});

// O caso do Safari antigo: o objeto existe, o `setItem` recusa. Conferir
// só `typeof localStorage` teria dado "disponível" e cada gravação
// lançaria.
describe("depósito que aceita ler e recusa gravar", () => {
  it("cai para a memória em vez de lançar", () => {
    aceitarLeituraRecusarGravacao();
    expect(() => escrever("k", "v")).not.toThrow();
    expect(escrever("k", "v")).toBe(false);
    expect(ler("k")).toBe("v");
  });
});

// ---------- e se for revogado NO MEIO ----------
// O depósito é descoberto uma vez e guardado (cada acesso negado custa
// uma exceção, e isto roda em caminho de digitação). Mas a permissão de
// cookies pode mudar com a aba aberta — e aí a sonda já disse "pode" e o
// `getItem` seguinte lança.
//
// Um mutante que apagava o `try` do `ler` sobrevivia a todos os testes
// acima, porque neles o depósito já era negado desde o começo e a
// leitura nem chegava no `getItem`.
describe("depósito revogado no meio da sessão", () => {
  // Duas tentativas antes desta não pegavam o defeito, e vale registrar
  // por quê:
  //
  //  1. trocar `globalThis.localStorage` por outro objeto não alcança a
  //     referência que o depósito já guardou;
  //  2. adulterar `localStorage.getItem` do jsdom também não: ele
  //     implementa Storage com Proxy, então atribuir ali GRAVA uma chave
  //     chamada "getItem" em vez de trocar o método.
  //
  // Com as duas, os mutantes deste bloco sobreviviam — a exceção nunca
  // chegava a acontecer. O que funciona é o depósito ser um objeto nosso
  // desde o começo, que a gente vira contra si depois.
  const revogarDepoisDeGravar = () => {
    const dados = new Map();
    const falso = {
      getItem: (k) => (dados.has(k) ? dados.get(k) : null),
      setItem: (k, v) => dados.set(k, v),
      removeItem: (k) => dados.delete(k),
    };
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: falso });
    escrever("estante:tab", "lendo"); // sonda passa, valor vai para os dois
    falso.getItem = () => {
      throw new DOMException("Access is denied.", "SecurityError");
    };
  };

  it("ler não lança", () => {
    revogarDepoisDeGravar();
    expect(() => ler("estante:tab")).not.toThrow();
  });

  // Devolver `null` aqui faria a aba escolhida sumir no meio do uso.
  it("e devolve o que a sessão já sabia", () => {
    revogarDepoisDeGravar();
    expect(ler("estante:tab")).toBe("lendo");
  });
});

describe("JSON estragado não derruba quem lê", () => {
  it("valor truncado devolve o padrão", () => {
    localStorage.setItem("j", '{"a":1,');
    expect(lerJson("j", { vazio: true })).toEqual({ vazio: true });
  });

  it("chave ausente devolve o padrão", () => {
    expect(lerJson("nunca", [])).toEqual([]);
  });

  // `JSON.parse("null")` devolve null, e quem espera `[]` ou `{}` quebra
  // no `.length` ou no `Object.keys` logo depois.
  it("o literal null também devolve o padrão", () => {
    localStorage.setItem("j", "null");
    expect(lerJson("j", [])).toEqual([]);
  });

  it("ida e volta preserva o valor", () => {
    escreverJson("j", { a: [1, 2], b: "x" });
    expect(lerJson("j", null)).toEqual({ a: [1, 2], b: "x" });
  });
});
