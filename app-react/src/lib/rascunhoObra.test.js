import { beforeEach, describe, expect, it } from "vitest";
import { _reiniciar } from "./armazenamento";
import {
  chaveRascunhoObra,
  lerRascunhoObra,
  limparRascunhoObra,
  rascunhoMudou,
  salvarRascunhoObra,
} from "./rascunhoObra";

beforeEach(() => {
  localStorage.clear();
  _reiniciar();
});

describe("rascunho do formulário de obra", () => {
  it("cada pasta tem um rascunho separado sem misturar nomes exatos", () => {
    const contextos = [
      {},
      { serie: "A" },
      { serie: " A " },
      { serie: "B" },
      { id: "o1", serie: "A" },
    ];
    expect(new Set(contextos.map((form) => chaveRascunhoObra("u1", form))).size).toBe(
      contextos.length
    );
    expect(chaveRascunhoObra("u1", { id: "o1", serie: "A" })).toBe(
      chaveRascunhoObra("u1", { id: "o1", serie: "B" })
    );
  });

  it("separa contas, criação e edição", () => {
    expect(chaveRascunhoObra("u1", {})).not.toBe(chaveRascunhoObra("u2", {}));
    expect(chaveRascunhoObra("u1", {})).not.toBe(chaveRascunhoObra("u1", { id: "o1" }));
    expect(chaveRascunhoObra("u1", { id: "o1" })).not.toBe(chaveRascunhoObra("u1", { id: "o2" }));
    expect(chaveRascunhoObra(null, {})).toBeNull();
  });

  it("grava, recupera e limpa todos os dados", () => {
    const chave = chaveRascunhoObra("u1", { id: "o1" });
    const dados = { nome: "Berserk", chap: 42, notas: "continuar amanhã" };
    salvarRascunhoObra(chave, dados, 1_000);
    expect(lerRascunhoObra(chave, 2_000)).toEqual(dados);

    limparRascunhoObra(chave);
    expect(lerRascunhoObra(chave, 2_000)).toBeNull();
  });

  it("separa o cadastro em branco de cada obra e adaptação da descoberta", () => {
    const contextos = [
      {},
      { name: "Frieren", tipo: "manga" },
      { name: "Frieren", tipo: "anime" },
      { name: "Berserk", tipo: "manga" },
      { name: "進撃の巨人", tipo: "manga" },
      { name: "呪術廻戦", tipo: "manga" },
    ];
    expect(new Set(contextos.map((o) => chaveRascunhoObra("u1", o))).size).toBe(contextos.length);
    expect(chaveRascunhoObra("u1", { name: " Frieren ", tipo: "anime" })).toBe(
      chaveRascunhoObra("u1", { name: "Frieren", tipo: "anime" })
    );
  });

  it("descarta rascunho vencido ou corrompido sem lançar", () => {
    const chave = chaveRascunhoObra("u1", {});
    salvarRascunhoObra(chave, { nome: "Antiga" }, 1);
    expect(lerRascunhoObra(chave, 8 * 24 * 60 * 60 * 1000)).toBeNull();

    localStorage.setItem(chave, "{json quebrado");
    expect(() => lerRascunhoObra(chave)).not.toThrow();
    expect(lerRascunhoObra(chave)).toBeNull();
  });

  it("só considera rascunho quando algum campo mudou", () => {
    const inicial = { nome: "Frieren", chap: 1 };
    expect(rascunhoMudou({ nome: "Frieren", chap: 1 }, inicial)).toBe(false);
    expect(rascunhoMudou({ nome: "Frieren", chap: 2 }, inicial)).toBe(true);
  });
});
