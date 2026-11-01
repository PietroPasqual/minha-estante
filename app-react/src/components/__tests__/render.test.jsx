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
    // Por papel, e não por texto: a capa tipográfica repete o nome, mas
    // escondida de leitor de tela (aria-hidden).
    expect(screen.getByRole("heading", { name: "Solo Leveling" })).toBeTruthy();
    expect(screen.getByText("12")).toBeTruthy();
    expect(screen.getByText(/9\/10/)).toBeTruthy();
  });

  it("Card troca uma capa quebrada pela capa tipográfica da obra", () => {
    const quebrada = obra({ cover_url: "https://capas.invalid/solo-leveling.jpg" });
    useStore.setState({ obras: [quebrada] });
    const { container } = render(<Card obra={quebrada} confirmando={false} />);

    fireEvent.error(screen.getByAltText("Capa de Solo Leveling"));

    expect(container.querySelector("img.cover")).toBeNull();
    const ph = container.querySelector(".cover-ph.capa-tipografica");
    expect(ph?.querySelector(".capa-titulo")?.textContent).toBe("Solo Leveling");
    expect(ph?.querySelector(".capa-tipo")?.textContent).toBe("Mangá");
    expect(ph?.getAttribute("aria-hidden")).toBe("true");
    expect(useStore.getState().capasQuebradas["1"]).toBe("https://capas.invalid/solo-leveling.jpg");
  });

  it("Card mostra 'Confirmar?' quando a prop indica", () => {
    render(<Card obra={obra()} confirmando={true} />);
    fireEvent.click(screen.getByRole("button", { name: "Mais ações para Solo Leveling" }));
    expect(screen.getByText("Confirmar?")).toBeTruthy();
  });

  it("clicar no + do Card atualiza o número na tela", () => {
    render(<Card obra={obra()} confirmando={false} />);
    fireEvent.click(screen.getByLabelText("Aumentar capítulo"));
    expect(useStore.getState().obras[0].chapter).toBe(13);
  });

  it("clicar no número abre o campo para digitar", () => {
    render(<Card obra={obra()} confirmando={false} />);
    fireEvent.click(screen.getByTitle("Editar capítulo de Solo Leveling"));
    expect(screen.getByLabelText("Capítulo atual de Solo Leveling")).toBeTruthy();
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

  // ---------- estes dois trocaram de componente, e o porquê ----------
  // Eles exigiam que a `Tagbar` listasse TODAS as tags da estante e
  // tivesse o alternador ⋂/⋃. As duas coisas eram parte do painel que
  // se abria dentro dela — e a barra fazia duas coisas ao mesmo tempo:
  // escolher filtro e mostrar filtro escolhido. A segunda ficava
  // soterrada pela primeira (com o painel aberto, as tags marcadas eram
  // três chips escuros no meio de trinta claros).
  //
  // Escolher foi para a `FiltrosCamada`, junto do tipo de mídia e da
  // ordenação, que moravam em dois `<select>` do outro lado da barra. A
  // `Tagbar` ficou com o ESTADO, que é a metade que faltava.
  //
  // Nada afrouxou: as mesmas duas garantias continuam, no componente
  // que agora as cumpre.
  //
  // ---------- e por que a busca não é mais no `container` ----------
  // A `Camada` passou a desenhar no `<body>` por `createPortal` (o
  // porquê está no `Camada.jsx` e no `camada-conhece-a-janela`), então o
  // nó devolvido pelo `render` deixou de ser ancestral dela. A pergunta
  // é a mesma; o lugar de fazê-la é o documento. Nada foi afrouxado:
  // as duas asserções continuam iguais, letra por letra.
  it("a camada de filtros mostra uma tag por obra, sem repetir", async () => {
    const { default: FiltrosCamada } = await import("../../features/estante/FiltrosCamada");
    render(<FiltrosCamada onFechar={() => {}} />);
    const chips = [...document.querySelectorAll(".filtro-tags .tagchip")].map((n) => n.textContent);
    expect(chips.filter((t) => t === "#acao")).toHaveLength(1);
    expect(chips.some((t) => t === "#comedia")).toBe(true);
  });

  // O alternador virou um `Segmentado` com as duas opções escritas por
  // extenso: "⋂" e "⋃" são símbolos de teoria dos conjuntos, e o app não
  // tem outro lugar em que eles queiram dizer alguma coisa.
  it("como combinar tags só é perguntado com 2+ tags escolhidas", async () => {
    const { default: FiltrosCamada } = await import("../../features/estante/FiltrosCamada");
    const { rerender } = render(<FiltrosCamada onFechar={() => {}} />);
    expect(document.querySelector(".filtro-modo")).toBeNull();

    act(() => {
      useStore.setState({ tagsAtivas: ["acao", "sistema"] });
    });
    rerender(<FiltrosCamada onFechar={() => {}} />);
    const modo = document.querySelector(".filtro-modo");
    expect(modo).toBeTruthy();
    expect(modo.textContent).toContain("Todas as tags");
  });

  it("o botão de limpar conta quantos filtros estão ativos", async () => {
    const { default: Tagbar } = await import("../Tagbar");
    useStore.setState({ tagsAtivas: ["acao"], notaMin: 8 });
    const { container } = render(<Tagbar />);
    const limpar = container.querySelector(".tagchip-limpar");
    expect(limpar).toBeTruthy();
    expect(limpar.textContent).toContain("2");
  });

  it("sem filtro ativo, a barra inteira não é desenhada", async () => {
    // Antes ela sobrevivia sem filtro nenhum, porque carregava o painel
    // de escolha. Agora ela é só o estado: uma linha vazia dizendo
    // "nenhum filtro" é ruído, e o conteúdo da estante já diz isso.
    const { default: Tagbar } = await import("../Tagbar");
    const { container } = render(<Tagbar />);
    expect(container.querySelector(".tagchip-limpar")).toBeNull();
    expect(container.querySelector(".tagbar")).toBeNull();
  });

  // ---------- todo filtro vira chip, e não só as tags ----------
  // O tipo de mídia e a nota mínima ficavam dentro de `<select>`, e um
  // `<select>` fechado é um filtro invisível: quem escolheu "só mangá"
  // na semana passada abre o app, vê 40 obras de 300 e não tem como
  // saber por quê. A busca tem o mesmo problema desde que virou camada.
  it("tipo, nota e busca também viram chip removível", async () => {
    const { default: Tagbar } = await import("../Tagbar");
    useStore.setState({ filtroTipo: "manga", notaMin: 8, busca: "berserk", tagsAtivas: [] });
    const { container } = render(<Tagbar />);
    const chips = [...container.querySelectorAll(".tagchip.on")];
    const rotulos = chips.map((c) => c.getAttribute("aria-label"));
    expect(rotulos).toEqual([
      'Remover o filtro "berserk"',
      "Remover o filtro Mangá/Manhwa",
      "Remover o filtro ★ 8+",
    ]);

    fireEvent.click(chips[1]);
    expect(useStore.getState().filtroTipo, "o chip não desligou o filtro").toBe("");
  });
});

describe("Capa sem tipo", () => {
  it("segue mostrando a inicial", async () => {
    const { default: Capa } = await import("../Capa");
    const { container } = render(<Capa url="" nome="Berserk" />);
    expect(container.querySelector(".cover-ph")?.textContent).toBe("B");
    expect(container.querySelector(".capa-tipografica")).toBeNull();
  });
});
