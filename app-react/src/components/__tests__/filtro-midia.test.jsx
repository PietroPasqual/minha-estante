import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";
import { useStore } from "../../store/useStore";
import { filtrarObras } from "../../lib/filtros";
import FiltroMidia from "../FiltroMidia";

// ---------- Tudo / Ler / Assistir, na superfície ----------
const misturadas = [
  { id: "1", name: "Berserk", tipo: "manga", status: "lendo", tags: [] },
  { id: "2", name: "Dune", tipo: "livro", status: "lendo", tags: [] },
  { id: "3", name: "Arcane", tipo: "serie", status: "lendo", tags: [] },
  { id: "4", name: "Parasita", tipo: "filme", status: "lendo", tags: [] },
];

beforeEach(() => useStore.setState({ obras: misturadas, filtroTipo: "" }));
afterEach(cleanup);

describe("o filtro rápido de mídia", () => {
  it("os grupos filtram pelo conjunto de tipos", () => {
    const nomes = (tipo) =>
      filtrarObras(misturadas, { tipo })
        .map((o) => o.name)
        .sort();
    expect(nomes("leitura")).toEqual(["Berserk", "Dune"]);
    expect(nomes("video")).toEqual(["Arcane", "Parasita"]);
    expect(nomes("anime"), "um tipo só continua valendo").toEqual([]);
  });

  it("tocar em “Assistir” grava o filtro da estante", () => {
    render(<FiltroMidia />);
    fireEvent.click(screen.getByRole("radio", { name: "Assistir" }));
    expect(useStore.getState().filtroTipo).toBe("video");
  });

  it("não aparece numa estante só de leitura", () => {
    useStore.setState({ obras: misturadas.slice(0, 2) });
    const { container } = render(<FiltroMidia />);
    expect(container.innerHTML).toBe("");
  });

  it("some quando um tipo específico foi escolhido no painel", () => {
    useStore.setState({ filtroTipo: "anime" });
    const { container } = render(<FiltroMidia />);
    expect(container.innerHTML).toBe("");
  });
});

// ---------- os nomes ----------
// "Leitura" e "Vídeo" davam a entender YouTube. Os verbos do app dizem o
// que cada grupo é, e o chip do filtro ativo diz do que se trata.
describe("os nomes do filtro de mídia", () => {
  it("o seletor diz Ler e Assistir, com o conteúdo no título", async () => {
    const { OPCOES_DE_MIDIA } = await import("../../lib/filtros");
    expect(OPCOES_DE_MIDIA.map((o) => o.rotulo)).toEqual(["Tudo", "Ler", "Assistir"]);
    expect(OPCOES_DE_MIDIA[1].titulo).toMatch(/mangá.*livros/i);
    expect(OPCOES_DE_MIDIA[2].titulo).toMatch(/anime.*filmes/i);
  });

  it("os ids guardados no aparelho não mudaram", async () => {
    const { OPCOES_DE_MIDIA } = await import("../../lib/filtros");
    expect(OPCOES_DE_MIDIA.map((o) => o.id)).toEqual(["", "leitura", "video"]);
  });
});
