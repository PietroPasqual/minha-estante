import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { renderHook, render, cleanup, waitFor, screen } from "@testing-library/react";

const pendentesDe = vi.hoisted(() => vi.fn());
vi.mock("../services/depoimentoService", () => ({ pendentesDe: (...a) => pendentesDe(...a) }));

import { useStore } from "../store/useStore";
import { useDepoimentosPendentes } from "./useDepoimentosPendentes";
import BottomNav from "../components/BottomNav";

// ---------- avisar no Perfil quando há depoimento para aprovar ----------
beforeEach(() => {
  vi.clearAllMocks();
  useStore.setState({ user: { id: "eu" }, depoimentosPendentes: 0, depoimentosVersao: 0 });
});
afterEach(cleanup);

describe("depoimentos esperando aprovação", () => {
  it("o gancho conta os pendentes da conta", async () => {
    pendentesDe.mockResolvedValue(2);
    renderHook(() => useDepoimentosPendentes());
    await waitFor(() => expect(useStore.getState().depoimentosPendentes).toBe(2));
    expect(pendentesDe).toHaveBeenCalledWith("eu");
  });

  it("moderar um depoimento faz contar de novo", async () => {
    pendentesDe.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    renderHook(() => useDepoimentosPendentes());
    await waitFor(() => expect(useStore.getState().depoimentosPendentes).toBe(1));
    useStore.getState().marcarDepoimentosMudaram();
    await waitFor(() => expect(useStore.getState().depoimentosPendentes).toBe(0));
  });

  it("a barra de baixo acende o ponto no Perfil", () => {
    useStore.setState({ depoimentosPendentes: 1, amizades: [], naoLidas: [], secao: "lib" });
    render(<BottomNav />);
    expect(screen.getByLabelText("Depoimento esperando sua aprovação")).toBeTruthy();
  });
});
