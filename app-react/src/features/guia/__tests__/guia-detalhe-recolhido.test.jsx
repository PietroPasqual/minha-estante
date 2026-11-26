import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

vi.mock("../../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

import GuiaModal from "../GuiaModal";
import { GUIA, textoCompleto } from "../../../lib/guia";

afterEach(cleanup);

// ---------- uma linha à vista ----------
// O Guia mostra `desc` sempre. Se ela voltar a crescer, o verbete volta a
// ocupar quatro linhas e o Guia volta a ser uma parede de texto.
describe("cada verbete mostra uma frase só", () => {
  it.each(GUIA.map((g) => [g.nome, g.desc]))("%s", (_nome, desc) => {
    expect(desc.length).toBeLessThanOrEqual(160);
  });

  it("o texto inteiro ainda existe para quem o usa fora do Guia", () => {
    const v = GUIA.find((g) => g.nome === "Quem vê sua estante");
    expect(textoCompleto(v)).toContain("nem os amigos");
    expect(textoCompleto(v).startsWith(v.desc)).toBe(true);
  });
});

describe("o detalhe fica recolhido", () => {
  it("o Mais esconde o resto e o Se não funcionar responde o tropeço", () => {
    render(<GuiaModal />);
    fireEvent.click(screen.getByRole("tab", { name: "Progresso" }));
    const offline = [...document.querySelectorAll(".guia-grid .achv")].find((a) =>
      a.textContent.includes("Funciona offline")
    );
    const det = offline.querySelector("details");
    expect(det.open).toBe(false);
    expect(det.querySelector("summary").textContent).toBe("Se não funcionar");
    expect(det.textContent).toMatch(/aberta com internet neste aparelho/);
  });
});
