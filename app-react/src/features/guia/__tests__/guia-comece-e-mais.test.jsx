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
import { estadoInicial, faltaComecar } from "../../../lib/comecePorAqui";
import { useStore } from "../../../store/useStore";

afterEach(() => {
  cleanup();
  useStore.setState({ obras: [], amizades: [] });
});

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

describe("Comece por aqui", () => {
  it("conta filme finalizado como progresso, e convite mandado como amigo", () => {
    const e = estadoInicial({
      obras: [{ chapter: 0, status: "finalizado" }],
      amizades: [{ status: "pendente" }],
    });
    expect(faltaComecar(e)).toBe(false);
  });

  it("aparece para quem está começando", () => {
    render(<GuiaModal />);
    expect(screen.getByRole("heading", { name: "Comece por aqui" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Adicionar" })).toBeTruthy();
  });

  it("some quando os três passos estão feitos", () => {
    useStore.setState({
      obras: [{ id: 1, chapter: 3, status: "lendo" }],
      amizades: [{ status: "aceita" }],
    });
    render(<GuiaModal />);
    expect(screen.queryByRole("heading", { name: "Comece por aqui" })).toBe(null);
  });

  it("o passo feito perde o botão", () => {
    useStore.setState({ obras: [{ id: 1, chapter: 0, status: "lendo" }] });
    render(<GuiaModal />);
    expect(screen.queryByRole("button", { name: "Adicionar" })).toBe(null);
    expect(screen.getByText("(feito)")).toBeTruthy();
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
