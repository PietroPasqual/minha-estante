import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";

vi.mock("../../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../../../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "../../../store/useStore";
import Estante from "../Estante";

const obra = (id, p = {}) => ({
  id,
  name: "Obra " + id,
  chapter: 1,
  status: "lendo",
  favorite: false,
  tags: [],
  cover_url: null,
  link: "",
  rating: null,
  notes: null,
  last_chapter: null,
  pub_status: "lancamento",
  tipo: "manga",
  temporada: null,
  serie: null,
  updated_at: "2026-01-01T12:00:00.000Z",
  created_at: "2026-01-01T12:00:00.000Z",
  ...p,
});

const montar = async (p = {}) => {
  useStore.setState({
    obras: [obra("1", { name: "Berserk", rating: 9 }), obra("2", { name: "Vinland" })],
    carregando: false,
    viewMode: "compacto",
    aba: "todos",
    busca: "",
    filtroTipo: "",
    tagsAtivas: [],
    modoTag: "ou",
    notaMin: 0,
    ordem: "recent",
    mostrarArquivadas: false,
    pastaAberta: null,
    novidades: {},
    selecionadas: [],
    confirmarId: null,
    ...p,
  });
  const tela = render(<Estante />);
  if (useStore.getState().viewMode === "compacto" && useStore.getState().obras.length)
    await waitFor(() => expect(tela.container.querySelector(".lc-row")).not.toBeNull());
  return tela;
};

beforeEach(() => cleanup());
afterEach(cleanup);

// ---------- a ordenação passa a morar no cabeçalho da coluna ----------
// Ela já existia, num `<select>` no fim da barra de ferramentas. Numa
// tabela ela mora no cabeçalho, que é onde a pessoa procura — e os dois
// continuam valendo, porque escrevem no mesmo `ordem` da loja.
//
// O cabeçalho é escondido por CSS abaixo de 1200px. Em jsdom não existe
// layout, então tudo aqui enxerga o cabeçalho em qualquer largura: quem
// responde pelo "ele não aparece no celular" é o compacto-no-pc.test.js,
// que lê o CSS.
describe("o cabeçalho do modo compacto ordena a lista", () => {
  const cabecalho = () => document.querySelector(".lc-head");

  it("as quatro ordens do filtrarObras têm uma coluna cada", async () => {
    await montar();
    const nomes = [...cabecalho().querySelectorAll(".lc-ord")].map((b) => b.textContent);
    expect(nomes).toEqual(["Nome", "Progresso", "Nota", "Atualizado"]);
  });

  it("tocar em Nome ordena por A–Z", async () => {
    await montar();
    fireEvent.click(within(cabecalho()).getByText("Nome"));
    expect(useStore.getState().ordem).toBe("az");
  });

  it("tocar em Progresso ordena por atrasados", async () => {
    await montar();
    fireEvent.click(within(cabecalho()).getByText("Progresso"));
    expect(useStore.getState().ordem).toBe("behind");
  });

  // ---------- a ordem órfã ----------
  // `nota` sempre existiu no lib/filtros.js e nunca teve como ser
  // escolhida: o `<select>` oferece só recent, behind e az. A coluna de
  // Nota é a primeira porta para ela — se este teste cair, a ordem
  // voltou a ser inalcançável.
  it("tocar em Nota alcança a ordem que o select nunca ofereceu", async () => {
    await montar();
    fireEvent.click(within(cabecalho()).getByText("Nota"));
    expect(useStore.getState().ordem).toBe("nota");
  });

  it("tocar em Atualizado volta para a ordem por data", async () => {
    await montar({ ordem: "az" });
    fireEvent.click(within(cabecalho()).getByText("Atualizado"));
    expect(useStore.getState().ordem).toBe("recent");
  });

  it("a coluna aberta fica marcada, e só ela", async () => {
    await montar({ ordem: "az" });
    const marcados = [...cabecalho().querySelectorAll(".lc-ord")].filter((b) =>
      b.className.includes("ativo")
    );
    expect(marcados).toHaveLength(1);
    expect(marcados[0].textContent).toBe("Nome");
  });

  // Não é `<table>`, então não é `aria-sort`: são botões de alternância,
  // e quem não vê o sublinhado precisa ouvir qual está ligado.
  it("quem não vê a marca recebe `aria-pressed`", async () => {
    await montar({ ordem: "nota" });
    const nota = within(cabecalho()).getByText("Nota");
    const nome = within(cabecalho()).getByText("Nome");
    expect(nota.getAttribute("aria-pressed")).toBe("true");
    expect(nome.getAttribute("aria-pressed")).toBe("false");
  });

  // "Tipo" não vira botão: não existe ordem por tipo no filtrarObras, e
  // um cabeçalho clicável que não ordena nada é pior que um rótulo.
  it("Tipo é rótulo, não botão", async () => {
    await montar();
    expect(within(cabecalho()).getByText("Tipo").tagName).toBe("SPAN");
  });
});

// ---------- as duas colunas novas ----------
describe("a linha ganhou nota e 'atualizado em'", () => {
  it("a nota aparece quando existe", async () => {
    await montar();
    const linha = document.querySelector('.lc-row[data-id="1"]');
    expect(linha.querySelector(".lc-nota").textContent).toContain("9");
  });

  it("sem nota, a coluna fica com um traço em vez de vazia", async () => {
    await montar();
    const linha = document.querySelector('.lc-row[data-id="2"]');
    expect(linha.querySelector(".lc-nota").textContent).toBe("—");
  });

  it("toda linha tem a coluna de quando foi mexida", async () => {
    await montar();
    for (const linha of document.querySelectorAll(".lc-row")) {
      expect(linha.querySelector(".lc-quando").textContent.trim()).not.toBe("");
    }
  });

  // A ordem no DOM é a ordem das colunas na grade do PC — trocar dois
  // elementos de lugar no JSX embaralharia a tabela sem que nada mais
  // acusasse.
  it("a ordem das colunas na linha é a mesma do cabeçalho", async () => {
    await montar();
    const classes = [...document.querySelector(".lc-row").children].map(
      (e) => e.className.split(" ")[0]
    );
    expect(classes).toEqual(["lc-status", "lc-nome", "lc-tipo", "lc-cap", "lc-nota", "lc-quando"]);
  });
});

// O modo compacto continua sendo o de sempre nos outros modos: nem
// cabeçalho, nem colunas novas fora dele.
describe("as colunas novas são do modo compacto", () => {
  it("no modo lista não existe cabeçalho de tabela", async () => {
    await montar({ viewMode: "lista" });
    expect(document.querySelector(".lc-head")).toBeNull();
  });

  it("no modo grade também não", async () => {
    await montar({ viewMode: "grade" });
    expect(document.querySelector(".lc-head")).toBeNull();
  });
});

// A estante vazia não desenha tabela nenhuma — o `if (!lista.length)`
// devolve o cartão de vazio antes de chegar no modo.
describe("estante vazia", () => {
  it("não mostra cabeçalho pendurado sobre nada", async () => {
    await montar({ obras: [] });
    expect(document.querySelector(".lc-head")).toBeNull();
    expect(screen.getByText(/Sua estante começa aqui/i)).toBeTruthy();
  });
});
