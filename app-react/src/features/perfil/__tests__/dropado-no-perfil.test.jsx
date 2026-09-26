import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";

const lerFonte = vi.fn();
vi.mock("../../../services/importService", () => ({
  lerFonte: (...a) => lerFonte(...a),
  importarObras: vi.fn(async () => ({ criadas: [], falhas: 0 })),
}));

import { useStore } from "../../../store/useStore";
import { agruparStats } from "../statsPerfil";
import StatsCard from "../StatsCard";
import ImportarModal from "../ImportarModal";

// ---------- Dropado nas estatísticas e na importação ----------
// Dropado continua visível em tudo que mostra a estante — e as
// estatísticas do perfil são uma dessas telas. A importação é por onde
// ele mais entra: DROPPED de fora vira `dropado`, e não mais em pausa
// arquivada (D4).

const obra = (p = {}) => ({
  id: Math.random().toString(36).slice(2),
  name: "Obra",
  tipo: "manga",
  status: "lendo",
  tags: [],
  favorite: false,
  rating: null,
  ...p,
});

afterEach(cleanup);

describe("estatísticas do perfil", () => {
  it("contam o Dropado, e o total bate com a estante", () => {
    const r = agruparStats(
      [obra({ status: "dropado" }), obra({ status: "dropado" }), obra({ status: "lendo" })],
      ["manga"]
    );
    expect(r.porStatus.dropado).toBe(2);
    expect(Object.values(r.porStatus).reduce((a, b) => a + b, 0)).toBe(r.total);
  });

  // Dropado não é arquivar: a obra dropada conta como ativa, e a
  // arquivada continua sendo outra coisa.
  it("dropada não é arquivada", () => {
    const r = agruparStats(
      [obra({ status: "dropado" }), obra({ status: "em_pausa", tags: ["_arquivada"] })],
      ["manga"]
    );
    expect(r.porStatus.dropado).toBe(1);
    expect(r.arquivadas).toBe(1);
  });

  it("o cartão mostra o Dropado na legenda, com a cor dele", () => {
    useStore.setState({ abrirStats: () => {} });
    const dados = agruparStats(
      [obra({ status: "dropado" }), obra({ status: "comecar" })],
      ["manga"]
    );
    const { container } = render(
      <StatsCard titulo="Mangás" dados={dados} tipoRef={{ tipo: "manga" }} mostrarBotao={false} />
    );
    const linhas = [...container.querySelectorAll(".perfil-legend-row")].map((l) => l.textContent);
    expect(linhas).toContain("Dropado1");
    expect(linhas).toContain("Fila1");
    expect(container.querySelector(".perfil-bar-seg.terracota")).toBeTruthy();
  });
});

describe("a prévia da importação", () => {
  const entrada = (extra = {}) => ({
    fonte: "anilist",
    idExterno: "1",
    titulo: "Berserk",
    titulos: ["Berserk"],
    tipo: "manga",
    statusExterno: "DROPPED",
    progresso: 120,
    total: 374,
    nota: 0,
    pub: null,
    capa: null,
    notas: "",
    ...extra,
  });

  beforeEach(() => lerFonte.mockReset());

  it("mostra a largada como Dropado, com o progresso de lá", async () => {
    lerFonte.mockResolvedValue([entrada()]);
    useStore.setState({ user: { id: "u1" }, obras: [], setObras: vi.fn(), mostrarToast: vi.fn() });
    render(<ImportarModal onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText(/usuário no AniList/i), { target: { value: "fulano" } });
    fireEvent.click(screen.getByRole("button", { name: /Ver prévia/i }));
    await waitFor(() => expect(screen.getByText(/Dropado · 120\/374 cap\./)).toBeTruthy(), {
      timeout: 3000,
    });
  });
});
