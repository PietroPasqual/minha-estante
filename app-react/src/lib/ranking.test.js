import { describe, it, expect } from "vitest";
import { montarRanking, posicaoDe } from "./ranking";

const obra = (chapter, p = {}) => ({
  chapter, status: "lendo", updated_at: new Date().toISOString(), ...p,
});

describe("ranking entre amigos", () => {
  const nomes = { a: { nome: "Ana" }, b: { nome: "Bruno" } };

  it("ordena por capítulos acumulados", () => {
    const r = montarRanking(
      { a: [obra(100)], b: [obra(500)], eu: [obra(300)] },
      nomes, "eu"
    );
    expect(r.map((l) => l.nome)).toEqual(["Bruno", "Você", "Ana"]);
  });

  it("marca quem sou eu", () => {
    const r = montarRanking({ eu: [obra(10)] }, nomes, "eu");
    expect(r[0].eu).toBe(true);
    expect(r[0].nome).toBe("Você");
  });

  it("soma os capítulos de todas as obras", () => {
    const r = montarRanking({ a: [obra(10), obra(20), obra(5)] }, nomes, "eu");
    expect(r[0].caps).toBe(35);
    expect(r[0].obras).toBe(3);
  });

  it("conta finalizadas", () => {
    const r = montarRanking(
      { a: [obra(10, { status: "finalizado" }), obra(5)] }, nomes, "eu"
    );
    expect(r[0].finalizadas).toBe(1);
  });

  it("conta obras mexidas na última semana", () => {
    const antigo = new Date(Date.now() - 30 * 86400000).toISOString();
    const r = montarRanking(
      { a: [obra(10), obra(5, { updated_at: antigo })] }, nomes, "eu"
    );
    expect(r[0].ativas).toBe(1);
  });

  it("quem não tem nome vira 'Leitor'", () => {
    const r = montarRanking({ zzz: [obra(1)] }, {}, "eu");
    expect(r[0].nome).toBe("Leitor");
  });

  it("posição começa em 1", () => {
    const r = montarRanking({ a: [obra(100)], b: [obra(50)] }, nomes, "eu");
    expect(posicaoDe(r, "a")).toBe(1);
    expect(posicaoDe(r, "b")).toBe(2);
  });
});
