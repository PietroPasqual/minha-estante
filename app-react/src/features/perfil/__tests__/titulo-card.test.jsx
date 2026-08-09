import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("../../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../../../services/perfilService", () => ({
  buscarPerfil: vi.fn(async () => ({})),
  salvarPerfil: vi.fn(async (id, c) => c),
  salvarTitulo: vi.fn(async (id, titulo) => ({ user_id: id, titulo })),
}));

import * as perfilService from "../../../services/perfilService";
import { useStore } from "../../../store/useStore";
import TituloCard from "../TituloCard";
import { CONQUISTAS } from "../../../lib/conquistas";

const obra = (id) => ({
  id,
  name: "Obra " + id,
  chapter: 1,
  status: "lendo",
  tipo: "manga",
  tags: [],
  updated_at: "2026-01-01T12:00:00.000Z",
});

const montar = ({ obras = [], titulo = null } = {}) => {
  useStore.setState({
    obras,
    user: { id: "u1" },
    perfil: { user_id: "u1", titulo },
    amizades: [],
    grupos: [],
    mostrarArquivadas: false,
  });
  return render(<TituloCard />);
};

const chips = () => [...document.querySelectorAll(".titulo-chip")].map((b) => b.textContent);
const chip = (nome) => screen.getByRole("button", { name: nome });

beforeEach(() => {
  perfilService.salvarTitulo.mockClear();
});
afterEach(cleanup);

// ---------- o selo do cabeçalho passa a ser escolhido ----------
// Era a palavra "Leitor" escrita à mão. O que se pode escolher sai das
// conquistas já desbloqueadas, reaproveitando o NOME delas — o que faz a
// medalha aparecer todo dia, e não só na tela de estatísticas.
describe("a lista oferece o que já foi conquistado", () => {
  it("sem nada conquistado, só o padrão", () => {
    montar();
    expect(chips()).toEqual(["Leitor"]);
  });

  it("com uma obra, o primeiro título entra", () => {
    montar({ obras: [obra("1")] });
    expect(chips()).toContain("Primeira página");
  });

  it("o que ainda não foi conquistado não aparece", () => {
    montar({ obras: [obra("1")] });
    expect(chips()).not.toContain("Colecionador");
  });

  // Dizer quantas faltam transforma a lista curta numa promessa, em vez
  // de parecer que só existem estes.
  it("diz quantas conquistas faltam", () => {
    montar({ obras: [obra("1")] });
    const faltam = document.querySelector(".titulo-faltam").textContent;
    expect(faltam).toMatch(new RegExp(`${CONQUISTAS.length - 1}`));
  });
});

describe("escolher um título", () => {
  it("marca o escolhido e desmarca o resto", () => {
    montar({ obras: [obra("1")], titulo: "Primeira página" });
    expect(chip("Primeira página").getAttribute("aria-pressed")).toBe("true");
    expect(chip("Leitor").getAttribute("aria-pressed")).toBe("false");
  });

  it("clicar grava no perfil", async () => {
    montar({ obras: [obra("1")] });
    fireEvent.click(chip("Primeira página"));
    await waitFor(() => expect(perfilService.salvarTitulo).toHaveBeenCalledTimes(1));
    expect(perfilService.salvarTitulo).toHaveBeenCalledWith("u1", "Primeira página");
  });

  // `null` e não a palavra: guardar "Leitor" faria o valor depender de
  // ela continuar escrita igual no código.
  it("voltar ao padrão grava nulo", async () => {
    montar({ obras: [obra("1")], titulo: "Primeira página" });
    fireEvent.click(chip("Leitor"));
    await waitFor(() => expect(perfilService.salvarTitulo).toHaveBeenCalledWith("u1", null));
  });

  it("clicar no que já está em uso não grava nada", () => {
    montar({ obras: [obra("1")], titulo: "Primeira página" });
    fireEvent.click(chip("Primeira página"));
    expect(perfilService.salvarTitulo).not.toHaveBeenCalled();
  });
});

// ---------- um título não sobrevive ao que o justificava ----------
// Apagar obras derruba conquistas. Sem recalcular no desenho, o selo
// afirmaria algo que não é mais verdade.
describe("o direito de usar é recalculado no desenho", () => {
  it("título que não vale mais cai para o padrão", () => {
    // "Colecionador" pede 10 obras; a estante tem 1
    montar({ obras: [obra("1")], titulo: "Colecionador" });
    expect(chip("Leitor").getAttribute("aria-pressed")).toBe("true");
    expect(chips()).not.toContain("Colecionador");
  });
});

// ---------- a coluna pode ainda não existir ----------
// `titulo` é nova na tabela `perfis`. Quem não rodou o SQL vê o
// PostgREST recusar com 42703 — e "erro ao salvar" mandaria a pessoa
// procurar defeito onde não há.
describe("quando falta a migração do banco", () => {
  it("o aviso diz o que fazer, e não 'erro'", async () => {
    perfilService.salvarTitulo.mockRejectedValueOnce({
      code: "42703",
      message: "column perfis.titulo does not exist",
    });
    const toasts = [];
    useStore.setState({ mostrarToast: (m) => toasts.push(m) });
    montar({ obras: [obra("1")] });

    fireEvent.click(chip("Primeira página"));
    await waitFor(() => expect(toasts.length).toBeGreaterThan(0));
    expect(toasts[0]).toContain("titulo-perfil.sql");
  });

  it("outro erro qualquer avisa de outro jeito", async () => {
    perfilService.salvarTitulo.mockRejectedValueOnce(new Error("rede caiu"));
    const toasts = [];
    useStore.setState({ mostrarToast: (m) => toasts.push(m) });
    montar({ obras: [obra("1")] });

    fireEvent.click(chip("Primeira página"));
    await waitFor(() => expect(toasts.length).toBeGreaterThan(0));
    expect(toasts[0]).not.toContain("titulo-perfil.sql");
    expect(toasts[0]).toMatch(/não foi possível/i);
  });
});
