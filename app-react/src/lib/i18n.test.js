import { describe, it, expect } from "vitest";
import { IDIOMA_PADRAO, IDIOMAS, tagDeIdioma, traduzir } from "./i18n";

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

// ---------- a etiqueta do `<html lang>` ----------
// É o que diz ao leitor de tela COMO PRONUNCIAR o texto: com ela errada,
// a voz lê português com fonética inglesa, e quem depende disso não tem
// como corrigir do lado de lá.
describe("tagDeIdioma", () => {
  it("português leva a região junto, que é o que decide o sotaque", () => {
    expect(tagDeIdioma("pt")).toBe("pt-BR");
  });

  it("inglês não tem região a escolher aqui", () => {
    expect(tagDeIdioma("en")).toBe("en");
  });

  // A etiqueta vai para o `<html>` de qualquer jeito, então ela nunca
  // pode sair vazia nem repetir o que veio: um `lang` inventado é pior
  // que um `lang` errado, porque nem o buscador nem a voz sabem o que
  // fazer com ele.
  it("qualquer outra coisa cai no português, e não no que veio", () => {
    expect(tagDeIdioma("es")).toBe("pt-BR");
    expect(tagDeIdioma(undefined)).toBe("pt-BR");
    expect(tagDeIdioma("")).toBe("pt-BR");
  });
});

describe("IDIOMAS", () => {
  it("são só os dois que o app entende hoje", () => {
    expect(IDIOMAS).toEqual(["pt", "en"]);
  });

  // O seletor está desligado enquanto a tradução não fecha (ver o
  // cabeçalho do i18n.js): o padrão é o idioma em que o app está escrito
  // de verdade, e não o do navegador de quem abre.
  it("e o padrão é o idioma em que o app está escrito", () => {
    expect(IDIOMA_PADRAO).toBe("pt");
    expect(IDIOMAS).toContain(IDIOMA_PADRAO);
  });
});
