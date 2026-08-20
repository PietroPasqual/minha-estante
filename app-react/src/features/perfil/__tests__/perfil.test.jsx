import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";

// Serviços trocados por dublês: este teste verifica a INTERFACE (dados
// reais vindos do estado global), não a rede.
vi.mock("../../../services/socialService", () => ({
  outroLado: (amizade, meuId) => (amizade.de === meuId ? amizade.para : amizade.de),
  listarAmizades: vi.fn(async () => []),
  listarGrupos: vi.fn(async () => ({ grupos: [], membros: {} })),
  nomesDe: vi.fn(async () => ({})),
  totalVisitas: vi.fn(async () => 0),
  registrarVisita: vi.fn(),
}));

import { useStore } from "../../../store/useStore";
import Perfil from "../Perfil";

const obra = (p = {}) => ({
  id: "1",
  name: "Solo Leveling",
  chapter: 12,
  status: "lendo",
  favorite: true,
  tags: [],
  cover_url: null,
  link: "",
  rating: 9,
  tipo: "manga",
  updated_at: "2026-01-04T12:00:00.000Z",
  created_at: "2026-01-01T12:00:00.000Z",
  ...p,
});

describe("Perfil (seção própria)", () => {
  beforeEach(() => {
    useStore.setState({
      user: {
        id: "u1",
        email: "leitor@example.com",
        created_at: "2020-01-01T00:00:00.000Z",
        last_sign_in_at: "2026-01-01T00:00:00.000Z",
        user_metadata: { display_name: "Pietro" },
      },
      perfil: { username: "pietro_leitor", share_enabled: false, bio: "" },
      obras: [
        obra(),
        obra({ id: "2", name: "Anime X", tipo: "anime", status: "finalizado", favorite: false }),
      ],
      amizades: [{ id: "a1", de: "u1", para: "u2", status: "aceita" }],
      nomes: { u2: { nome: "Amigo Um", nick: "amigo1" } },
      atividade: {},
      naoLidas: [],
      secao: "perfil",
      abaPerfil: "perfil",
      carregando: false,
    });
  });
  afterEach(cleanup);

  it("mostra os dados reais do usuário na aba Perfil", () => {
    render(<Perfil />);
    expect(screen.getByText("Pietro")).toBeTruthy();
    expect(screen.getByText("Obras favoritas")).toBeTruthy();
    expect(screen.getByText("Amigo Um")).toBeTruthy();
    // uma obra favoritada (Solo Leveling) deve aparecer na vitrine.
    // Buscar pelo título sozinho traria também o card "Em exibição
    // agora", que lista a mesma obra por outro motivo — daí olhar
    // dentro da grade de favoritos.
    const grade = document.querySelector(".perfil-fav-grid");
    expect(grade.querySelector('[title="Editar Solo Leveling"]')).toBeTruthy();
  });

  it("troca para a aba Configurações e mostra o formulário da conta", () => {
    render(<Perfil />);
    fireEvent.click(screen.getByRole("tab", { name: "Configurações" }));
    expect(screen.getByLabelText("Nome de usuário")).toBeTruthy();
    expect(screen.getByLabelText("E-mail da conta")).toBeTruthy();
  });

  it("um atalho externo consegue abrir Configurações diretamente", () => {
    useStore.setState({ abaPerfil: "config" });
    render(<Perfil />);
    expect(screen.getByRole("tab", { name: "Configurações" }).getAttribute("aria-selected")).toBe(
      "true"
    );
    expect(screen.getByLabelText("Nome de usuário")).toBeTruthy();
  });
});
