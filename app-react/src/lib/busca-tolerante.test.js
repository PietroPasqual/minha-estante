import { describe, it, expect } from "vitest";
import { filtrarObras, filtrarPorBusca, distanciaNoTrecho, toleranciaDaBusca } from "./filtros";

const obra = (name, extra = {}) => ({
  name,
  status: "lendo",
  favorite: false,
  tags: [],
  updated_at: "2026-01-01T12:00:00.000Z",
  ...extra,
});

const estante = [
  obra("Berserk"),
  obra("Arcane"),
  obra("Frieren e a Jornada para o Além"),
  obra("Ação Total", { serie: "Coleção Ação" }),
];

const nomes = (lista) => lista.map((o) => o.name);

describe("a busca perdoa um erro de digitação", () => {
  it("berzerk encontra Berserk", () => {
    expect(nomes(filtrarPorBusca(estante, "berzerk"))).toEqual(["Berserk"]);
  });

  it("letras trocadas de lugar também contam como um erro", () => {
    expect(nomes(filtrarPorBusca(estante, "bersrek"))).toEqual(["Berserk"]);
  });

  it("acento não atrapalha", () => {
    expect(nomes(filtrarPorBusca(estante, "acao"))).toEqual(["Ação Total"]);
    expect(nomes(filtrarPorBusca(estante, "alem"))).toEqual(["Frieren e a Jornada para o Além"]);
  });

  it("o erro pode estar num pedaço do nome", () => {
    expect(nomes(filtrarPorBusca(estante, "jornda"))).toEqual(["Frieren e a Jornada para o Além"]);
  });

  it("quando há acerto exato, a aproximação não entra", () => {
    const lista = [obra("Berserk"), obra("Bersek Fan")];
    expect(nomes(filtrarPorBusca(lista, "berserk"))).toEqual(["Berserk"]);
  });

  it("termo curto e #tag continuam exatos", () => {
    expect(filtrarPorBusca(estante, "arcn")).toEqual([]);
    expect(filtrarPorBusca([obra("X", { tags: ["shonen"] })], "#shonem")).toEqual([]);
  });

  it("termo sem parentesco não traz nada", () => {
    expect(filtrarPorBusca(estante, "naruto")).toEqual([]);
  });

  it("a tolerância cresce com o tamanho do termo", () => {
    expect(toleranciaDaBusca("ber")).toBe(0);
    expect(toleranciaDaBusca("berzerk")).toBe(1);
    expect(toleranciaDaBusca("frierenjornada")).toBe(2);
    expect(toleranciaDaBusca("#berzerk")).toBe(0);
  });

  it("a distância mede o melhor trecho do nome", () => {
    expect(distanciaNoTrecho("berzerk", "berserk")).toBe(1);
    expect(distanciaNoTrecho("serk", "berserk")).toBe(0);
    expect(distanciaNoTrecho("abcd", "")).toBe(4);
  });

  it("a estante usa a mesma regra, depois dos outros filtros", () => {
    const lista = [obra("Berserk"), obra("Berserk Deluxe", { status: "completo" })];
    expect(nomes(filtrarObras(lista, { busca: "berzerk", aba: "lendo" }))).toEqual(["Berserk"]);
  });
});
