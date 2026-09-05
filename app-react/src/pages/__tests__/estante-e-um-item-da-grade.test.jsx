import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { useStore } from "../../store/useStore";
import HomePage from "../HomePage";

vi.mock("../../components/RailNav", () => ({ default: () => null }));
vi.mock("../../components/Masthead", () => ({ default: () => null }));
vi.mock("../../components/BottomNav", () => ({ default: () => null }));
vi.mock("../../components/Tagbar", () => ({ default: () => null }));
vi.mock("../../components/Tipbar", () => ({ default: () => null }));
vi.mock("../../features/estante/Toolbar", () => ({ default: () => null }));
vi.mock("../../features/estante/MetaBar", () => ({ default: () => null }));
vi.mock("../../features/estante/BarraSelecao", () => ({ default: () => null }));

// ---------- o dublê imita o que a estante tem de perigoso ----------
// Dentro de uma pasta a `Estante` devolve TRÊS irmãos num fragmento: o
// cabeçalho da pasta, o painel de quem vê a lista e os cards. É essa
// forma que o teste precisa, não o conteúdo — por isso um dublê, e não a
// estante inteira com loja e serviços atrás.
vi.mock("../../features/estante/Estante", () => ({
  default: () => (
    <>
      <div className="pasta-header">HOMEM ARANHA</div>
      <div className="pasta-publicar">Quem vê esta lista</div>
      <div className="cards">obras</div>
    </>
  ),
}));

beforeEach(() => cleanup());

// ---------- o defeito que uma foto do monitor mostrou ----------
// Acima de 1600px o `.estante-com-contexto` vira uma grade de duas
// colunas: a estante à esquerda, a coluna "Continuar" à direita. Com a
// estante devolvendo um FRAGMENTO, os irmãos dela viram itens da grade
// por conta própria — e a grade os distribui pelas colunas que tem.
//
// Na tela: o painel "Quem vê esta lista" ia parar na coluna da direita,
// no lugar do contexto, e os cards começavam uma fileira abaixo dele,
// com um vão preto de ~250px entre o cabeçalho da pasta e a primeira
// obra.
//
// O jsdom não tem grade nem layout, então o que dá para guardar é a
// FORMA da árvore: a estante inteira é um filho só do invólucro, seja
// ela um elemento ou dez. Uma grade não tem como espalhar por colunas o
// que é um item só.
describe("a estante é UM item da grade, mesmo devolvendo vários irmãos", () => {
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

  // Um, e não três. Sem o invólucro esta contagem dava 3 — e cada um
  // desses três ocuparia uma célula da grade de duas colunas.
  // (A coluna de contexto não entra aqui: o jsdom não tem `matchMedia`,
  // então o `useTelaLarga` do `HomePage` a considera não montável.)
  it("a grade recebe UM filho, e não os irmãos da estante", () => {
    abrir();
    const grade = document.querySelector(".estante-com-contexto");
    expect(document.querySelector(".cards"), "o dublê não foi desenhado").toBeTruthy();
    expect(grade.children.length).toBe(1);
  });

  it("esse pai é o invólucro, e ele é filho do que vira grade", () => {
    abrir();
    const pai = document.querySelector(".cards").parentElement;
    expect(pai.className).toContain("estante-coluna");
    expect(pai.parentElement.className).toContain("estante-com-contexto");
  });

  // A coluna de contexto é o OUTRO item, e é a única companhia que o
  // invólucro pode ter ali: qualquer terceiro filho volta a ocupar uma
  // célula da grade por conta própria.
  it("o que vira grade não ganha filho solto", () => {
    abrir();
    const grade = document.querySelector(".estante-com-contexto");
    for (const filho of grade.children) {
      expect(
        ["estante-coluna", "coluna-contexto"].some((c) => filho.className.toString().includes(c)),
        `filho solto na grade: ${filho.className}`
      ).toBe(true);
    }
  });
});
