import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, waitFor } from "@testing-library/react";

const obrasDoAmigo = vi.hoisted(() => vi.fn(async () => []));
const listasDoPerfil = vi.hoisted(() => vi.fn(async () => []));
const listaDoPerfil = vi.hoisted(() => vi.fn(async () => []));

vi.mock("../../../services/socialService", () => ({
  obrasDoAmigo: (...a) => obrasDoAmigo(...a),
  outroLado: (a, m) => (a.de === m ? a.para : a.de),
}));
vi.mock("../../../services/colecaoService", () => ({
  listasDoPerfil: (...a) => listasDoPerfil(...a),
  listaDoPerfil: (...a) => listaDoPerfil(...a),
}));

import { useStore } from "../../../store/useStore";
import PerfilAmigo from "../PerfilAmigo";

const AMIGA = [{ de: "eu", para: "ana", status: "aceita" }];

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "eu" },
    amigoPerfilAberto: { id: "ana", nome: "Ana" },
    nomes: { ana: { nome: "Ana" } },
    amizades: AMIGA,
    seguindo: new Set(),
    fecharPerfilAmigo: vi.fn(),
    mostrarToast: vi.fn(),
    abrirEstanteAmigo: vi.fn(),
    abrirDenuncia: vi.fn(),
    alternarSeguir: vi.fn(),
    responderAmizade: vi.fn(),
    ...p,
  });

beforeEach(() => {
  vi.clearAllMocks();
  obrasDoAmigo.mockResolvedValue([]);
  listasDoPerfil.mockResolvedValue([]);
  listaDoPerfil.mockResolvedValue([]);
});
afterEach(cleanup);

// ---------- o cartão só existe quando há lista ----------
// Quem não publicou nenhuma não precisa de um cartão dizendo isso — e
// quem não rodou o supabase/listas-no-perfil.sql cai no mesmo caminho,
// porque a chamada falha e vira lista vazia. Nada aparece, e nada
// explica o que não há.
describe("o cartão de listas", () => {
  it("some quando a pessoa não publicou lista nenhuma", async () => {
    montar();
    const { container } = render(<PerfilAmigo />);
    await waitFor(() => expect(listasDoPerfil).toHaveBeenCalledWith("ana"));
    expect(container.textContent).not.toContain("Listas no perfil");
  });

  it("some também quando a consulta falha — inclusive antes de o SQL rodar", async () => {
    listasDoPerfil.mockRejectedValue({ code: "PGRST202" });
    montar();
    const { container } = render(<PerfilAmigo />);
    await waitFor(() => expect(listasDoPerfil).toHaveBeenCalled());
    expect(container.textContent).not.toContain("Listas no perfil");
  });

  it("mostra nome e contagem de cada lista", async () => {
    listasDoPerfil.mockResolvedValue([
      { nome: "Clássicos", itens: 7, capas: ["a.jpg", "b.jpg"] },
      { nome: "Para reler", itens: 1, capas: [] },
    ]);
    montar();
    const { container } = render(<PerfilAmigo />);

    await waitFor(() => expect(container.textContent).toContain("Clássicos"));
    expect(container.textContent).toContain("7 obras");
    // Singular, porque "1 obras" é o tipo de coisa que ninguém escreve
    // de propósito e todo mundo vê.
    expect(container.textContent).toContain("1 obra");
  });

  it("tocar na lista pede as obras dela; tocar de novo fecha", async () => {
    listasDoPerfil.mockResolvedValue([{ nome: "Clássicos", itens: 2, capas: [] }]);
    listaDoPerfil.mockResolvedValue([
      { id: "o1", name: "Berserk", cover_url: null },
      { id: "o2", name: "Vagabond", cover_url: null },
    ]);
    montar();
    const { container, getByText } = render(<PerfilAmigo />);
    await waitFor(() => expect(container.textContent).toContain("Clássicos"));

    fireEvent.click(getByText("Clássicos"));
    await waitFor(() => expect(container.textContent).toContain("Berserk"));
    expect(listaDoPerfil).toHaveBeenCalledWith("ana", "Clássicos");

    fireEvent.click(getByText("Clássicos"));
    await waitFor(() => expect(container.textContent).not.toContain("Berserk"));
  });
});

// ---------- a lista não é mais aberta que a estante ----------
// Ela é um RECORTE da estante, e um recorte não pode alcançar mais
// gente que o inteiro. Quem não pode ver a estante nem chega a pedir as
// listas — a regra vale no banco (`pode_ver_estante`), e a tela não
// gasta a ida.
describe("quem não vê a estante não vê as listas", () => {
  it("estranho com estante fechada: nem pergunta", async () => {
    montar({ amizades: [], nomes: { ana: { nome: "Ana" } } });
    const { container } = render(<PerfilAmigo />);

    await waitFor(() => expect(container.textContent).toContain("mantém a estante fechada"));
    expect(listasDoPerfil).not.toHaveBeenCalled();
    expect(obrasDoAmigo).not.toHaveBeenCalled();
  });

  it("estante pública abre as listas para quem não é amigo", async () => {
    listasDoPerfil.mockResolvedValue([{ nome: "Clássicos", itens: 3, capas: [] }]);
    montar({
      amizades: [],
      nomes: { ana: { nome: "Ana", estanteVisivel: "publico" } },
    });
    const { container } = render(<PerfilAmigo />);

    await waitFor(() => expect(container.textContent).toContain("Clássicos"));
  });

  it("privado fecha até para a amiga", async () => {
    montar({ nomes: { ana: { nome: "Ana", estanteVisivel: "privado" } } });
    const { container } = render(<PerfilAmigo />);

    await waitFor(() => expect(container.textContent).toContain("mantém a estante fechada"));
    expect(listasDoPerfil).not.toHaveBeenCalled();
  });
});
