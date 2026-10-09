import { describe, it, expect, vi, beforeEach } from "vitest";

const insert = vi.hoisted(() => vi.fn(async () => ({ error: null })));
vi.mock("../lib/supabase", () => ({ sb: { from: () => ({ insert }) } }));

import { iniciarObservador, relatar, _reiniciar } from "./observadorService";

beforeEach(() => {
  _reiniciar();
  insert.mockClear();
  insert.mockResolvedValue({ error: null });
});

const linha = () => insert.mock.calls[0][0];

describe("relatar", () => {
  it("não manda nada antes de iniciar", async () => {
    expect(await relatar(new Error("x"))).toBe(false);
    expect(insert).not.toHaveBeenCalled();
  });

  it("grava mensagem, pilha e contexto", async () => {
    iniciarObservador();
    await relatar(new Error("quebrou aqui"), "teste");
    expect(linha().mensagem).toBe("quebrou aqui");
    expect(linha().pilha).toContain("Error");
    expect(linha().contexto).toBe("teste");
  });

  // o motivo de tudo isso: o token da estante pública é capability, não
  // identificador — quem tem o link abre a estante sem login
  it("a URL passa pela limpeza antes de sair", async () => {
    iniciarObservador();
    window.history.replaceState({}, "", "/?share=token-secreto&aba=social");
    await relatar(new Error("erro na estante pública"));
    expect(linha().url).not.toContain("token-secreto");
    expect(linha().url).toContain("aba=social");
    window.history.replaceState({}, "", "/");
  });

  it("a capability de lista não sai na URL, mensagem ou pilha", async () => {
    iniciarObservador();
    window.history.replaceState({}, "", "/?lista=token-privado-da-lista&secao=lib");
    try {
      const url = window.location.href;
      const recurso = "https://app.exemplo/assets/index.js?v=1";
      const erro = new Error(`Falhou ao abrir ${url}`);
      erro.stack = `Error: ${url}\n    at abrir (${recurso}:1:2)`;
      expect(await relatar(erro)).toBe(true);
      expect(JSON.stringify(linha())).not.toContain("token-privado-da-lista");
      expect(linha().url).toContain("secao=lib");
      expect(linha().pilha).toContain(recurso);
    } finally {
      window.history.replaceState({}, "", "/");
    }
  });

  it("e-mail dentro da mensagem também é limpo", async () => {
    iniciarObservador();
    await relatar(new Error("falha para pessoa@exemplo.com"));
    expect(linha().mensagem).not.toContain("pessoa@exemplo.com");
  });

  // um erro dentro de um render em laço encheria a tabela sozinho
  it("o mesmo erro repetido manda uma vez só", async () => {
    iniciarObservador();
    const e = new Error("igual");
    await relatar(e);
    await relatar(e);
    await relatar(e);
    expect(insert).toHaveBeenCalledTimes(1);
  });

  it("para no limite da sessão", async () => {
    iniciarObservador();
    for (let i = 0; i < 30; i++) await relatar(new Error("erro " + i));
    expect(insert).toHaveBeenCalledTimes(20);
  });

  // um rastreador que derruba o app que observa é pior que nenhum
  it("falha do banco é silenciosa", async () => {
    iniciarObservador();
    insert.mockRejectedValueOnce(new Error("tabela não existe"));
    expect(await relatar(new Error("x"))).toBe(false);
  });

  it("aceita coisa que não é Error", async () => {
    iniciarObservador();
    await relatar("string solta");
    expect(linha().mensagem).toBe("string solta");
  });

  it("corta texto absurdo em vez de mandar tudo", async () => {
    iniciarObservador();
    const e = new Error("x".repeat(5000));
    await relatar(e);
    expect(linha().mensagem.length).toBeLessThanOrEqual(2000);
  });
});

describe("captura automática", () => {
  it("pega erro não tratado", async () => {
    iniciarObservador();
    window.dispatchEvent(Object.assign(new Event("error"), { error: new Error("solto") }));
    await new Promise((r) => setTimeout(r, 0));
    expect(linha().contexto).toBe("window.error");
  });

  // capa que não carrega dispara "error" sem .error, e não é bug de código
  it("ignora erro de recurso, que não tem .error", async () => {
    iniciarObservador();
    window.dispatchEvent(new Event("error"));
    await new Promise((r) => setTimeout(r, 0));
    expect(insert).not.toHaveBeenCalled();
  });

  it("pega promessa rejeitada sem catch", async () => {
    iniciarObservador();
    window.dispatchEvent(
      Object.assign(new Event("unhandledrejection"), { reason: new Error("sem catch") })
    );
    await new Promise((r) => setTimeout(r, 0));
    expect(linha().mensagem).toBe("sem catch");
  });

  it("iniciar duas vezes não duplica o envio", async () => {
    iniciarObservador();
    iniciarObservador();
    window.dispatchEvent(Object.assign(new Event("error"), { error: new Error("uma vez") }));
    await new Promise((r) => setTimeout(r, 0));
    expect(insert).toHaveBeenCalledTimes(1);
  });
});
