import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, cleanup, act } from "@testing-library/react";
import { _reiniciar } from "../../lib/armazenamento";
import { useStore } from "../../store/useStore";
import { calarAvisoDeCapas } from "../../hooks/useAvisoDeCapas";
import HomePage from "../HomePage";

// ---------- uma faixa de cada vez, em cima da estante ----------
// O aviso de capas e a dica da `Tipbar` têm o mesmo desenho tracejado, e
// juntos abriam a estante com duas faixas empilhadas antes da primeira
// obra. O aviso AGE (busca as capas) e a dica só ensina: a dica espera.
//
// O resto da página vira dublê, de propósito — o que se mede aqui é a
// REGRA de quem aparece, e não o desenho de cada faixa.
vi.mock("../../components/RailNav", () => ({ default: () => null }));
vi.mock("../../components/Masthead", () => ({ default: () => null }));
vi.mock("../../components/BottomNav", () => ({ default: () => null }));
vi.mock("../../components/Tagbar", () => ({ default: () => null }));
vi.mock("../../components/Tipbar", () => ({ default: () => <p>dica aqui</p> }));
vi.mock("../../components/AvisoCapas", () => ({ default: () => <p>aviso de capas aqui</p> }));
vi.mock("../../components/AvisoPresas", () => ({ default: () => <p>aviso de presas aqui</p> }));
vi.mock("../../features/estante/Toolbar", () => ({ default: () => null }));
vi.mock("../../features/estante/MetaBar", () => ({ default: () => null }));
vi.mock("../../features/estante/FiltroMidia", () => ({ default: () => null }));
vi.mock("../../features/estante/BarraSelecao", () => ({ default: () => null }));
vi.mock("../../features/estante/Estante", () => ({ default: () => null }));
vi.mock("../../hooks/useTelaLarga", () => ({ useTelaLarga: () => false }));

const sem = (id) => ({ id, name: "Obra " + id, cover_url: null, tags: [] });
const com = (id) => ({ id, name: "Obra " + id, cover_url: "https://x.test/c.jpg", tags: [] });

const abrir = (estado = {}) => {
  useStore.setState({
    secao: "lib",
    selecionadas: [],
    amigoAberto: null,
    capasQuebradas: {},
    preenchendoCapas: null,
    presasNaFila: 0,
    ...estado,
  });
  render(<HomePage />);
};

beforeEach(() => {
  _reiniciar();
  localStorage.clear();
});
afterEach(cleanup);

describe("a dica espera o aviso de capas", () => {
  it("com três ou mais obras sem capa, só o aviso aparece", async () => {
    abrir({ obras: [sem("1"), sem("2"), sem("3")] });
    expect(await screen.findByText("aviso de capas aqui")).toBeTruthy();
    expect(screen.queryByText("dica aqui")).toBeNull();
  });

  it("sem o que avisar, a dica aparece", () => {
    abrir({ obras: [sem("1"), com("2"), com("3")] });
    expect(screen.getByText("dica aqui")).toBeTruthy();
  });

  it("durante a busca de capas, a dica continua esperando", () => {
    abrir({ obras: [sem("1")], preenchendoCapas: { feitas: 1, total: 9 } });
    expect(screen.queryByText("dica aqui")).toBeNull();
  });

  // O ✕ do aviso é da pessoa: calado, a dica volta no mesmo instante,
  // sem recarregar a página.
  it("calado o aviso, a dica volta na hora", () => {
    abrir({ obras: [sem("1"), sem("2"), sem("3")] });
    expect(screen.queryByText("dica aqui")).toBeNull();
    act(() => calarAvisoDeCapas());
    expect(screen.getByText("dica aqui")).toBeTruthy();
  });

  // Dado em risco não entra na fila: o aviso das alterações não enviadas
  // aparece sempre, e a dica segue a regra das capas.
  it("o alerta de alterações não enviadas não cede a vez a ninguém", async () => {
    abrir({ obras: [sem("1"), com("2"), com("3")], presasNaFila: 2 });
    expect(await screen.findByText("aviso de presas aqui")).toBeTruthy();
    expect(screen.getByText("dica aqui")).toBeTruthy();
  });
});
