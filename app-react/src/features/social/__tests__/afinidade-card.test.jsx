import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import AfinidadeCard from "../AfinidadeCard";

// ---------- "Vocês dois" no perfil de um amigo ----------
const o = (id, name, extra = {}) => ({ id, name, tipo: "manga", status: "lendo", ...extra });

afterEach(cleanup);

describe("AfinidadeCard", () => {
  it("diz quantas obras e favoritas os dois têm em comum, com as capas", () => {
    useStore.setState({
      obras: [o("m1", "Berserk", { favorite: true }), o("m2", "Monster")],
    });
    render(
      <AfinidadeCard
        nome="Ana"
        obrasDele={[o("d1", "Berserk", { favorite: true }), o("d2", "Monster"), o("d3", "Dune")]}
      />
    );
    expect(screen.getByText("2 obras em comum · 1 favorita de vocês dois")).toBeTruthy();
    expect(document.querySelectorAll(".perfil-destaque-item")).toHaveLength(1);
  });

  it("some quando não há nada em comum", () => {
    useStore.setState({ obras: [o("m1", "Berserk")] });
    const { container } = render(<AfinidadeCard nome="Ana" obrasDele={[o("d1", "Dune")]} />);
    expect(container.innerHTML).toBe("");
  });
});
