import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";
import Estrelas from "../Estrelas";

afterEach(cleanup);

// jsdom não mede layout: cada estrela vira uma caixa de 44px lado a lado.
function medir(container) {
  container.querySelectorAll(".star").forEach((el, i) => {
    el.getBoundingClientRect = () => ({ left: i * 44, right: i * 44 + 44, top: 0, bottom: 44 });
  });
}

describe("Estrelas", () => {
  it("desenha o SVG do app, e não o caractere ★", () => {
    const { container } = render(<Estrelas valor={5} onChange={() => {}} />);
    expect(container.textContent).not.toContain("★");
    expect(container.querySelectorAll(".star svg")).toHaveLength(10);
    expect(container.querySelector(".star-ico").getAttribute("aria-hidden")).toBe("true");
  });

  it("marca cheia, meia e vazia pela classe da estrela", () => {
    const { container } = render(<Estrelas valor={5} onChange={() => {}} />);
    const classes = [...container.querySelectorAll(".star")].map((e) => e.className);
    expect(classes[0]).toContain("cheia");
    expect(classes[1]).toContain("cheia");
    expect(classes[2]).toContain("meia");
    expect(classes[3]).not.toMatch(/cheia|meia/);
  });

  it("tocar na metade dá a nota, e tocar de novo na mesma nota limpa", () => {
    const onChange = vi.fn();
    const { getByLabelText, rerender } = render(<Estrelas valor="" onChange={onChange} />);
    fireEvent.click(getByLabelText("Nota 7"));
    expect(onChange).toHaveBeenLastCalledWith(7);
    rerender(<Estrelas valor={7} onChange={onChange} />);
    fireEvent.click(getByLabelText("Nota 7"));
    expect(onChange).toHaveBeenLastCalledWith("");
  });

  it("arrastar sobre as estrelas muda a nota de meio em meio ponto", () => {
    const onChange = vi.fn();
    const { container } = render(<Estrelas valor="" onChange={onChange} />);
    medir(container);
    const grupo = container.querySelector(".rating-chips");
    fireEvent.pointerDown(grupo, { clientX: 5, buttons: 1 });
    // 3ª estrela (88–132), metade esquerda → nota 5
    fireEvent.pointerMove(grupo, { clientX: 100, buttons: 1 });
    expect(onChange).toHaveBeenLastCalledWith(5);
    // 3ª estrela, metade direita → nota 6
    fireEvent.pointerMove(grupo, { clientX: 125, buttons: 1 });
    expect(onChange).toHaveBeenLastCalledWith(6);
    // além da última
    fireEvent.pointerMove(grupo, { clientX: 999, buttons: 1 });
    expect(onChange).toHaveBeenLastCalledWith(10);
  });

  it("o clique que sobra depois de arrastar não apaga a nota", () => {
    const onChange = vi.fn();
    const { container, getByLabelText } = render(<Estrelas valor={7} onChange={onChange} />);
    medir(container);
    const grupo = container.querySelector(".rating-chips");
    fireEvent.pointerDown(grupo, { clientX: 5, buttons: 1 });
    fireEvent.pointerMove(grupo, { clientX: 140, buttons: 1 });
    onChange.mockClear();
    fireEvent.pointerUp(grupo);
    fireEvent.click(getByLabelText("Nota 7"));
    expect(onChange).not.toHaveBeenCalled();
  });
});
