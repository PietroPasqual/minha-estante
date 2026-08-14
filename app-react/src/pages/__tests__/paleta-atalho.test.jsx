import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { useStore } from "../../store/useStore";
import HomePage from "../HomePage";

// A HomePage arrasta a estante inteira. Os filhos pesados viram dublê:
// o que este arquivo testa é o ATALHO, não o que há dentro deles.
vi.mock("../../components/RailNav", () => ({ default: () => null }));
vi.mock("../../components/Masthead", () => ({ default: () => null }));
vi.mock("../../components/Tabs", () => ({ default: () => null }));
vi.mock("../../components/TabsSocial", () => ({ default: () => null }));
vi.mock("../../components/BottomNav", () => ({ default: () => null }));
vi.mock("../../components/Tagbar", () => ({ default: () => null }));
vi.mock("../../components/Tipbar", () => ({ default: () => null }));
vi.mock("../../features/estante/Toolbar", () => ({ default: () => null }));
vi.mock("../../features/estante/MetaBar", () => ({ default: () => null }));
vi.mock("../../features/estante/BarraSelecao", () => ({ default: () => null }));
vi.mock("../../features/estante/Estante", () => ({
  default: () => <input aria-label="busca de mentira" />,
}));

// `useTelaLarga` lê `matchMedia`, que o jsdom não tem. Aqui ele é a
// chave do teste: a paleta é do PC, e no celular nem pode ser montada.
let larga = true;
vi.mock("../../hooks/useTelaLarga", () => ({ useTelaLarga: () => larga }));

const abrir = () => {
  useStore.setState({ secao: "lib", obras: [], selecionadas: [] });
  render(<HomePage />);
};

const paleta = () => document.querySelector(".paleta");
const teclar = (key, extra = {}, alvo = window) => fireEvent.keyDown(alvo, { key, ...extra });

beforeEach(() => {
  cleanup();
  larga = true;
});

describe("o atalho que abre a paleta", () => {
  it("Ctrl+K abre", () => {
    abrir();
    expect(paleta()).toBeNull();
    teclar("k", { ctrlKey: true });
    expect(paleta()).toBeTruthy();
  });

  it("⌘K abre, para quem está no Mac", () => {
    abrir();
    teclar("k", { metaKey: true });
    expect(paleta()).toBeTruthy();
  });

  it("a barra sozinha abre", () => {
    abrir();
    teclar("/");
    expect(paleta()).toBeTruthy();
  });

  it("o mesmo atalho fecha", () => {
    abrir();
    teclar("k", { ctrlKey: true });
    expect(paleta()).toBeTruthy();
    teclar("k", { ctrlKey: true });
    expect(paleta()).toBeNull();
  });
});

// ---------- o porteiro da barra ----------
// `/` é um caractere: dentro de um campo ela é o que a pessoa quis
// digitar. Abrir a paleta ali roubaria a tecla da busca, do nome da obra
// e do chat — e a barra sumiria do texto, sem explicação nenhuma.
describe("digitando, a barra continua sendo uma barra", () => {
  it("dentro de um campo, a barra NÃO abre a paleta", () => {
    abrir();
    const campo = screen.getByLabelText("busca de mentira");
    campo.focus();
    teclar("/", {}, campo);
    expect(paleta()).toBeNull();
  });

  // O ⌘K não precisa de porteiro: com modificador ele não é um caractere
  // que alguém queria escrever. E é justamente dentro da busca que dá
  // vontade de chamar a paleta.
  it("dentro de um campo, o Ctrl+K abre do mesmo jeito", () => {
    abrir();
    const campo = screen.getByLabelText("busca de mentira");
    campo.focus();
    teclar("k", { ctrlKey: true }, campo);
    expect(paleta()).toBeTruthy();
  });
});

// ---------- ela é do PC ----------
// No celular não há teclado físico para o atalho, e o `.bottom-nav` já é
// o caminho curto. Escondê-la por CSS a deixaria montada, assinando a
// loja e redesenhando junto para nunca aparecer — que é o motivo de o
// `useTelaLarga` existir.
describe("no celular a paleta não existe", () => {
  it("nem montada, nem alcançável pelo atalho", () => {
    larga = false;
    abrir();
    teclar("k", { ctrlKey: true });
    teclar("/");
    expect(paleta()).toBeNull();
  });
});
