import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import { useStore } from "../../store/useStore";
import HomePage from "../HomePage";

// ---------- por que o rail e o cabeçalho ficam de pé aqui ----------
// Este teste é sobre ORDEM: o atalho tem de vir antes deles. Trocá-los por
// dublês vazios apagaria justamente o que ele existe para pular, e o teste
// passaria mesmo com o atalho no fim da página.
vi.mock("../../components/Tagbar", () => ({ default: () => null }));
vi.mock("../../components/Tipbar", () => ({ default: () => null }));
vi.mock("../../features/estante/MetaBar", () => ({ default: () => null }));
vi.mock("../../features/estante/BarraSelecao", () => ({ default: () => null }));
vi.mock("../../features/estante/Estante", () => ({ default: () => null }));
vi.mock("../../features/social/Social", () => ({ default: () => <p>social aqui</p> }));
vi.mock("../../features/perfil/Perfil", () => ({ default: () => <p>perfil aqui</p> }));
vi.mock("../../hooks/useTelaLarga", () => ({ useTelaLarga: () => false }));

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
  return render(<HomePage />);
};

const atalho = () => screen.getByRole("link", { name: /pular para o conteúdo/i });
const conteudo = () => document.getElementById("conteudo");

beforeEach(() => cleanup());

// ---------- a primeira parada do Tab ----------
// Quem navega por teclado passava pelo rail inteiro (ou pelo cabeçalho)
// antes de chegar ao que veio ver — e de novo a cada troca de tela.
describe("o atalho de teclado", () => {
  it("é o primeiro elemento focável da página", () => {
    const { container } = abrir();
    const app = container.querySelector("#app-view");
    const focaveis = app.querySelectorAll("a[href], button, input, select, textarea");
    expect(focaveis[0]).toBe(atalho());
  });

  it("é o primeiro filho do `#app-view`, antes do rail e do cabeçalho", () => {
    const { container } = abrir();
    expect(container.querySelector("#app-view").firstElementChild).toBe(atalho());
  });

  // Existe uma tentação de escondê-lo com `display: none` até o foco. Aí
  // ele sai da ordem do Tab e não existe para ninguém — o CSS é quem
  // resolve isso, e há teste próprio para a regra.
  it("está na árvore desde o começo, e não só depois do foco", () => {
    abrir();
    expect(atalho()).toBeTruthy();
  });

  it("aponta para o conteúdo da página", () => {
    abrir();
    expect(atalho().getAttribute("href")).toBe("#conteudo");
    expect(conteudo().tagName).toBe("MAIN");
  });
});

describe("o destino", () => {
  // Sem `tabIndex`, um `<main>` não recebe foco: o atalho rolaria a
  // página e deixaria o teclado exatamente onde estava.
  it("pode receber foco sem entrar na ordem do Tab", () => {
    abrir();
    expect(conteudo().getAttribute("tabindex")).toBe("-1");
  });

  it("acionar o atalho move o foco para lá", () => {
    abrir();
    fireEvent.click(atalho());
    expect(document.activeElement).toBe(conteudo());
  });

  // O `#conteudo` grudaria na URL, e a camada de rota carrega o
  // `location.hash` em toda entrada que empilha — um toque no atalho
  // deixaria `#conteudo` colado em cada endereço da visita.
  it("e não deixa o `#conteudo` colado no endereço", () => {
    abrir();
    // `fireEvent.click` devolve `false` quando o `preventDefault` foi
    // chamado: é o único jeito de ver isso no jsdom.
    expect(fireEvent.click(atalho())).toBe(false);
  });
});

// ---------- trocar de seção manda o foco para o conteúdo ----------
// Sem isto o teclado continua num botão de menu que já não descreve a
// tela, e o leitor de tela não anuncia que a página inteira mudou.
describe("ao trocar de seção", () => {
  it("o foco vai para o conteúdo", async () => {
    abrir();
    await act(async () => useStore.setState({ secao: "perfil" }));
    expect(document.activeElement).toBe(conteudo());
  });

  it("vale para qualquer seção, e não só o perfil", async () => {
    abrir({ secao: "perfil" });
    await act(async () => useStore.setState({ secao: "social" }));
    expect(document.activeElement).toBe(conteudo());
  });

  // Focar na montagem roubaria o foco de quem acabou de abrir o app, sem
  // ninguém ter navegado para lugar nenhum — e no celular isso chega a
  // abrir o teclado virtual em alguns casos.
  it("mas abrir o app não rouba o foco de ninguém", () => {
    abrir();
    expect(document.activeElement).toBe(document.body);
  });

  // Um `set` que não mexe na seção é a maioria absoluta dos avisos da
  // loja: uma tecla na busca, um toast. Roubar o foco a cada um deles
  // deixaria o app impossível de usar por teclado.
  it("e mexer no que não é seção também não", () => {
    abrir();
    atalho().focus();
    act(() => useStore.setState({ busca: "berserk" }));
    expect(document.activeElement).toBe(atalho());
  });
});
