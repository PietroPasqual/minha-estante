import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";

// Serviços trocados por dublês: estes testes verificam a INTERFACE,
// não a rede.
vi.mock("../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => ({ ...o, id: "novo" })),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  inicioSemana: (d) => d,
}));

import { useStore } from "../../store/useStore";
import Card from "../Card";
import Modal from "../Modal";
import Tabs from "../Tabs";
import Toast from "../Toast";
import Skeleton from "../Skeleton";
import Estrelas from "../Estrelas";

const obra = (p = {}) => ({
  id: "1",
  name: "Solo Leveling",
  chapter: 12,
  status: "lendo",
  favorite: false,
  tags: ["acao"],
  cover_url: null,
  link: "",
  rating: 9,
  notes: null,
  last_chapter: 179,
  first_chapter: null,
  pub_status: "lancamento",
  tipo: "manga",
  temporada: null,
  serie: null,
  compartilhada_de: null,
  updated_at: "2026-01-04T12:00:00.000Z",
  created_at: "2026-01-01T12:00:00.000Z",
  ...p,
});

// Estes testes existem porque os outros 78 checam lógica pura — nenhum
// deles montava um componente. Depois de mexer em memo, Suspense e
// animações, é aqui que um erro de renderização apareceria.
describe("renderização dos componentes", () => {
  beforeEach(() => {
    useStore.setState({
      obras: [obra()],
      user: { id: "u1" },
      perfil: null,
      aba: "todos",
      secao: "lib",
      busca: "",
      filtroTipo: "",
      ordem: "recent",
      tagsAtivas: [],
      notaMin: 0,
      confirmarId: null,
      toast: null,
      carregando: false,
      capasQuebradas: {},
      amizades: [],
      grupos: [],
      nomes: {},
      naoLidas: [],
    });
  });
  afterEach(cleanup);

  it("Card monta e mostra nome, capítulo e nota", () => {
    render(<Card obra={obra()} confirmando={false} />);
    expect(screen.getByText("Solo Leveling")).toBeTruthy();
    expect(screen.getByText("12")).toBeTruthy();
    expect(screen.getByText(/9\/10/)).toBeTruthy();
  });

  it("Card troca uma capa quebrada pela inicial da obra", () => {
    const quebrada = obra({ cover_url: "https://capas.invalid/solo-leveling.jpg" });
    useStore.setState({ obras: [quebrada] });
    const { container } = render(<Card obra={quebrada} confirmando={false} />);

    fireEvent.error(screen.getByAltText("Capa de Solo Leveling"));

    expect(container.querySelector("img.cover")).toBeNull();
    expect(container.querySelector(".cover-ph")?.textContent).toBe("S");
    expect(useStore.getState().capasQuebradas["1"]).toBe(
      "https://capas.invalid/solo-leveling.jpg"
    );
  });

  it("Card mostra 'Confirmar?' quando a prop indica", () => {
    render(<Card obra={obra()} confirmando={true} />);
    expect(screen.getByText("Confirmar?")).toBeTruthy();
  });

  it("clicar no + do Card atualiza o número na tela", () => {
    render(<Card obra={obra()} confirmando={false} />);
    fireEvent.click(screen.getByLabelText("Aumentar capítulo"));
    expect(useStore.getState().obras[0].chapter).toBe(13);
  });

  it("clicar no número abre o campo para digitar", () => {
    render(<Card obra={obra()} confirmando={false} />);
    fireEvent.click(screen.getByTitle("Toque para digitar o capítulo"));
    expect(screen.getByLabelText("Digite o capítulo")).toBeTruthy();
  });

  it("Modal monta com o conteúdo e o rótulo de acessibilidade", () => {
    render(
      <Modal onClose={() => {}} rotulo="Teste">
        conteúdo aqui
      </Modal>
    );
    expect(screen.getByText("conteúdo aqui")).toBeTruthy();
    expect(screen.getByLabelText("Teste")).toBeTruthy();
  });

  it("Modal fecha ao apertar ESC", () => {
    const fechar = vi.fn();
    render(
      <Modal onClose={fechar} rotulo="Teste">
        x
      </Modal>
    );
    fireEvent.keyDown(window, { key: "Escape" });
    expect(fechar).toHaveBeenCalled();
  });

  it("Tabs mostra as abas com contagem", () => {
    render(<Tabs />);
    expect(screen.getByText("Todos")).toBeTruthy();
    expect(screen.getByText("★ Favoritos")).toBeTruthy();
  });

  it("Toast aparece com a mensagem e o botão Desfazer", () => {
    useStore.setState({ toast: { msg: "Obra excluída.", desfazer: () => {} } });
    render(<Toast />);
    expect(screen.getByText("Obra excluída.")).toBeTruthy();
    expect(screen.getByText("Desfazer")).toBeTruthy();
  });

  it("Skeleton monta a quantidade pedida", () => {
    const { container } = render(<Skeleton n={3} />);
    expect(container.querySelectorAll(".skel")).toHaveLength(3);
  });

  it("Estrelas mostra a nota e responde ao clique", () => {
    const mudou = vi.fn();
    render(<Estrelas valor={8} onChange={mudou} />);
    expect(screen.getByText("8/10")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Nota 10"));
    expect(mudou).toHaveBeenCalledWith(10);
  });
});

// A barra de filtros combinados foi reestilizada; estes testes garantem
// que os chips certos aparecem em cada situação.
describe("barra de filtros", () => {
  beforeEach(() => {
    useStore.setState({
      obras: [
        obra({ id: "1", tags: ["acao", "sistema"] }),
        obra({ id: "2", name: "Outra", tags: ["comedia"] }),
      ],
      tagsAtivas: [],
      notaMin: 0,
      filtroTipo: "",
      busca: "",
      aba: "todos",
      secao: "lib",
      carregando: false,
      toast: null,
    });
    localStorage.setItem("estante:tags-abertas", "1"); // painel aberto
  });
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it("mostra uma tag por obra, sem repetir", async () => {
    const { default: Tagbar } = await import("../Tagbar");
    const { container } = render(<Tagbar />);
    const chips = [...container.querySelectorAll(".tagchip")].map((n) => n.textContent);
    expect(chips.filter((t) => t === "#acao")).toHaveLength(1);
    expect(chips.some((t) => t === "#comedia")).toBe(true);
  });

  it("o alternador ⋂/⋃ só aparece com 2+ tags escolhidas", async () => {
    const { default: Tagbar } = await import("../Tagbar");
    const { container, rerender } = render(<Tagbar />);
    expect(container.querySelector(".tagchip-modo")).toBeNull();

    act(() => {
      useStore.setState({ tagsAtivas: ["acao", "sistema"] });
    });
    rerender(<Tagbar />);
    expect(container.querySelector(".tagchip-modo")).toBeTruthy();
  });

  it("o botão de limpar conta quantos filtros estão ativos", async () => {
    const { default: Tagbar } = await import("../Tagbar");
    useStore.setState({ tagsAtivas: ["acao"], notaMin: 8 });
    const { container } = render(<Tagbar />);
    const limpar = container.querySelector(".tagchip-limpar");
    expect(limpar).toBeTruthy();
    expect(limpar.textContent).toContain("2");
  });

  it("sem filtro ativo, não mostra o botão de limpar", async () => {
    const { default: Tagbar } = await import("../Tagbar");
    const { container } = render(<Tagbar />);
    expect(container.querySelector(".tagchip-limpar")).toBeNull();
  });
});
