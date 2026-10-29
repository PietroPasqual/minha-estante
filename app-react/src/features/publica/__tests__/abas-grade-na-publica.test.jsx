import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, waitFor, fireEvent } from "@testing-library/react";

const estantePublica = vi.hoisted(() => vi.fn());
vi.mock("../../../services/publicaService", () => ({
  estantePublica: (...a) => estantePublica(...a),
  aparenciaPublica: vi.fn(async () => null),
}));
vi.mock("../../../services/socialService", () => ({
  registrarVisitaShare: vi.fn(async () => {}),
}));

import { useStore } from "../../../store/useStore";
import EstantePublica from "../EstantePublica";

// ---------- abas, grade e o que vocês têm em comum ----------
// A estante pública era uma lista só, de até 700 obras, com uma busca
// por texto. Quem recebe o link quer ver o que a pessoa lê agora, só as
// favoritas, ou as capas. Tudo já desceu na única chamada: filtrar aqui
// não custa nada ao banco.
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

const ACERVO = [
  obra("Berserk", { favorite: true }),
  obra("Vinland Saga", { status: "finalizado" }),
  obra("Vagabond", { status: "comecar" }),
];

const titulos = () => screen.queryAllByRole("heading", { level: 3 }).map((h) => h.textContent);

const montar = async (estado = {}) => {
  useStore.setState({ user: null, perfil: null, obras: [], importarDoAmigo: vi.fn(), ...estado });
  estantePublica.mockResolvedValue(ACERVO);
  render(<EstantePublica shareId="abc" />);
  await waitFor(() => expect(titulos()).toHaveLength(3));
};

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("as abas da estante pública", () => {
  it("“Lendo” mostra só o que a pessoa lê agora", async () => {
    await montar();
    fireEvent.click(screen.getByRole("tab", { name: /^Lendo/ }));
    expect(titulos()).toEqual(["Berserk"]);
  });

  it("“★ Favoritos” mostra só as favoritas", async () => {
    await montar();
    fireEvent.click(screen.getByRole("tab", { name: /Favoritos/ }));
    expect(titulos()).toEqual(["Berserk"]);
  });

  it("aba sem nenhuma obra não aparece", async () => {
    await montar();
    expect(screen.queryByRole("tab", { name: /Dropados/ })).toBeNull();
    expect(screen.queryByRole("tab", { name: /Em pausa/ })).toBeNull();
  });
});

describe("a grade da estante pública", () => {
  it("troca os cartões pelas capas", async () => {
    await montar();
    fireEvent.click(screen.getByRole("radio", { name: "Grade" }));
    expect(document.querySelectorAll(".pub-tile")).toHaveLength(3);
    expect(document.querySelector(".cards")).toBeNull();
  });
});

describe("quem abre o link logado", () => {
  it("vê quantas obras tem em comum", async () => {
    await montar({
      user: { id: "visitante" },
      perfil: { share_id: "outro" },
      obras: [{ id: "m1", name: "Berserk", tipo: "manga", chapter: 300 }],
    });
    expect(screen.getByText(/1 obra em comum com você/)).toBeTruthy();
  });

  it("leva para a própria Fila o que ainda não tem, e vê onde está no que já tem", async () => {
    const importarDoAmigo = vi.fn();
    await montar({
      user: { id: "visitante" },
      perfil: { share_id: "outro" },
      obras: [{ id: "m1", name: "Berserk", tipo: "manga", chapter: 300 }],
      importarDoAmigo,
    });
    expect(screen.getByText("✓ você: cap. 300")).toBeTruthy();
    const botoes = screen.getAllByRole("button", { name: "＋ Fila" });
    expect(botoes).toHaveLength(2);
    fireEvent.click(botoes[0]);
    expect(importarDoAmigo).toHaveBeenCalledWith(
      expect.objectContaining({ id: "Vinland Saga" }),
      null
    );
  });

  it("o dono vendo o próprio link não ganha botão nem “em comum”", async () => {
    await montar({
      user: { id: "dono" },
      perfil: { share_id: "abc" },
      obras: ACERVO,
    });
    expect(screen.queryByText(/em comum/)).toBeNull();
    expect(screen.queryByRole("button", { name: "＋ Fila" })).toBeNull();
  });

  it("quem não está logado não vê nada disso", async () => {
    await montar();
    expect(screen.queryByText(/em comum/)).toBeNull();
    expect(screen.queryByRole("button", { name: "＋ Fila" })).toBeNull();
  });
});
