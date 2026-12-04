import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

const estantePublica = vi.hoisted(() => vi.fn());
vi.mock("../../../services/publicaService", () => ({
  estantePublica: (...a) => estantePublica(...a),
  aparenciaPublica: vi.fn(async () => null),
}));
vi.mock("../../../services/socialService", () => ({
  registrarVisitaShare: vi.fn(async () => {}),
}));

import EstantePublica from "../EstantePublica";

// ---------- a vista Capas da estante pública ----------
// Item UI 04 de `docs/VALIDACAO-UX-UI.md`: quem recebe o link vê a
// estante como vitrine — só os pôsteres, a nota num canto, o nome no
// `figcaption`. Nada de capítulo, status ou barra de progresso.
afterEach(cleanup);

const obra = (name, extra = {}) => ({
  id: name,
  name,
  status: "lendo",
  chapter: 12,
  last_chapter: 40,
  tipo: "manga",
  tags: [],
  dono: "Fulano",
  updated_at: "2026-01-01T00:00:00Z",
  ...extra,
});

describe("a vista Capas da estante pública", () => {
  it("mostra só capas, com a nota e o nome de cada uma", async () => {
    estantePublica.mockResolvedValue([
      obra("Berserk", { rating: 10 }),
      obra("Duna", { tipo: "livro", rating: null }),
    ]);
    const { container } = render(<EstantePublica shareId="s1" />);
    await waitFor(() => expect(container.querySelector(".cards")).toBeTruthy());

    fireEvent.click(screen.getByRole("radio", { name: "Capas" }));

    const capas = container.querySelector(".pub-capas");
    expect(capas).toBeTruthy();
    const nomes = [...capas.querySelectorAll("figcaption")].map((n) => n.textContent);
    expect(nomes).toEqual(["Berserk", "Duna"]);
    // a nota só onde há nota, e lida por extenso
    const notas = capas.querySelectorAll(".pub-poster-nota");
    expect(notas).toHaveLength(1);
    expect(notas[0].textContent).toBe("Nota ★ 10 de 10");
    // vitrine não é planilha: nada de capítulo nem de progresso
    expect(capas.querySelector(".cap-num-static, .pub-tile-prog, .progress")).toBeNull();
    // obra sem imagem ganha a capa tipográfica, com o rótulo do tipo
    expect(capas.querySelector(".capa-tipografica .capa-tipo")?.textContent).toBe("Mangá");
  });
});
