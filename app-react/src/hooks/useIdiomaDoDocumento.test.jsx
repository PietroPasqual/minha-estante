import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, cleanup, act } from "@testing-library/react";
import { useIdiomaDoDocumento } from "./useIdiomaDoDocumento";
import { useStore } from "../store/useStore";

// ---------- o `lang` é para o leitor de tela, não para o CSS ----------
// Ele diz COMO PRONUNCIAR o texto. O `index.html` nasce com "pt-BR" fixo
// e nunca mudava: quem punha a navegação em inglês ouvia "Shelf",
// "Profile" e "Guide" com fonética portuguesa — justamente para quem o
// atributo existe.

function Bancada() {
  useIdiomaDoDocumento();
  return <p>ok</p>;
}

beforeEach(() => {
  document.documentElement.lang = "";
  useStore.setState({ idioma: "pt" });
});
afterEach(() => {
  cleanup();
  useStore.setState({ idioma: "pt" });
});

describe("o `<html lang>`", () => {
  it("nasce dizendo o idioma do app", () => {
    render(<Bancada />);
    expect(document.documentElement.lang).toBe("pt-BR");
  });

  // O ponto todo do item: ele ACOMPANHA. Escrito uma vez na abertura, ele
  // volta a mentir no primeiro que trocar de idioma.
  it("acompanha a troca de idioma", () => {
    render(<Bancada />);
    act(() => useStore.getState().trocarIdioma("en"));
    expect(document.documentElement.lang).toBe("en");
  });

  it("e volta junto", () => {
    render(<Bancada />);
    act(() => useStore.getState().trocarIdioma("en"));
    act(() => useStore.getState().trocarIdioma("pt"));
    expect(document.documentElement.lang).toBe("pt-BR");
  });

  // Um `lang` inventado é pior que um errado: nem o buscador nem a voz
  // sabem o que fazer com ele.
  it("idioma que não existe não vira etiqueta inventada", () => {
    useStore.setState({ idioma: "klingon" });
    render(<Bancada />);
    expect(document.documentElement.lang).toBe("pt-BR");
  });
});
