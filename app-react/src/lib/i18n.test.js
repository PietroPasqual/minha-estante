import { describe, it, expect, vi, afterEach } from "vitest";
import { IDIOMAS, idiomaDoNavegador, traduzir } from "./i18n";

describe("traduzir", () => {
  it("em português, devolve o texto como veio", () => {
    expect(traduzir("pt", "Perfil")).toBe("Perfil");
    expect(traduzir("pt", "Um texto qualquer sem tradução")).toBe("Um texto qualquer sem tradução");
  });

  it("em inglês, devolve a tradução conhecida", () => {
    expect(traduzir("en", "Perfil")).toBe("Profile");
    expect(traduzir("en", "Estante")).toBe("Shelf");
    expect(traduzir("en", "Guia")).toBe("Guide");
  });

  // Texto sem tradução nunca quebra a tela — só fica em português até
  // alguém preencher o dicionário.
  it("em inglês, texto sem tradução cai de volta para o português", () => {
    expect(traduzir("en", "Um texto qualquer sem tradução")).toBe("Um texto qualquer sem tradução");
  });
});

describe("idiomaDoNavegador", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("navegador em inglês vira 'en'", () => {
    vi.stubGlobal("navigator", { language: "en-US" });
    expect(idiomaDoNavegador()).toBe("en");
  });

  it("navegador em português vira 'pt'", () => {
    vi.stubGlobal("navigator", { language: "pt-BR" });
    expect(idiomaDoNavegador()).toBe("pt");
  });

  // Espanhol, francês etc. não têm tradução ainda — caem no português,
  // que é o idioma original do app.
  it("navegador em outro idioma qualquer também vira 'pt'", () => {
    vi.stubGlobal("navigator", { language: "es-ES" });
    expect(idiomaDoNavegador()).toBe("pt");
  });
});

describe("IDIOMAS", () => {
  it("são só os dois que o app entende hoje", () => {
    expect(IDIOMAS).toEqual(["pt", "en"]);
  });
});
