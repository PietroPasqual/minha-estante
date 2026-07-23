import { describe, it, expect } from "vitest";
import { fmtChap, tipoDe, statusLabel, tempoRel, limparNick, TIPOS } from "./helpers";

// ---------- Testes dos helpers ----------
// Funções puras (mesma entrada = mesma saída) são as mais fáceis de testar.
// Rode com: npm run test

describe("fmtChap", () => {
  it("formata número normal", () => {
    expect(fmtChap(7)).toBe("7");
  });
  it("remove decimais desnecessários", () => {
    expect(fmtChap(7.0)).toBe("7");
  });
  it("trata null como 0", () => {
    expect(fmtChap(null)).toBe("0");
    expect(fmtChap(undefined)).toBe("0");
  });
});

describe("tipoDe", () => {
  it("retorna o tipo correto", () => {
    expect(tipoDe({ tipo: "anime" })).toBe(TIPOS.anime);
  });
  it("cai em mangá quando o tipo é inválido", () => {
    expect(tipoDe({ tipo: "inexistente" })).toBe(TIPOS.manga);
    expect(tipoDe({})).toBe(TIPOS.manga);
  });
});

describe("statusLabel", () => {
  it("usa o verbo do tipo para 'lendo'", () => {
    // anime usa "Vendo", mangá usa "Lendo"
    expect(statusLabel({ tipo: "anime" }, "lendo")).toBe("Vendo");
    expect(statusLabel({ tipo: "manga" }, "lendo")).toBe("Lendo");
  });
  it("usa o label padrão para outros status", () => {
    expect(statusLabel({ tipo: "manga" }, "finalizado")).toBe("Finalizado");
  });
});

describe("tempoRel", () => {
  it("retorna 'agora' para tempo recente", () => {
    expect(tempoRel(new Date().toISOString())).toBe("agora");
  });
  it("retorna string vazia para valor nulo", () => {
    expect(tempoRel(null)).toBe("");
  });
  it("formata horas", () => {
    const duasHorasAtras = new Date(Date.now() - 2 * 3600 * 1000).toISOString();
    expect(tempoRel(duasHorasAtras)).toBe("há 2h");
  });
});

describe("limparNick", () => {
  it("tira acentos, espaços e maiúsculas", () => {
    expect(limparNick("Pietro Pasqual")).toBe("pietropasqual");
    expect(limparNick("João_Leitor")).toBe("joao_leitor");
  });
  it("descarta símbolos", () => {
    expect(limparNick("@pietro!#")).toBe("pietro");
  });
  it("limita a 20 caracteres", () => {
    expect(limparNick("a".repeat(30))).toHaveLength(20);
  });
});
