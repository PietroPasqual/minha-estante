import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";
import ChipDaObra from "../ChipDaObra";

afterEach(cleanup);

const obra = {
  id: "o1",
  name: "Berserk",
  tipo: "manga",
  cover_url: "https://capas.example/berserk.jpg",
  midia_id: "m1",
};

// A obra de um post de amigo leva à ficha do catálogo — mas só quando há
// catálogo para onde ir. Um chip com cara de botão que não faz nada seria
// pior que o texto que ele substituiu.
describe("ChipDaObra", () => {
  it("com midia_id e aoAbrir, é um botão que abre a ficha da obra", () => {
    const aoAbrir = vi.fn();
    const { getByRole } = render(<ChipDaObra obra={obra} aoAbrir={aoAbrir} />);
    fireEvent.click(getByRole("button", { name: "Ver a ficha de Berserk" }));
    expect(aoAbrir).toHaveBeenCalledWith({
      midia_id: "m1",
      titulo: "Berserk",
      capa_url: "https://capas.example/berserk.jpg",
      tipo: "manga",
    });
  });

  it("sem midia_id, é só um rótulo — mesma aparência, sem botão", () => {
    const { container, queryByRole } = render(
      <ChipDaObra obra={{ ...obra, midia_id: null }} aoAbrir={vi.fn()} />
    );
    expect(queryByRole("button")).toBeNull();
    expect(container.querySelector("span.feed-obra-chip .feed-obra-nome").textContent).toBe(
      "Berserk"
    );
  });

  it("sem aoAbrir (dentro de um modal), também é só um rótulo", () => {
    const { queryByRole } = render(<ChipDaObra obra={obra} />);
    expect(queryByRole("button")).toBeNull();
  });

  it("desenha a miniatura da capa, e a inicial quando não há capa", () => {
    const { container, rerender } = render(<ChipDaObra obra={obra} />);
    expect(container.querySelector("img.feed-obra-capa").getAttribute("src")).toContain(
      "berserk.jpg"
    );
    rerender(<ChipDaObra obra={{ ...obra, cover_url: null }} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".feed-obra-ph").textContent).toBe("B");
  });
});
