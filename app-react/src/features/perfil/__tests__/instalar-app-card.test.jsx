import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, act } from "@testing-library/react";

let estado = { instalado: false, disponivel: false };
const pedir = vi.fn(async () => estado);

vi.mock("../../../lib/instalacaoPwa", () => ({
  observarInstalacaoPwa: (ouvir) => {
    ouvir(estado);
    return () => {};
  },
  pedirInstalacaoPwa: () => pedir(),
}));

import InstalarAppCard from "../config/InstalarAppCard";
import { buscarTermos } from "../config/termos";

afterEach(() => {
  cleanup();
  pedir.mockClear();
  estado = { instalado: false, disponivel: false };
});

// ---------- instalar o app fora do onboarding ----------
// Até aqui o único botão de instalar morava no onboarding, e quem passou
// dele não tinha porta nenhuma — no PC, menos ainda.
describe("o cartão de instalar em Configurações → Aparência", () => {
  it("com o pedido do navegador na mão, um toque instala", async () => {
    estado = { instalado: false, disponivel: true };
    render(<InstalarAppCard />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Instalar o Estanty" }));
    });
    expect(pedir).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("sem o pedido, o botão mostra o caminho à mão, com o do computador", async () => {
    render(<InstalarAppCard />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Como instalar" }));
    });
    expect(screen.getByRole("status").textContent).toMatch(/Chrome ou o Edge/);
  });

  it("já instalado, não oferece instalar de novo", () => {
    estado = { instalado: true, disponivel: false };
    render(<InstalarAppCard />);
    const botao = screen.getByRole("button", { name: "Você já está no aplicativo" });
    expect(botao.disabled).toBe(true);
    expect(screen.queryByRole("button", { name: /instalar/i })).toBeNull();
  });

  it("a busca das Configurações acha o cartão por “pc” e por “instalar”", () => {
    for (const texto of ["pc", "instalar", "launcher"]) {
      const achados = buscarTermos(texto, ["aparencia"]);
      expect(achados.map((t) => t.campo)).toContain("g-instalar");
    }
  });
});
