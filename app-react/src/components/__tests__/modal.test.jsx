import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";

// controla se o app se considera "celular"
let celular = true;
vi.mock("../../lib/media", () => ({
  ehCelular: () => celular,
  prefereMenosMovimento: () => true,
  prefereTemaEscuro: () => false,
}));

import Modal from "../Modal";

// O jsdom não implementa PointerEvent. MouseEvent com o mesmo nome leva
// `button` ao SyntheticEvent do React e deixa este comportamento testável.
const pressionar = (elemento, { button = 0, isPrimary = true } = {}) => {
  const evento = new MouseEvent("pointerdown", { bubbles: true, cancelable: true, button });
  Object.defineProperty(evento, "isPrimary", { value: isPrimary });
  fireEvent(elemento, evento);
  return evento;
};

// No celular o modal vira bottom sheet e fecha arrastando para baixo.
// Quando esse arraste valia para a folha INTEIRA, o Motion marcava o
// elemento com touch-action: pan-x e a rolagem vertical morria: modais
// altos (editar obra, configurações) não desciam de jeito nenhum, e a
// proteção que existia — "só arrasta com o conteúdo no topo, olhando o
// onScroll" — não tinha saída, porque sem rolar o onScroll nunca
// disparava. Por isso o arraste tem que sair de uma alça própria.
describe("modal no celular: arraste vem da alça, não da folha inteira", () => {
  afterEach(cleanup);

  it("renderiza uma alça própria para o gesto de fechar", () => {
    celular = true;
    const { container } = render(
      <Modal onClose={() => {}} rotulo="X">
        <p>conteúdo</p>
      </Modal>
    );
    expect(container.querySelector(".modal-alca")).toBeTruthy();
  });

  it("no PC não existe alça (lá não há arrastar para fechar)", () => {
    celular = false;
    const { container } = render(
      <Modal onClose={() => {}} rotulo="X">
        <p>conteúdo</p>
      </Modal>
    );
    expect(container.querySelector(".modal-alca")).toBeNull();
  });

  it("Escape fecha", () => {
    celular = true;
    const fechar = vi.fn();
    render(
      <Modal onClose={fechar} rotulo="X">
        <p>conteúdo</p>
      </Modal>
    );
    fireEvent.keyDown(window, { key: "Escape" });
    expect(fechar).toHaveBeenCalled();
  });

  it("pressionar fora fecha, pressionar dentro não", () => {
    celular = true;
    const fechar = vi.fn();
    const { container } = render(
      <Modal onClose={fechar} rotulo="X">
        <p>conteúdo</p>
      </Modal>
    );

    const dentro = pressionar(container.querySelector(".modal"));
    expect(fechar).not.toHaveBeenCalled();
    expect(dentro.defaultPrevented).toBe(false);

    const fora = pressionar(container.querySelector(".overlay"));
    expect(fechar).toHaveBeenCalled();
    expect(fora.defaultPrevented).toBe(true);
  });

  it("botão direito, botão do meio e ponteiro secundário não fecham", () => {
    celular = false;
    const fechar = vi.fn();
    const { container } = render(
      <Modal onClose={fechar} rotulo="X">
        <p>conteúdo</p>
      </Modal>
    );
    const fundo = container.querySelector(".overlay");

    pressionar(fundo, { button: 1 });
    pressionar(fundo, { button: 2 });
    pressionar(fundo, { button: 0, isPrimary: false });

    expect(fechar).not.toHaveBeenCalled();
  });

  it("arrastar de dentro para fora não fecha o modal", () => {
    celular = false;
    const fechar = vi.fn();
    const { container } = render(
      <Modal onClose={fechar} rotulo="X">
        <input aria-label="Nome" defaultValue="Berserk" />
      </Modal>
    );
    const campo = container.querySelector("input");
    const fundo = container.querySelector(".overlay");

    fireEvent.pointerDown(campo, { button: 0 });
    fireEvent.pointerUp(fundo, { button: 0 });
    fireEvent.click(fundo, { button: 0, detail: 1 });

    expect(fechar).not.toHaveBeenCalled();
    expect(campo.value).toBe("Berserk");
  });

  it("permite impedir o fechamento ao pressionar o fundo", () => {
    celular = false;
    const fechar = vi.fn();
    const { container } = render(
      <Modal onClose={fechar} rotulo="X" fecharAoClicarFora={false}>
        <input aria-label="Nome" defaultValue="Berserk" />
      </Modal>
    );

    fireEvent.pointerDown(container.querySelector(".overlay"), { button: 0 });

    expect(fechar).not.toHaveBeenCalled();
    expect(container.querySelector("input").value).toBe("Berserk");
  });
});
