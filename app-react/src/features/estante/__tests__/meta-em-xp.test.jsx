import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";
import { _reiniciar } from "../../../lib/armazenamento";
import { useStore } from "../../../store/useStore";
import MetaBar from "../MetaBar";

// ---------- a meta contada em XP ----------
beforeEach(() => {
  _reiniciar();
  localStorage.clear();
  useStore.setState({
    meta: { alvo: 30, lidos: 120, semana: "2026-10-26" },
    obras: [{ id: "f", tipo: "filme" }],
    leituras: [{ obra_id: "f", delta: 120, created_at: new Date().toISOString() }],
  });
});
afterEach(cleanup);

describe("a régua da meta", () => {
  it("em XP, o filme de 120 minutos conta 10 e não bate a meta sozinho", () => {
    render(<MetaBar />);
    expect(screen.getByText("120 / 30")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Meta:/ }));
    fireEvent.click(screen.getByRole("button", { name: "em XP" }));
    fireEvent.blur(screen.getByLabelText("Quanto por semana"));
    expect(screen.getByText(/10 \/ 30\s*XP/)).toBeTruthy();
    expect(screen.queryByText("Meta batida!")).toBeNull();
  });
});
