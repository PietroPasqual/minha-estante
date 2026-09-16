import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, waitFor } from "@testing-library/react";

const listaPublica = vi.hoisted(() => vi.fn(async () => []));
vi.mock("../../../services/colecaoService", () => ({
  listaPublica: (...a) => listaPublica(...a),
}));

import ListaDestaqueCard from "../ListaDestaqueCard";
import { OCULTOS } from "../modulos";

// ---------- A lista em destaque ----------
// Lida pela porta PÚBLICA (`colecao_publica`), que só responde para
// `visibilidade = 'link'` — é isso que garante que a vitrine nunca
// mostra mais do que o link mostra.
//
// O caso que dá nome ao bloco é a lista DESPUBLICADA: o gatilho do banco
// só garante "era pública quando você escolheu", e despublicar acontece
// depois, noutra tela. Some para quem visita; vira aviso para o dono.

const SHARE = "11111111-1111-1111-1111-111111111111";
const item = (id, name) => ({ id, name, cover_url: null, colecao: "Clássicos" });

const montar = (props = {}) => render(<ListaDestaqueCard share={SHARE} ordem={null} {...props} />);

beforeEach(() => {
  vi.clearAllMocks();
  listaPublica.mockResolvedValue([]);
});
afterEach(cleanup);

describe("com uma lista publicada", () => {
  beforeEach(() => {
    listaPublica.mockResolvedValue([item("o1", "Berserk"), item("o2", "Vagabond")]);
  });

  it("o nome da pasta vira o título do módulo", async () => {
    montar();
    await waitFor(() => expect(screen.getByRole("heading", { name: "Clássicos" })).toBeTruthy());
  });

  it("as capas e o caminho para a lista inteira", async () => {
    montar();
    await waitFor(() => expect(screen.getByText("Berserk")).toBeTruthy());
    expect(screen.getByText("Vagabond")).toBeTruthy();
    const link = screen.getByRole("link", { name: /Ver a lista inteira \(2 obras\)/ });
    expect(link.getAttribute("href")).toContain(`?lista=${SHARE}`);
  });

  // Seis capas, e o resto continua contado no texto do link — que é
  // onde ele leva.
  it("mostra no máximo seis capas", async () => {
    const nomes = ["a", "b", "c", "d", "e", "f", "g", "h"];
    listaPublica.mockResolvedValue(nomes.map((n) => item(n, `Obra ${n}`)));
    const { container } = montar();
    await waitFor(() => expect(screen.getByText("Obra a")).toBeTruthy());
    expect(container.querySelectorAll(".lista-destaque-item")).toHaveLength(6);
    expect(screen.getByRole("link", { name: /8 obras/ })).toBeTruthy();
  });

  it("uma obra só não vira plural", async () => {
    listaPublica.mockResolvedValue([item("o1", "Berserk")]);
    montar();
    await waitFor(() => expect(screen.getByRole("link", { name: /1 obra/ })).toBeTruthy());
  });
});

describe("lista despublicada, apagada ou vazia", () => {
  it("some para quem visita", async () => {
    const { container } = montar();
    await waitFor(() => expect(listaPublica).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });

  // Sumir em silêncio para o dono seria ele continuar achando que a
  // vitrine está no ar.
  it("vira aviso para o dono", async () => {
    montar({ meu: true });
    await waitFor(() => expect(screen.getByText(/não está mais publicada por link/)).toBeTruthy());
  });

  it("falha de rede desenha o mesmo que lista vazia", async () => {
    listaPublica.mockRejectedValue(new Error("boom"));
    montar({ meu: true });
    await waitFor(() => expect(screen.getByText(/não está mais publicada por link/)).toBeTruthy());
  });
});

describe("quando o bloco nem é pedido", () => {
  it("sem lista escolhida", () => {
    montar({ share: null, meu: true });
    expect(listaPublica).not.toHaveBeenCalled();
  });

  it("com o módulo desligado", () => {
    montar({ ordem: [OCULTOS, "lista-destaque"], meu: true });
    expect(listaPublica).not.toHaveBeenCalled();
  });
});
