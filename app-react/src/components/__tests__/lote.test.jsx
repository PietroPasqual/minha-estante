import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { render, cleanup, act, fireEvent, waitFor } from "@testing-library/react";

vi.mock("../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => ({ ...o, id: "novo" })),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "../../store/useStore";
import Estante from "../../features/estante/Estante";
import BarraSelecao from "../../features/estante/BarraSelecao";
import { TAG_ARQUIVO, soAtivas } from "../../lib/arquivo";

const obra = (id, p = {}) => ({
  id,
  name: "Obra " + id,
  chapter: 10,
  status: "lendo",
  favorite: false,
  tags: [],
  cover_url: null,
  link: "",
  rating: null,
  notes: null,
  last_chapter: 20,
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

const base = {
  user: { id: "u1" },
  aba: "todos",
  secao: "lib",
  busca: "",
  filtroTipo: "",
  ordem: "recent",
  tagsAtivas: [],
  notaMin: 0,
  viewMode: "lista",
  carregando: false,
  confirmarId: null,
  pastaAberta: null,
  toast: null,
  novidades: {},
  selecionadas: [],
  mostrarArquivadas: false,
  pendentes: 0,
};

describe("arquivar obras", () => {
  beforeEach(() =>
    useStore.setState({ ...base, obras: [obra("1"), obra("2", { tags: [TAG_ARQUIVO] })] })
  );
  afterEach(cleanup);

  it("obra arquivada não aparece na estante", () => {
    const { container } = render(<Estante />);
    expect(container.querySelectorAll("article.card")).toHaveLength(1);
    expect(container.textContent).toContain("Obra 1");
    expect(container.textContent).not.toContain("Obra 2");
  });

  it("no modo arquivo, só as arquivadas aparecem", () => {
    useStore.setState({ mostrarArquivadas: true });
    const { container } = render(<Estante />);
    expect(container.querySelectorAll("article.card")).toHaveLength(1);
    expect(container.textContent).toContain("Obra 2");
  });

  it("a tag reservada não vira chip no card", () => {
    useStore.setState({ mostrarArquivadas: true });
    const { container } = render(<Estante />);
    expect(container.textContent).not.toContain("_arquivada");
  });
});

describe("seleção múltipla", () => {
  beforeEach(() => useStore.setState({ ...base, obras: [obra("1"), obra("2"), obra("3")] }));
  afterEach(cleanup);

  it("sem seleção, a barra não aparece", () => {
    const { container } = render(<BarraSelecao />);
    expect(container.querySelector(".barra-selecao")).toBeNull();
  });

  it("a barra mostra quantas estão marcadas", () => {
    useStore.setState({ selecionadas: ["1", "2"] });
    const { container } = render(<BarraSelecao />);
    expect(container.querySelector(".sel-conta").textContent).toBe("2");
    expect(container.textContent).toContain("obras marcadas");
  });

  it("marcar e desmarcar funciona", () => {
    act(() => {
      useStore.getState().alternarSelecao("1");
    });
    expect(useStore.getState().selecionadas).toEqual(["1"]);
    act(() => {
      useStore.getState().alternarSelecao("1");
    });
    expect(useStore.getState().selecionadas).toEqual([]);
  });

  it("aplicar em lote muda todas as marcadas e limpa a seleção", async () => {
    useStore.setState({ selecionadas: ["1", "3"] });
    await act(async () => {
      await useStore.getState().aplicarEmLote({ status: "finalizado" }, "status");
    });
    const obras = useStore.getState().obras;
    expect(obras.find((o) => o.id === "1").status).toBe("finalizado");
    expect(obras.find((o) => o.id === "3").status).toBe("finalizado");
    expect(obras.find((o) => o.id === "2").status).toBe("lendo"); // não marcada
    expect(useStore.getState().selecionadas).toEqual([]);
  });

  it("arquivar em lote adiciona a tag em todas", async () => {
    useStore.setState({ selecionadas: ["1", "2"] });
    await act(async () => {
      await useStore.getState().arquivarSelecionadas();
    });
    const obras = useStore.getState().obras;
    expect(obras.find((o) => o.id === "1").tags).toContain(TAG_ARQUIVO);
    expect(obras.find((o) => o.id === "2").tags).toContain(TAG_ARQUIVO);
  });

  it("com seleção ativa, o card mostra a caixa de marcação", () => {
    useStore.setState({ selecionadas: ["1"] });
    const { container } = render(<Estante />);
    expect(container.querySelectorAll(".card-check").length).toBeGreaterThan(0);
  });
});

// Arquivar precisa valer em TODO o app, não só na lista da estante.
describe("arquivadas ficam fora de todo o resto", () => {
  beforeEach(() =>
    useStore.setState({
      ...base,
      obras: [obra("1"), obra("2", { tags: [TAG_ARQUIVO] }), obra("3", { status: "comecar" })],
    })
  );
  afterEach(cleanup);

  it("obrasAtivas exclui as arquivadas", () => {
    const ativas = soAtivas(useStore.getState().obras);
    expect(ativas).toHaveLength(2);
    expect(ativas.find((o) => o.id === "2")).toBeUndefined();
  });

  // Era "o Kanban não mostra obra arquivada". O quadro saiu; a pergunta
  // continua valendo para o modo que a estante desenha por padrão — o
  // filtro de arquivadas é do `useObrasFiltradas`, não do modo.
  it("a estante não mostra obra arquivada", async () => {
    useStore.setState({ viewMode: "lista" });
    const { container } = render(<Estante />);
    await waitFor(() => expect(container.textContent).toContain("Obra 1"));
    expect(container.textContent).not.toContain("Obra 2");
  });

  it("desarquivar traz a obra de volta para as ativas", async () => {
    await act(async () => {
      await useStore.getState().alternarArquivo("2");
    });
    expect(soAtivas(useStore.getState().obras)).toHaveLength(3);
  });
});

// Sem uma forma de entrar no modo, a seleção múltipla ficaria inacessível.
describe("entrar no modo de seleção", () => {
  beforeEach(() => useStore.setState({ ...base, obras: [obra("1"), obra("2")] }));
  afterEach(cleanup);

  it("o botão da barra marca a primeira obra", () => {
    act(() => {
      useStore.getState().selecionarPrimeira();
    });
    expect(useStore.getState().selecionadas).toHaveLength(1);
  });

  it("apertar de novo cancela a seleção", () => {
    act(() => {
      useStore.getState().selecionarPrimeira();
    });
    act(() => {
      useStore.getState().selecionarPrimeira();
    });
    expect(useStore.getState().selecionadas).toEqual([]);
  });

  it("com a estante vazia, não quebra", () => {
    useStore.setState({ obras: [] });
    act(() => {
      useStore.getState().selecionarPrimeira();
    });
    expect(useStore.getState().selecionadas).toEqual([]);
  });

  it("uma vez no modo, clicar no card marca e desmarca", () => {
    useStore.setState({ selecionadas: ["1"] });
    const { container } = render(<Estante />);
    const card2 = container.querySelector('article.card[data-id="2"]');
    fireEvent.click(card2);
    expect(useStore.getState().selecionadas).toContain("2");
  });
});

// O modo arquivo mostrava "Estante vazia. Toque em + para adicionar",
// o que não faz sentido quando você está olhando o arquivo.
describe("estado vazio do arquivo", () => {
  beforeEach(() => useStore.setState({ ...base, obras: [obra("1")], mostrarArquivadas: true }));
  afterEach(cleanup);

  it("no arquivo vazio, a mensagem fala de arquivo", () => {
    const { container } = render(<Estante />);
    expect(container.textContent).toContain("Arquivo vazio");
    expect(container.textContent).not.toContain("Toque em + para adicionar");
  });

  // ---------- a estante NUNCA USADA mudou de tratamento ----------
  // Ela era o mesmo cartãozinho de vazio das outras abas ("Estante
  // vazia. Toque em + para adicionar"), e não é o mesmo caso: as outras
  // são estados passageiros de um filtro, esta é a PRIMEIRA TELA que
  // alguém vê do produto, e ela decide se a pessoa volta. Virou o cartão
  // editorial, com o convite e o botão que o cumpre.
  //
  // "Toque em +" também saiu, e por um defeito real: no PC o `+` não
  // existe (ele é o FAB do celular), então a frase mandava tocar em algo
  // que não estava na tela.
  it("na estante nunca usada, o vazio é um convite com botão", () => {
    useStore.setState({ obras: [], mostrarArquivadas: false });
    const { container } = render(<Estante />);
    expect(container.textContent).toContain("Sua estante começa aqui");
    const acao = container.querySelector(".card-editorial-acao");
    expect(acao, "o convite sem botão volta a mandar tocar no que não está ali").toBeTruthy();
    fireEvent.click(acao);
    expect(useStore.getState().formAberto, "o botão não abre o formulário").toBeTruthy();
  });
});
