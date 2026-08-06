import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
vi.mock("../../../services/statsService", () => ({
  leiturasDaObra: vi.fn(async () => []),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  registrarLeituraNoBanco: vi.fn(async () => {}),
  inicioSemana: (d) => d,
}));
import { useStore } from "../../../store/useStore";
import HistoricoModal from "../HistoricoModal";

const obra = {
  id: "1",
  name: "Berserk",
  tipo: "manga",
  chapter: 364,
  status: "finalizado",
  created_at: "2025-01-10T12:00:00.000Z",
  releituras: ["2026-05-01T00:00:00.000Z"],
  finalizacoes: ["2025-03-01T00:00:00.000Z"],
};

beforeEach(() => useStore.setState({ historicoObra: obra }));

describe("o diário mostra as duas pontas", () => {
  it("a leitura terminada traz começo e fim; a em curso, só o começo", async () => {
    render(<HistoricoModal />);
    await waitFor(() => screen.getByText(/1ª leitura/));
    const linhas = [...document.querySelectorAll(".hist-item.leitura")].map((e) => e.textContent);
    expect(linhas[1]).toContain("começou em 10/01/2025");
    expect(linhas[1]).toContain("terminou em 01/03/2025");
    expect(linhas[0]).toContain("começou em 01/05/2026");
    expect(linhas[0]).not.toContain("terminou");
  });
});
