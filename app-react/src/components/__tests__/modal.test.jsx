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

  it("clicar fora fecha, clicar dentro não", () => {
    celular = true;
    const fechar = vi.fn();
    const { container } = render(
      <Modal onClose={fechar} rotulo="X">
        <p>conteúdo</p>
      </Modal>
    );

    fireEvent.click(container.querySelector(".modal"));
    expect(fechar).not.toHaveBeenCalled();

    fireEvent.click(container.querySelector(".overlay"));
    expect(fechar).toHaveBeenCalled();
  });
});
