import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { lerBusca, guardarBusca, limparBuscas, comCache } from "./buscaCacheService";
import { VALIDADE, MAXIMO } from "../lib/buscaCache";

const SUG = [{ id: "1", titulo: "Solo Leveling", total: 179 }];

beforeEach(() => {
  localStorage.clear();
  vi.useRealTimers();
});
afterEach(() => vi.useRealTimers());

describe("guardar e ler", () => {
  it("o que entrou sai", () => {
    guardarBusca("Solo Leveling", "manga", 5, SUG);
    expect(lerBusca("Solo Leveling", "manga", 5)).toEqual(SUG);
  });

  it("o mesmo termo escrito de outro jeito acha", () => {
    guardarBusca("Solo Leveling", "manga", 5, SUG);
    expect(lerBusca("  solo  leveling!  ", "manga", 5)).toEqual(SUG);
  });

  it("tipo diferente não acha", () => {
    guardarBusca("Berserk", "manga", 5, SUG);
    expect(lerBusca("Berserk", "anime", 5)).toBeUndefined();
  });

  it("limite diferente não acha", () => {
    guardarBusca("Berserk", "manga", 5, SUG);
    expect(lerBusca("Berserk", "manga", 20)).toBeUndefined();
  });

  it("nada guardado devolve undefined", () => {
    expect(lerBusca("Berserk", "manga", 5)).toBeUndefined();
  });

  it("termo curto demais não entra", () => {
    guardarBusca("so", "manga", 5, SUG);
    expect(lerBusca("so", "manga", 5)).toBeUndefined();
  });

  it("limpar esvazia", () => {
    guardarBusca("Berserk", "manga", 5, SUG);
    limparBuscas();
    expect(lerBusca("Berserk", "manga", 5)).toBeUndefined();
  });

  it("armazenamento corrompido não quebra a leitura", () => {
    localStorage.setItem("cache:buscas", "{isto não é json");
    expect(lerBusca("Berserk", "manga", 5)).toBeUndefined();
    guardarBusca("Berserk", "manga", 5, SUG);
    expect(lerBusca("Berserk", "manga", 5)).toEqual(SUG);
  });

  // O `limparCache` do lib/cache.js varre tudo que começa com `cache:` e
  // roda na saída da conta. Sem o prefixo, o que a pessoa procurou
  // ficaria no aparelho depois de ela sair.
  it("a chave fica sob o prefixo que a saída da conta varre", () => {
    guardarBusca("Berserk", "manga", 5, SUG);
    expect(Object.keys(localStorage).some((k) => k.startsWith("cache:"))).toBe(true);
  });
});

// A parte que importa deste arquivo: `buscarCapitulos` devolve `null`
// quando não acha E quando a rede falha; o `[]` das sugestões sai tanto
// de "não existe" quanto do catch. Guardar isso é gravar uma falha de
// rede por 24 horas.
describe("resultado vazio nunca entra", () => {
  it("null não entra", () => {
    guardarBusca("Berserk", "manga", 0, null);
    expect(lerBusca("Berserk", "manga", 0)).toBeUndefined();
  });

  it("lista vazia não entra", () => {
    guardarBusca("Berserk", "manga", 5, []);
    expect(lerBusca("Berserk", "manga", 5)).toBeUndefined();
  });

  it("undefined não entra", () => {
    guardarBusca("Berserk", "manga", 5, undefined);
    expect(lerBusca("Berserk", "manga", 5)).toBeUndefined();
  });

  it("objeto de resultado entra", () => {
    guardarBusca("Berserk", "manga", 0, { titulo: "Berserk", total: 374 });
    expect(lerBusca("Berserk", "manga", 0)).toEqual({ titulo: "Berserk", total: 374 });
  });

  // O caso concreto: a rede cai, a busca devolve null, e a próxima
  // tentativa TEM de ir à rede de novo.
  it("falha de rede não gruda: a busca seguinte tenta outra vez", async () => {
    const buscar = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ titulo: "Berserk", total: 374 });

    expect(await comCache("Berserk", "manga", 0, buscar)).toBe(null);
    expect(await comCache("Berserk", "manga", 0, buscar)).toEqual({
      titulo: "Berserk",
      total: 374,
    });
    expect(buscar).toHaveBeenCalledTimes(2);
  });
});

describe("a validade", () => {
  it("dentro de 24h, serve do cache", async () => {
    vi.useFakeTimers();
    const buscar = vi.fn(async () => SUG);
    await comCache("Berserk", "manga", 5, buscar);

    vi.advanceTimersByTime(VALIDADE - 1000);
    await comCache("Berserk", "manga", 5, buscar);
    expect(buscar).toHaveBeenCalledTimes(1);
  });

  it("passou de 24h, vai à rede de novo", async () => {
    vi.useFakeTimers();
    const buscar = vi.fn(async () => SUG);
    await comCache("Berserk", "manga", 5, buscar);

    vi.advanceTimersByTime(VALIDADE + 1000);
    await comCache("Berserk", "manga", 5, buscar);
    expect(buscar).toHaveBeenCalledTimes(2);
  });
});

describe("a porta única", () => {
  it("acha no cache: não vai à rede", async () => {
    guardarBusca("Berserk", "manga", 5, SUG);
    const buscar = vi.fn(async () => []);

    expect(await comCache("Berserk", "manga", 5, buscar)).toEqual(SUG);
    expect(buscar).not.toHaveBeenCalled();
  });

  it("não acha: vai à rede e guarda", async () => {
    const buscar = vi.fn(async () => SUG);
    expect(await comCache("Berserk", "manga", 5, buscar)).toEqual(SUG);
    expect(buscar).toHaveBeenCalledTimes(1);

    await comCache("Berserk", "manga", 5, buscar);
    expect(buscar).toHaveBeenCalledTimes(1);
  });

  // O termo curto nunca chega no cache, mas TEM de chegar na rede: quem
  // decide o que fazer com duas letras é a função de busca, não daqui.
  it("termo curto passa direto para a rede, toda vez", async () => {
    const buscar = vi.fn(async () => SUG);
    await comCache("so", "manga", 5, buscar);
    await comCache("so", "manga", 5, buscar);
    expect(buscar).toHaveBeenCalledTimes(2);
  });
});

describe("o teto de entradas", () => {
  it("passa do teto e as mais velhas caem", () => {
    for (let i = 0; i < MAXIMO + 5; i++) guardarBusca(`obra numero ${i}`, "manga", 5, SUG);

    const mapa = JSON.parse(localStorage.getItem("cache:buscas"));
    expect(Object.keys(mapa)).toHaveLength(MAXIMO);
    // as cinco primeiras foram embora, a última continua
    expect(lerBusca("obra numero 0", "manga", 5)).toBeUndefined();
    expect(lerBusca(`obra numero ${MAXIMO + 4}`, "manga", 5)).toEqual(SUG);
  });
});
