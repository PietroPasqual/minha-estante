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
  // O diário exibe o dia local; os dados do teste precisam definir esse dia.
  created_at: new Date(2025, 0, 10, 12).toISOString(),
  releituras: [new Date(2026, 4, 1, 12).toISOString()],
  finalizacoes: [new Date(2025, 2, 1, 12).toISOString()],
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
