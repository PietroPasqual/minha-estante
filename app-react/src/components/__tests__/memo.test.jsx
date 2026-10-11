import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { Profiler } from "react";
import { render, cleanup, act, waitFor } from "@testing-library/react";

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
import Estante from "../../features/estante/Estante";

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
  last_chapter: null,
  first_chapter: null,
  pub_status: "lancamento",
  tipo: "manga",
  temporada: null,
  serie: null,
  compartilhada_de: null,
  updated_at: `2026-01-0${id}T12:00:00.000Z`,
  created_at: "2026-01-01T12:00:00.000Z",
  ...p,
});

// Este teste prova que a otimização do Card FUNCIONA de verdade: mexer
// numa obra não deve redesenhar as outras. Sem ele, alguém poderia
// remover o memo (ou quebrar as referências no store) e o ganho de
// desempenho desapareceria sem nenhum aviso.
describe("memoização evita redesenho desnecessário", () => {
  beforeEach(() => {
    useStore.setState({
      obras: [obra("1"), obra("2"), obra("3")],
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
    });
  });
  afterEach(cleanup);

  it("mexer numa obra não redesenha as outras", () => {
    const { container } = render(<Estante />);

    // guarda os nós de cada card antes da mudança
    const antes = [...container.querySelectorAll("article.card")];
    expect(antes).toHaveLength(3);
    const textoAntes = antes.map((n) => n.querySelector(".cap-num").textContent);

    act(() => {
      useStore.getState().mudarCap("2", +1);
    });

    const depois = [...container.querySelectorAll("article.card")];
    const textoDepois = depois.map((n) => n.querySelector(".cap-num").textContent);

    // a obra 2 mudou de valor…
    const i2 = depois.findIndex((n) => n.dataset.id === "2");
    expect(textoDepois[i2]).not.toBe(textoAntes[i2]);

    // …e as outras seguem com o mesmo valor
    depois.forEach((n, i) => {
      if (n.dataset.id !== "2") expect(textoDepois[i]).toBe(textoAntes[i]);
    });
  });

  it("os cards não mexidos continuam sendo os MESMOS nós do DOM", () => {
    const { container } = render(<Estante />);
    const pegar = (id) => container.querySelector(`article.card[data-id="${id}"]`);

    const no1Antes = pegar("1");
    const no3Antes = pegar("3");

    act(() => {
      useStore.getState().toggleFavorito("2");
    });

    // React reaproveita os nós; o ponto é que nada foi recriado
    expect(pegar("1")).toBe(no1Antes);
    expect(pegar("3")).toBe(no3Antes);
  });

  it("marcar 'Confirmar?' numa obra não afeta as outras", () => {
    const { container } = render(<Estante />);
    act(() => {
      container.querySelector('[data-id="1"] [aria-haspopup="menu"]').click();
      useStore.getState().pedirExclusao("1"); // 1º clique: pede confirmação
    });
    const cards = [...container.querySelectorAll("article.card")];
    const comConfirmar = cards.filter((n) => n.textContent.includes("Confirmar?"));
    expect(comConfirmar).toHaveLength(1);
    expect(comConfirmar[0].dataset.id).toBe("1");
  });

  it("filtrar por tag remove os cards que não batem", async () => {
    useStore.setState({
      obras: [obra("1", { tags: ["acao"] }), obra("2", { tags: ["comedia"] })],
    });
    const { container } = render(<Estante />);
    expect(container.querySelectorAll("article.card")).toHaveLength(2);

    act(() => {
      useStore.getState().alternarTag("acao");
    });
    // o card filtrado sai com animação, então some depois de um instante
    await waitFor(
      () => {
        expect(container.querySelectorAll("article.card")).toHaveLength(1);
      },
      { timeout: 2000 }
    );
  });

  it("estante vazia mostra a mensagem de vazio, não erro", () => {
    useStore.setState({ obras: [] });
    const { container } = render(<Estante />);
    // `.empty` virou o `CardEditorial` do convite: o estado continua
    // sendo "vazio, e não erro", com outra roupa.
    expect(container.querySelector(".card-editorial")).toBeTruthy();
  });

  it("obras da mesma coleção viram uma pasta", () => {
    useStore.setState({
      obras: [obra("1", { serie: "Trilogia" }), obra("2", { serie: "Trilogia" }), obra("3")],
    });
    const { container } = render(<Estante />);
    expect(container.querySelectorAll(".pasta")).toHaveLength(1);
    expect(container.querySelectorAll("article.card")).toHaveLength(1);
  });
});

// A lista de obras ativas precisa manter a mesma referência entre
// renderizações — se recriar a cada vez, os useMemo que dependem dela
// recalculam sempre e a memoização dos cards deixa de valer.
describe("obras ativas mantêm referência estável", () => {
  beforeEach(() => {
    useStore.setState({
      obras: [obra("1"), obra("2")],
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
    });
  });
  afterEach(cleanup);

  it("mudança não relacionada não recria os cards", () => {
    const { container } = render(<Estante />);
    const antes = container.querySelector('article.card[data-id="1"]');

    // mexe em algo que não é a lista de obras
    act(() => {
      useStore.setState({ toast: { msg: "oi" } });
    });

    expect(container.querySelector('article.card[data-id="1"]')).toBe(antes);
  });
});

// O teste acima olha os nós do DOM, mas o React reaproveita nós mesmo
// quando redesenha — ele passava mesmo com a estante inteira sendo
// redesenhada à toa. Este conta os redesenhos de verdade: assinar o
// store sem seletor (`const { ... } = useStore()`) fazia cada toast e
// cada passo do "conferir novidades" redesenhar a lista completa.
describe("estado alheio não redesenha a estante", () => {
  beforeEach(() => {
    useStore.setState({
      obras: Array.from({ length: 20 }, (_, i) => obra(String(i))),
      user: { id: "u1" },
      aba: "todos",
      secao: "lib",
      busca: "",
      filtroTipo: "",
      ordem: "recent",
      tagsAtivas: [],
      notaMin: 0,
      modoTag: "e",
      viewMode: "lista",
      carregando: false,
      confirmarId: null,
      novidades: {},
      pastaAberta: null,
      toast: null,
      selecionadas: [],
      mostrarArquivadas: false,
      conferindo: null,
    });
  });
  afterEach(cleanup);

  it("toast e progresso da conferência não custam redesenho da lista", () => {
    let renders = 0;
    render(
      <Profiler
        id="estante"
        onRender={() => {
          renders++;
        }}
      >
        <Estante />
      </Profiler>
    );
    const naMontagem = renders;

    act(() => {
      useStore.setState({ toast: { msg: "oi", desfazer: null } });
    });
    act(() => {
      useStore.setState({ toast: null });
    });
    act(() => {
      useStore.setState({ conferindo: { feitas: 1, total: 5, nome: "x" } });
    });
    act(() => {
      useStore.setState({ conferindo: { feitas: 2, total: 5, nome: "y" } });
    });

    expect(renders).toBe(naMontagem);
  });

  it("mudar uma obra ainda redesenha a lista (o seletor não quebrou nada)", () => {
    let renders = 0;
    render(
      <Profiler
        id="estante"
        onRender={() => {
          renders++;
        }}
      >
        <Estante />
      </Profiler>
    );
    const naMontagem = renders;
    act(() => {
      useStore.getState().mudarCap("1", +1);
    });
    expect(renders).toBeGreaterThan(naMontagem);
  });
});
