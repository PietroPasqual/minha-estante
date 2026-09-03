import { describe, expect, it } from "vitest";
import { CABECALHO_CRON, recusarSemSegredo, segredoConfere } from "./autorizacao";

// ---------- a função do push não tinha dono ----------
// `Deno.serve(async () => {...})` ignorava a requisição inteira. Com o
// `verify_jwt` padrão, o token de QUALQUER pessoa logada no app passava
// — e uma chamada dispara a varredura completa: uma consulta ao MangaDex
// por obra de cada assinante, e um push para o aparelho de cada um.

const pedido = (cabecalhos: Record<string, string> = {}) =>
  new Request("https://x/avisar-capitulos", { method: "POST", headers: cabecalhos });

describe("o segredo do agendamento", () => {
  it("confere quando é igual", () => {
    expect(segredoConfere("abc123", "abc123")).toBe(true);
  });

  it("recusa quando é diferente", () => {
    expect(segredoConfere("abc124", "abc123")).toBe(false);
  });

  it("recusa tamanho diferente", () => {
    expect(segredoConfere("abc123456", "abc123")).toBe(false);
    expect(segredoConfere("abc", "abc123")).toBe(false);
  });

  // Uma função que abre sozinha quando falta a variável de ambiente é
  // uma porta que se escancara no dia em que alguém errou o deploy.
  it.each([undefined, null, "", 0, {}])("sem segredo configurado (%p), recusa", (esperado) => {
    expect(segredoConfere("qualquer", esperado)).toBe(false);
    expect(segredoConfere("", esperado)).toBe(false);
  });

  it("recusa quando não veio nada", () => {
    expect(segredoConfere(undefined, "abc123")).toBe(false);
    expect(segredoConfere(null, "abc123")).toBe(false);
  });
});

describe("a porta da função", () => {
  it("deixa passar com o cabeçalho certo", () => {
    expect(recusarSemSegredo(pedido({ [CABECALHO_CRON]: "seg" }), "seg")).toBeNull();
  });

  it("recusa sem o cabeçalho", async () => {
    const r = recusarSemSegredo(pedido(), "seg");
    expect(r?.status).toBe(401);
  });

  it("recusa com o cabeçalho errado", () => {
    expect(recusarSemSegredo(pedido({ [CABECALHO_CRON]: "chute" }), "seg")?.status).toBe(401);
  });

  // "Segredo errado" e "segredo faltando" é informação para quem está
  // tentando adivinhar.
  it("a recusa não diz por quê", async () => {
    const r = recusarSemSegredo(pedido({ [CABECALHO_CRON]: "chute" }), "seg");
    const corpo = await r!.json();
    expect(JSON.stringify(corpo)).not.toMatch(/segredo|secret|cabeçalho|header/i);
  });

  it("um token de usuário comum não abre nada", () => {
    const r = recusarSemSegredo(pedido({ authorization: "Bearer jwt.de.usuario" }), "seg");
    expect(r?.status).toBe(401);
  });
});
