import { describe, it, expect, afterEach, vi } from "vitest";
import { criarUiSlice } from "./uiSlice";
import { ler, escrever, _reiniciar } from "../lib/armazenamento";
import { useStore } from "./useStore";

afterEach(() => {
  _reiniciar();
  vi.unstubAllGlobals();
});

// `criarUiSlice` roda a composição `ler(...) || idiomaDoNavegador()` no
// corpo do objeto — chamar a função de novo em cada teste (em vez de
// importar o store já pronto) deixa manipular localStorage/navigator
// ANTES da leitura, sem precisar de `vi.resetModules()`.
describe("idioma inicial", () => {
  it("sem escolha salva, pega o idioma do navegador", () => {
    vi.stubGlobal("navigator", { language: "en-US" });
    const fatia = criarUiSlice(
      () => {},
      () => ({})
    );
    expect(fatia.idioma).toBe("en");
  });

  it("com escolha salva, usa ela — não o navegador", () => {
    escrever("estante:idioma", "pt");
    vi.stubGlobal("navigator", { language: "en-US" });
    const fatia = criarUiSlice(
      () => {},
      () => ({})
    );
    expect(fatia.idioma).toBe("pt");
  });
});

describe("trocarIdioma", () => {
  it("muda o idioma no estado", () => {
    useStore.getState().trocarIdioma("en");
    expect(useStore.getState().idioma).toBe("en");
    useStore.getState().trocarIdioma("pt");
    expect(useStore.getState().idioma).toBe("pt");
  });

  it("grava a escolha, para lembrar na próxima visita", () => {
    useStore.getState().trocarIdioma("en");
    expect(ler("estante:idioma")).toBe("en");
  });
});
