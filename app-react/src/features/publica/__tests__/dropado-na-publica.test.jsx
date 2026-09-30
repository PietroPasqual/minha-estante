import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, screen, waitFor } from "@testing-library/react";

const estantePublica = vi.hoisted(() => vi.fn());
vi.mock("../../../services/publicaService", () => ({
  estantePublica: (...a) => estantePublica(...a),
  aparenciaPublica: vi.fn(async () => null),
}));
vi.mock("../../../services/socialService", () => ({
  registrarVisitaShare: vi.fn(async () => {}),
}));

import EstantePublica from "../EstantePublica";

// ---------- a obra dropada continua no link público ----------
// Dropado não é arquivar: a `estante_publica` deixa de fora só a
// `_arquivada`, e a dropada aparece com o rótulo e a cor dela — a
// pílula tem texto branco fixo, e sem a regra de fundo o rótulo
// sumiria no papel claro (ver status-css.test.js).
afterEach(cleanup);

const obra = (name, extra = {}) => ({
  id: name,
  name,
  status: "lendo",
  chapter: 1,
  tipo: "manga",
  tags: [],
  dono: "Fulano",
  updated_at: "2026-01-01T00:00:00Z",
  ...extra,
});

describe("estante pública", () => {
  it("mostra a obra dropada com a pílula do Dropado", async () => {
    estantePublica.mockResolvedValue([
      obra("Berserk", { status: "dropado", chapter: 120 }),
      obra("Vagabond", { status: "comecar", chapter: 0 }),
    ]);
    const { container } = render(<EstantePublica shareId="s1" />);
    await waitFor(() => expect(screen.getByText("Berserk")).toBeTruthy());

    const pilula = container.querySelector(".card.st-dropado .status-static.dropado");
    expect(pilula).toBeTruthy();
    expect(pilula.textContent).toBe("Dropado");
    expect(container.querySelector(".status-static.comecar").textContent).toBe("Fila");
  });
});
