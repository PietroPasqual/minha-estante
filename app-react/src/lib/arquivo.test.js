import { describe, it, expect } from "vitest";
import { estaArquivada, tagsVisiveis, alternarArquivo, TAG_ARQUIVO } from "./arquivo";

describe("arquivar obras", () => {
  it("obra normal não está arquivada", () => {
    expect(estaArquivada({ tags: ["acao"] })).toBe(false);
  });

  it("obra com a tag reservada está arquivada", () => {
    expect(estaArquivada({ tags: ["acao", TAG_ARQUIVO] })).toBe(true);
  });

  it("a tag reservada não aparece nas tags visíveis", () => {
    expect(tagsVisiveis({ tags: ["acao", TAG_ARQUIVO] })).toEqual(["acao"]);
  });

  it("arquivar adiciona a tag sem perder as outras", () => {
    expect(alternarArquivo({ tags: ["acao"] })).toEqual(["acao", TAG_ARQUIVO]);
  });

  it("desarquivar remove só a tag reservada", () => {
    expect(alternarArquivo({ tags: ["acao", TAG_ARQUIVO] })).toEqual(["acao"]);
  });

  it("funciona com obra sem tags", () => {
    expect(alternarArquivo({})).toEqual([TAG_ARQUIVO]);
  });
});
