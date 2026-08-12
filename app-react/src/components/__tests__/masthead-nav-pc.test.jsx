import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";

vi.mock("../../services/perfilService", () => ({
  buscarPerfil: vi.fn(async () => null),
  salvarPerfil: vi.fn(async (id, c) => c),
  atualizarConta: vi.fn(async () => {}),
  nickDisponivel: vi.fn(async () => true),
  conferirSenha: vi.fn(async () => true),
  alternarEstantePublica: vi.fn(async () => ({})),
  salvarInscricaoPush: vi.fn(async () => {}),
}));
vi.mock("../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

import { useStore } from "../../store/useStore";
import Masthead from "../Masthead";

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "u1", email: "p@x.com", user_metadata: { display_name: "Pietro" } },
    perfil: { display_name: "Pietro" },
    obras: [],
    amizades: [],
    grupos: [],
    toast: null,
    streak: { atual: 0, hojeLido: false },
    secao: "feed",
    // fixo em português: o padrão real vem do idioma do navegador (ver
    // idiomaDoNavegador em lib/i18n.js), e o jsdom dos testes fala
    // "en-US" — sem isto, os textos em português abaixo quebrariam
    // toda vez que ninguém pedisse "en" de propósito.
    idioma: "pt",
    ...p,
  });

afterEach(cleanup);

// ---------- O BottomNav some no PC; o cabeçalho é a única navegação ----------
// Antes deste teste, só Feed e Perfil tinham atalho aqui — quem abria o
// Feed ou o Perfil pelo PC ficava sem caminho NENHUM de volta para a
// Estante (nem para o Social).
describe("o cabeçalho do PC dá os quatro caminhos", () => {
  it("Estante e Social aparecem, além de Feed e Perfil", () => {
    montar();
    render(<Masthead />);
    expect(screen.getByText("Estante")).toBeTruthy();
    expect(screen.getByText("Social")).toBeTruthy();
    expect(screen.getByText(/feed/i)).toBeTruthy();
    expect(screen.getByText(/perfil/i)).toBeTruthy();
  });

  it("Estante troca a seção para 'lib'", () => {
    montar();
    render(<Masthead />);
    fireEvent.click(screen.getByText("Estante"));
    expect(useStore.getState().secao).toBe("lib");
  });

  it("Social troca a seção para 'social'", () => {
    montar();
    render(<Masthead />);
    fireEvent.click(screen.getByText("Social"));
    expect(useStore.getState().secao).toBe("social");
  });

  it("convite de amizade parado aparece também no atalho do cabeçalho", () => {
    montar({
      amizades: [{ id: "a1", de: "amigo1", para: "u1", status: "pendente" }],
    });
    render(<Masthead />);
    const social = screen.getByText("Social").closest("button");
    expect(social.textContent).toContain("1");
  });

  it("sem convite parado, não mostra número nenhum", () => {
    montar();
    render(<Masthead />);
    const social = screen.getByText("Social").closest("button");
    expect(social.textContent.trim()).toBe("Social");
  });
});

// ---------- o seletor de idioma ----------
describe("o cabeçalho tem o seletor PT/EN", () => {
  it("em português, o botão mostra 'EN' — a língua que o toque leva", () => {
    montar({ idioma: "pt" });
    render(<Masthead />);
    expect(screen.getByText("EN")).toBeTruthy();
  });

  it("em inglês, o botão mostra 'PT' e o resto do cabeçalho já traduziu", () => {
    montar({ idioma: "en" });
    render(<Masthead />);
    expect(screen.getByText("PT")).toBeTruthy();
    expect(screen.getByText("Shelf")).toBeTruthy();
    expect(screen.getByText("Profile")).toBeTruthy();
  });

  it("tocar troca o idioma no estado", () => {
    montar({ idioma: "pt" });
    render(<Masthead />);
    fireEvent.click(screen.getByText("EN"));
    expect(useStore.getState().idioma).toBe("en");
  });
});
