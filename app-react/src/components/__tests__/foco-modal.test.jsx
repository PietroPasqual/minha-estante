import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, act } from "@testing-library/react";
import Modal from "../Modal";

// Teclado é o tipo de coisa que some numa refatoração sem ninguém ver:
// a tela continua idêntica, só que o Tab volta a passear pela estante
// atrás do modal. Medido antes da correção: o foco saía em 30 de 40
// tabuladas, com o overlay por cima.
describe("modal e o teclado", () => {
  afterEach(cleanup);

  const abrir = (extra) =>
    render(
      <Modal onClose={() => {}} rotulo="Teste">
        <button>primeiro</button>
        <input aria-label="meio" />
        <button>último</button>
        {extra}
      </Modal>
    );

  it("anuncia-se como diálogo", () => {
    const { container } = abrir();
    const m = container.querySelector(".modal");
    expect(m.getAttribute("role")).toBe("dialog");
    expect(m.getAttribute("aria-modal")).toBe("true");
    expect(m.getAttribute("aria-label")).toBe("Teste");
  });

  // ---------- abrir tem de LEVAR o foco ----------
  // Medido no app construído, nas três larguras: com a ficha aberta, o
  // `activeElement` ainda era o botão que a abriu, atrás de um
  // `aria-modal="true"`. Só o primeiro Tab entrava.
  it("leva o foco para dentro ao abrir", () => {
    const abridor = document.createElement("button");
    document.body.appendChild(abridor);
    abridor.focus();

    const { container } = abrir();
    // A caixa, e não o primeiro botão: a ficha abre com Enter, e pousar
    // numa ação faria o segundo Enter executá-la sem querer.
    expect(document.activeElement).toBe(container.querySelector(".modal"));
    abridor.remove();
  });

  it("não tira o foco de um campo que já se focou sozinho", () => {
    const { getByLabelText } = render(
      <Modal onClose={() => {}} rotulo="Teste">
        <input aria-label="campo" autoFocus />
      </Modal>
    );
    expect(document.activeElement).toBe(getByLabelText("campo"));
  });

  it("Tab no último volta para o primeiro", () => {
    const { getByText } = abrir();
    getByText("último").focus();
    fireEvent.keyDown(window, { key: "Tab" });
    expect(document.activeElement).toBe(getByText("primeiro"));
  });

  it("Shift+Tab no primeiro vai para o último", () => {
    const { getByText } = abrir();
    getByText("primeiro").focus();
    fireEvent.keyDown(window, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(getByText("último"));
  });

  it.each([
    ["caixa", false, "primeiro"],
    ["caixa", true, "último"],
    ["título", false, "primeiro"],
    ["título", true, "último"],
  ])("Tab a partir de %s, invertido=%s, vai para %s", (origem, invertido, destino) => {
    const { getByRole, getByText } = render(
      <Modal onClose={() => {}} rotulo="Leitura">
        <h2 tabIndex={-1}>Título para leitura</h2>
        <button>primeiro</button>
        <button>último</button>
      </Modal>
    );
    (origem === "caixa" ? getByRole("dialog") : getByRole("heading")).focus();
    fireEvent.keyDown(window, { key: "Tab", shiftKey: invertido });
    expect(document.activeElement).toBe(getByText(destino));
  });

  it("foco que escapou é trazido de volta", () => {
    const fora = document.createElement("button");
    document.body.appendChild(fora);
    const { getByText } = abrir();
    fora.focus();
    fireEvent.keyDown(window, { key: "Tab" });
    expect(document.activeElement).toBe(getByText("primeiro"));
    fora.remove();
  });

  it("Esc pede para fechar", () => {
    const fechar = vi.fn();
    render(
      <Modal onClose={fechar} rotulo="Teste">
        <button>x</button>
      </Modal>
    );
    fireEvent.keyDown(window, { key: "Escape" });
    expect(fechar).toHaveBeenCalled();
  });

  it("devolve o foco a quem abriu", async () => {
    vi.useFakeTimers();
    const abridor = document.createElement("button");
    document.body.appendChild(abridor);
    abridor.focus();

    const r = render(
      <Modal onClose={() => {}} rotulo="Teste">
        <button>dentro</button>
      </Modal>
    );
    r.unmount();
    document.body.focus(); // o fechamento deixa o foco solto
    await act(async () => {
      vi.runAllTimers();
    });

    expect(document.activeElement).toBe(abridor);
    abridor.remove();
    vi.useRealTimers();
  });

  it("não rouba o foco de quem já está focado em outro lugar", async () => {
    vi.useFakeTimers();
    const abridor = document.createElement("button");
    const outro = document.createElement("button");
    document.body.append(abridor, outro);
    abridor.focus();

    const r = render(
      <Modal onClose={() => {}} rotulo="Teste">
        <button>dentro</button>
      </Modal>
    );
    r.unmount();
    outro.focus(); // algo já assumiu o foco
    await act(async () => {
      vi.runAllTimers();
    });

    expect(document.activeElement).toBe(outro);
    abridor.remove();
    outro.remove();
    vi.useRealTimers();
  });
});
