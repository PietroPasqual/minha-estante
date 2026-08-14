import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { useStore } from "../../store/useStore";
import HomePage from "../HomePage";

// Só as barras interessam aqui: o resto da página vira dublê, e as
// seções adiadas também — sem isso o Suspense seguraria a árvore e o
// teste mediria a tela de "carregando…".
vi.mock("../../components/RailNav", () => ({ default: () => null }));
vi.mock("../../components/Masthead", () => ({ default: () => null }));
vi.mock("../../components/BottomNav", () => ({ default: () => null }));
vi.mock("../../components/Tagbar", () => ({ default: () => null }));
vi.mock("../../components/Tipbar", () => ({ default: () => null }));
vi.mock("../../features/estante/Toolbar", () => ({ default: () => null }));
vi.mock("../../features/estante/MetaBar", () => ({ default: () => null }));
vi.mock("../../features/estante/BarraSelecao", () => ({ default: () => null }));
vi.mock("../../features/estante/Estante", () => ({ default: () => null }));
vi.mock("../../features/social/Social", () => ({ default: () => <p>social aqui</p> }));
vi.mock("../../features/social/EstanteAmigo", () => ({ default: () => <p>estante do amigo</p> }));
vi.mock("../../features/perfil/Perfil", () => ({ default: () => <p>perfil aqui</p> }));
vi.mock("../../hooks/useTelaLarga", () => ({ useTelaLarga: () => false }));

// O `setState` do zustand MESCLA, e o `cleanup` do testing-library não
// toca na loja: sem zerar `amigoAberto` aqui, o amigo aberto num teste
// continuava aberto no seguinte, e o teste do Perfil media a estante do
// amigo achando que media o Perfil. Aconteceu.
const abrir = (estado = {}) => {
  useStore.setState({
    secao: "lib",
    obras: [],
    selecionadas: [],
    amigoAberto: null,
    amigoPerfilAberto: null,
    chatAberto: null,
    ...estado,
  });
  render(<HomePage />);
};

// A fileira de status da estante ("Todos · Lendo · Começar…") e a fileira
// social ("Amigos · Trilha") são coisas diferentes, e cada uma tem a sua
// `aria-label`.
const barraDaEstante = () => screen.queryByRole("tablist", { name: /Filtrar a estante/i });
const barraSocial = () => document.querySelector(".tabs-social, .subtabs, [data-abas-sociais]");

beforeEach(() => cleanup());

// ---------- cada seção mostra a barra dela, e só ela ----------
// A barra da estante aparecia no social também, como atalho de volta.
// Saiu a pedido do dono: lá ela ocupava uma linha inteira mostrando as
// contagens da estante em cima de uma lista de amigos, sem nenhuma aba
// marcada — a marca só acende na estante. Uma barra que não descreve o
// que está na tela e não diz onde se está.
describe("a barra de cada seção", () => {
  it("na estante, a fileira de status aparece", () => {
    abrir();
    expect(barraDaEstante()).toBeTruthy();
  });

  it("no social, a fileira de status da estante NÃO aparece", async () => {
    abrir({ secao: "social" });
    await waitFor(() => expect(screen.getByText("social aqui")).toBeTruthy());
    expect(barraDaEstante()).toBeNull();
  });

  // `EstanteAmigo` mora na seção social, e a `aba` filtra a estante de
  // QUEM ESTÁ VENDO — nunca a que está na tela. Mostrá-la ali seria pior
  // que no social: pareceria filtrar a estante do amigo.
  it("na estante de um amigo, também não", async () => {
    abrir({ secao: "social", amigoAberto: "u2" });
    await waitFor(() => expect(screen.getByText("estante do amigo")).toBeTruthy());
    expect(barraDaEstante()).toBeNull();
  });

  it("no perfil, nenhuma das duas", async () => {
    abrir({ secao: "perfil" });
    await waitFor(() => expect(screen.getByText("perfil aqui")).toBeTruthy());
    expect(barraDaEstante()).toBeNull();
    expect(barraSocial()).toBeNull();
  });
});
