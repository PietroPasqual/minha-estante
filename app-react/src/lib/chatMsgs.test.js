import { describe, it, expect } from "vitest";
import { mesclarHistorico, reconciliarMensagem } from "./chatMsgs";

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
    expect(r[0].id).toBe("real-9"); // virou a oficial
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

// ---------- o id que o app REALMENTE gera ----------
// A conversa cria a otimista com `idTemporario()`, que é `tmp_<uuid>`.
// Os testes acima usam `tmp-`, o formato antigo — e a função só aceitava
// esse. No grupo, a minha mensagem voltava pelo canal e aparecia duas
// vezes.
describe("reconciliarMensagem com o id de idTemporario()", () => {
  it("troca a otimista tmp_ pela oficial", () => {
    const atual = [{ id: "tmp_8f0e-uuid", de: "eu", texto: "fala galera" }];
    const r = reconciliarMensagem(atual, { id: "real-9", de: "eu", texto: "fala galera" }, "eu");
    expect(r, "a minha mensagem apareceu duas vezes").toHaveLength(1);
    expect(r[0].id).toBe("real-9");
  });
});

describe("mesclarHistorico", () => {
  const m = (id, de, texto, minuto) => ({
    id,
    de,
    texto,
    created_at: `2026-12-03T10:${String(minuto).padStart(2, "0")}:00Z`,
  });

  it("não duplica o que a tela e o banco têm em comum", () => {
    const tela = [m("1", "a", "oi", 1)];
    const banco = [m("1", "a", "oi", 1), m("2", "a", "tudo bem?", 2)];
    expect(mesclarHistorico(tela, banco, "eu").map((x) => x.id)).toEqual(["1", "2"]);
  });

  it("guarda o que chegou pelo tempo real antes de o histórico responder", () => {
    const tela = [m("3", "a", "chegou ao vivo", 3)];
    const banco = [m("1", "a", "oi", 1)];
    expect(mesclarHistorico(tela, banco, "eu").map((x) => x.id)).toEqual(["1", "3"]);
  });

  it("a otimista some quando o banco traz a minha mensagem que a tela não tinha", () => {
    const tela = [m("1", "a", "oi", 1), { id: "tmp_x", de: "eu", texto: "ok" }];
    const banco = [m("1", "a", "oi", 1), m("2", "eu", "ok", 2)];
    const r = mesclarHistorico(tela, banco, "eu");
    expect(
      r.map((x) => x.id),
      "o 1:1 mostrava a minha mensagem duas vezes"
    ).toEqual(["1", "2"]);
  });

  it("um 'ok' antigo, que a tela já tinha, não engole o 'ok' que acabei de mandar", () => {
    const tela = [m("1", "eu", "ok", 1), { id: "tmp_x", de: "eu", texto: "ok" }];
    const banco = [m("1", "eu", "ok", 1)];
    const r = mesclarHistorico(tela, banco, "eu");
    expect(r.map((x) => x.id)).toEqual(["1", "tmp_x"]);
  });

  it("ordena pelo relógio: o recorte de 100 não joga as antigas para o fim", () => {
    // a tela tinha 1..3; o banco devolve só as mais novas (o recorte)
    const tela = [m("1", "a", "um", 1), m("2", "a", "dois", 2), m("3", "a", "três", 3)];
    const banco = [m("2", "a", "dois", 2), m("3", "a", "três", 3), m("4", "a", "quatro", 4)];
    expect(mesclarHistorico(tela, banco, "eu").map((x) => x.id)).toEqual(["1", "2", "3", "4"]);
  });

  it("otimistas ficam no fim, mesmo com relógio do aparelho adiantado ou atrasado", () => {
    const tela = [{ id: "tmp_x", de: "eu", texto: "enviando", created_at: "2020-01-01T00:00:00Z" }];
    const banco = [m("1", "a", "oi", 1)];
    expect(mesclarHistorico(tela, banco, "eu").map((x) => x.id)).toEqual(["1", "tmp_x"]);
  });
});
