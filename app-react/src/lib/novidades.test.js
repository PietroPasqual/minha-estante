import { describe, it, expect, beforeEach } from "vitest";
import { novidadesDe, marcarComoVisto, aplicarConferida, limparNovidade, lerConhecidos } from "./novidades";

const obra = (id, last) => ({ id, name: "Obra " + id, chapter: 5, last_chapter: last });

describe("novidades de capítulo", () => {
  beforeEach(() => localStorage.clear());

  it("obra nunca conferida não mostra novidade", () => {
    expect(novidadesDe([obra("1", 50)])).toEqual({});
  });

  it("depois de marcar como visto, não há novidade", () => {
    const obras = [obra("1", 50)];
    marcarComoVisto(obras);
    expect(novidadesDe(obras)).toEqual({});
  });

  it("detecta capítulos novos desde a última conferida", () => {
    marcarComoVisto([obra("1", 50)]);
    expect(novidadesDe([obra("1", 53)])).toEqual({ "1": 3 });
  });

  it("obra sem capítulo final é ignorada", () => {
    marcarComoVisto([obra("1", null)]);
    expect(novidadesDe([obra("1", null)])).toEqual({});
  });

  it("aplicarConferida devolve novidades e o que atualizar no banco", () => {
    const obras = [obra("1", 50), obra("2", 20)];
    marcarComoVisto(obras);
    const r = aplicarConferida(obras, { "1": { total: 55 }, "2": { total: 20 } });
    expect(r.novidades).toEqual({ "1": 5 });
    expect(r.atualizar).toEqual([{ id: "1", last_chapter: 55 }]);
  });

  it("aplicarConferida guarda o novo total como conhecido", () => {
    const obras = [obra("1", 50)];
    marcarComoVisto(obras);
    aplicarConferida(obras, { "1": { total: 55 } });
    expect(lerConhecidos()["1"]).toBe(55);
    // conferir de novo com o mesmo valor não gera novidade
    expect(novidadesDe([obra("1", 55)])).toEqual({});
  });

  it("limparNovidade zera o aviso daquela obra", () => {
    marcarComoVisto([obra("1", 50)]);
    expect(novidadesDe([obra("1", 60)])).toEqual({ "1": 10 });
    limparNovidade("1", 60);
    expect(novidadesDe([obra("1", 60)])).toEqual({});
  });

  it("resultado sem total é ignorado", () => {
    marcarComoVisto([obra("1", 50)]);
    const r = aplicarConferida([obra("1", 50)], { "1": { total: 0 } });
    expect(r.novidades).toEqual({});
  });

  // O número que volta da API é o maior capítulo que AQUELA fonte tem —
  // um piso, não um teto. O MangaDex é hospedagem de scan: uma obra que
  // já está no 112 no site onde a pessoa lê fica no 76 lá, porque
  // ninguém subiu o resto. Rebaixar apagaria a correção feita à mão.
  it("NÃO rebaixa um total maior do que o app já tem", () => {
    const r = aplicarConferida([obra("1", 112)], { "1": { total: 76 } });
    expect(r.atualizar).toEqual([]);
    expect(r.novidades).toEqual({});
  });

  it("mesmo sem mexer no total, ainda corrige a situação da publicação", () => {
    const o = { ...obra("1", 112), pub_status: "lancamento" };
    const r = aplicarConferida([o], { "1": { total: 76, pub: "pausada" } });
    expect(r.atualizar).toEqual([{ id: "1", pub_status: "pausada" }]);
  });

  // senão a fonte indo de 76 para 80 anunciaria "4 capítulos novos" numa
  // obra que o app já sabe estar no 112
  it("lembra do maior já visto, não do último que a fonte devolveu", () => {
    aplicarConferida([obra("1", 112)], { "1": { total: 76 } });
    expect(lerConhecidos()["1"]).toBe(112);
    expect(aplicarConferida([obra("1", 112)], { "1": { total: 80 } }).novidades).toEqual({});
  });

  it("a situação da publicação é gravada junto com o total", () => {
    const o = { ...obra("1", 50), pub_status: "lancamento" };
    const r = aplicarConferida([o], { "1": { total: 55, pub: "finalizada" } });
    expect(r.atualizar).toEqual([{ id: "1", last_chapter: 55, pub_status: "finalizada" }]);
  });

  it("situação igual à gravada não vira atualização à toa", () => {
    const o = { ...obra("1", 55), pub_status: "pausada" };
    expect(aplicarConferida([o], { "1": { total: 55, pub: "pausada" } }).atualizar).toEqual([]);
  });
});
