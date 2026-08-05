import { describe, it, expect } from "vitest";
import { fmtChap, tipoDe, statusLabel, tempoRel, limparNick, TIPOS, STATUS, ABAS, VAZIO, ATIVIDADE, atividadeDe } from "./helpers";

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

// ---------- O status "Em pausa" ----------
// Parei por ora, pretendo voltar. Diferente de arquivada (desisti, e é
// a tag `_arquivada`) e de finalizado (acabei).
describe("em_pausa", () => {
  it("é um dos quatro status, com o rótulo certo", () => {
    expect(Object.keys(STATUS)).toEqual(["lendo", "comecar", "em_pausa", "finalizado"]);
    expect(STATUS.em_pausa.label).toBe("Em pausa");
  });

  // `obras.pub_status` já usa 'pausada' para dizer que a OBRA está em
  // hiato no mundo. Se os dois se chamassem igual, alguém leria a
  // coluna errada.
  it("não se chama 'pausada', que é do pub_status", () => {
    expect(STATUS.pausada).toBeUndefined();
    expect(Object.keys(STATUS)).not.toContain("pausada");
  });

  it("tem aba própria, entre Começar e Finalizados", () => {
    const ids = ABAS.map((a) => a.id);
    expect(ids).toEqual(["todos", "lendo", "comecar", "em_pausa", "finalizado", "favoritos"]);
  });

  // Sem isto a aba vazia mostraria "undefined" na tela.
  it("tem texto de aba vazia", () => {
    expect(VAZIO.em_pausa).toHaveLength(3);
    expect(VAZIO.em_pausa[0]).toBe("Nada em pausa.");
  });

  // "Lendo" vira "Vendo" em série e anime; "Em pausa" serve para todos.
  it("o rótulo é o mesmo em qualquer tipo de mídia", () => {
    expect(statusLabel({ tipo: "manga" }, "em_pausa")).toBe("Em pausa");
    expect(statusLabel({ tipo: "anime" }, "em_pausa")).toBe("Em pausa");
    expect(statusLabel({ tipo: "filme" }, "em_pausa")).toBe("Em pausa");
  });
});

// A frase da atividade e do chat era um ternário escrito duas vezes, em
// componentes diferentes: `finalizado ? "finalizou" : "está lendo"`.
// Com três status já mentia — obra na FILA aparecia como "está lendo".
describe("atividadeDe: o que o amigo está fazendo com a obra", () => {
  it("cada status tem seu verbo", () => {
    expect(atividadeDe("lendo").verbo).toBe("está lendo");
    expect(atividadeDe("comecar").verbo).toBe("quer começar");
    expect(atividadeDe("em_pausa").verbo).toBe("pausou");
    expect(atividadeDe("finalizado").verbo).toBe("finalizou");
  });

  it("cada status tem seu emoji, e eles não se repetem", () => {
    const emojis = Object.keys(STATUS).map((k) => atividadeDe(k).emoji);
    expect(new Set(emojis).size).toBe(emojis.length);
  });

  it("todo status conhecido tem entrada — nenhum cai no padrão sem querer", () => {
    for (const k of Object.keys(STATUS)) {
      expect(ATIVIDADE[k], `faltou ${k}`).toBeTruthy();
    }
  });

  it("status estranho cai em 'está lendo', como a tela fazia antes", () => {
    expect(atividadeDe("sei_la").verbo).toBe("está lendo");
    expect(atividadeDe(null).verbo).toBe("está lendo");
    expect(atividadeDe(undefined).emoji).toBe("📖");
  });
});
