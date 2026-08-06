import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, act } from "@testing-library/react";
import { useStore } from "../../store/useStore";
import Tabs from "../Tabs";

// A fileira de abas rola de lado e, num celular de 360px, só três das
// seis cabem. Como a aba fica guardada no localStorage, abrir o app em
// "Em pausa" mostrava a fileira no começo, sem nenhuma aba marcada na
// tela: a lista vinha filtrada e nada dizia por quê.
describe("a aba escolhida fica visível", () => {
  let chamadas;

  beforeEach(() => {
    chamadas = [];
    // jsdom não implementa scrollIntoView; aqui ele vira um espião
    Element.prototype.scrollIntoView = function (opcoes) {
      chamadas.push({ classe: this.className, opcoes });
    };
    useStore.setState({ obras: [], secao: "lib", aba: "todos", mostrarArquivadas: false });
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("rola até a aba ativa ao abrir", () => {
    useStore.setState({ aba: "em_pausa" });
    render(<Tabs />);
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0].classe).toContain("active");
  });

  it("centraliza sem arrastar a página junto", () => {
    render(<Tabs />);
    expect(chamadas[0].opcoes.inline).toBe("center");
    // a fileira é sticky no topo: sem "nearest" o scroll levaria a página
    expect(chamadas[0].opcoes.block).toBe("nearest");
  });

  it("rola de novo quando a aba muda", () => {
    render(<Tabs />);
    chamadas.length = 0;
    act(() => {
      useStore.getState().setAba("finalizado");
    });
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0].classe).toContain("active");
  });

  // Fora da estante nenhuma aba está ativa; não pode estourar.
  it("sem aba ativa, não tenta rolar nada", () => {
    useStore.setState({ secao: "social" });
    render(<Tabs />);
    expect(chamadas).toHaveLength(0);
  });
});
