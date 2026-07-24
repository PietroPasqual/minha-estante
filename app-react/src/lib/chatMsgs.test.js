import { describe, it, expect } from "vitest";
import { reconciliarMensagem } from "./chatMsgs";

describe("reconciliarMensagem", () => {
  it("adiciona mensagem de outra pessoa", () => {
    const r = reconciliarMensagem([], { id: "1", de: "amigo", texto: "oi" }, "eu");
    expect(r).toHaveLength(1);
  });

  it("não duplica mensagem já recebida (mesmo id)", () => {
    const atual = [{ id: "1", de: "amigo", texto: "oi" }];
    const r = reconciliarMensagem(atual, { id: "1", de: "amigo", texto: "oi" }, "eu");
    expect(r).toHaveLength(1);
  });

  it("no grupo, minha própria msg troca a otimista em vez de duplicar", () => {
    const atual = [{ id: "tmp-123", de: "eu", texto: "fala galera" }];
    const r = reconciliarMensagem(atual, { id: "real-9", de: "eu", texto: "fala galera" }, "eu");
    expect(r).toHaveLength(1);
    expect(r[0].id).toBe("real-9");   // virou a oficial
  });

  it("minha msg nova (sem otimista correspondente) é adicionada", () => {
    const atual = [{ id: "real-1", de: "eu", texto: "antiga" }];
    const r = reconciliarMensagem(atual, { id: "real-2", de: "eu", texto: "nova" }, "eu");
    expect(r).toHaveLength(2);
  });

  it("não confunde msgs de texto diferente", () => {
    const atual = [{ id: "tmp-1", de: "eu", texto: "primeira" }];
    const r = reconciliarMensagem(atual, { id: "real-2", de: "eu", texto: "segunda" }, "eu");
    expect(r).toHaveLength(2);
  });
});
