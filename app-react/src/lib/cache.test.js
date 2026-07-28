import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { lerCache, gravarCache, limparCache } from "./cache";

describe("cache local", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.useRealTimers());

  it("guarda e devolve os dados", () => {
    gravarCache("obras", "u1", [{ id: "1", name: "A" }]);
    expect(lerCache("obras", "u1")).toEqual([{ id: "1", name: "A" }]);
  });

  it("sem nada guardado, devolve null", () => {
    expect(lerCache("obras", "u1")).toBeNull();
  });

  it("dados de uma conta não vazam para outra", () => {
    gravarCache("obras", "u1", [{ id: "1" }]);
    expect(lerCache("obras", "u2")).toBeNull();
  });

  it("tipos diferentes não se misturam", () => {
    gravarCache("obras", "u1", ["obra"]);
    gravarCache("social", "u1", ["social"]);
    expect(lerCache("obras", "u1")).toEqual(["obra"]);
    expect(lerCache("social", "u1")).toEqual(["social"]);
  });

  it("cache velho demais é descartado", () => {
    gravarCache("obras", "u1", [{ id: "1" }]);
    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + 8 * 86400000);   // 8 dias depois
    expect(lerCache("obras", "u1")).toBeNull();
  });

  it("limparCache apaga tudo", () => {
    gravarCache("obras", "u1", [1]);
    gravarCache("social", "u2", [2]);
    limparCache();
    expect(lerCache("obras", "u1")).toBeNull();
    expect(lerCache("social", "u2")).toBeNull();
  });

  it("limparCache não mexe no resto do armazenamento", () => {
    localStorage.setItem("meta:alvo", "30");
    localStorage.setItem("sync:fila", "[]");
    gravarCache("obras", "u1", [1]);
    limparCache();
    expect(localStorage.getItem("meta:alvo")).toBe("30");
    expect(localStorage.getItem("sync:fila")).toBe("[]");
  });

  it("dado corrompido não quebra a leitura", () => {
    localStorage.setItem("cache:obras:u1", "{isso não é json");
    expect(lerCache("obras", "u1")).toBeNull();
  });

  it("sem usuário, não lê nem grava", () => {
    gravarCache("obras", null, [1]);
    expect(lerCache("obras", null)).toBeNull();
  });
});

describe("cache da estante ignora obras não sincronizadas", () => {
  beforeEach(() => localStorage.clear());

  it("obra criada offline (id temporário) não vai para o cache", async () => {
    const { gravarObrasNoCache } = await import("./cache");
    gravarObrasNoCache("u1", [
      { id: "real-1", name: "Sincronizada" },
      { id: "tmp_123_abc", name: "Criada offline" },
    ]);
    const guardadas = lerCache("obras", "u1");
    expect(guardadas).toHaveLength(1);
    expect(guardadas[0].name).toBe("Sincronizada");
  });

  it("estante só com obras temporárias guarda lista vazia", async () => {
    const { gravarObrasNoCache } = await import("./cache");
    gravarObrasNoCache("u1", [{ id: "tmp_1", name: "X" }]);
    expect(lerCache("obras", "u1")).toEqual([]);
  });
});

