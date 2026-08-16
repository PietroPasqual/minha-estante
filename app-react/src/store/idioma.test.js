import { describe, it, expect, afterEach, vi } from "vitest";
import { criarUiSlice } from "./uiSlice";
import { ler, escrever, _reiniciar } from "../lib/armazenamento";
import { useStore } from "./useStore";

afterEach(() => {
  _reiniciar();
  vi.unstubAllGlobals();
});

// `criarUiSlice` monta o valor inicial no corpo do objeto — chamar a
// função de novo em cada teste (em vez de importar o store já pronto)
// deixa manipular localStorage/navigator ANTES da leitura, sem precisar
// de `vi.resetModules()`.
//
// ---------- o idioma não sai mais do navegador nem do que ficou salvo ----------
// As duas portas entregavam a mesma coisa: nove rótulos de menu em inglês
// e o app INTEIRO em português. O motivo completo está no cabeçalho de
// lib/i18n.js, junto da lista do que falta para religar.
describe("idioma inicial", () => {
  const nova = () =>
    criarUiSlice(
      () => {},
      () => ({})
    );

  it("é o português, que é o idioma em que o app está escrito", () => {
    expect(nova().idioma).toBe("pt");
  });

  // Era o caminho mais comum, e o pior: ninguém precisava PEDIR nada
  // para receber o app meio traduzido.
  it("navegador em inglês não muda mais nada", () => {
    vi.stubGlobal("navigator", { language: "en-US" });
    expect(nova().idioma).toBe("pt");
  });

  // Ignorado, e não apagado: quem escolheu inglês um dia volta ao
  // português junto com todo mundo — não há mais botão para desfazer a
  // escolha —, e no dia em que a tradução fechar a preferência dessa
  // pessoa ainda estará lá.
  it("a escolha antiga fica guardada, mas não manda mais na tela", () => {
    escrever("estante:idioma", "en");
    expect(nova().idioma).toBe("pt");
    expect(ler("estante:idioma")).toBe("en");
  });
});

// A ação continua viva, sem porta na interface — mesmo caso do Feed e do
// Quadro: o que saiu foi o CAMINHO. Religar é devolver o botão que chama
// isto, e por isso ela precisa continuar funcionando.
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
    useStore.getState().trocarIdioma("pt");
  });
});
