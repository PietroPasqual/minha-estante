import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";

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

const obra = (id, extra = {}) => ({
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
  ...extra,
});

const base = {
  obras: [obra("1"), obra("2", { serie: "Uma série" }), obra("3", { serie: "Uma série" })],
  user: { id: "u1" },
  carregando: false,
  aba: "todos",
  secao: "lib",
  busca: "",
  filtroTipo: "",
  ordem: "recent",
  tagsAtivas: [],
  modoTag: "e",
  notaMin: 0,
  mostrarArquivadas: false,
  viewMode: "lista",
  selecionadas: [],
  novidades: {},
  confirmarId: null,
  pastaAberta: null,
  // `setState` do Zustand MESCLA: sem zerar aqui, o formulário aberto
  // pelo primeiro teste continuava aberto no terceiro, e a asserção
  // "não abriu nada" passava a olhar a sobra do anterior.
  formAberto: null,
};

beforeEach(() => useStore.setState(base));
afterEach(cleanup);

// ---------- o Espaço abria a obra E rolava a página ----------
// O cartão da estante é `div[role=button]` — e tem de ser, porque tem
// botões dentro (favoritar, menu), e `<button>` dentro de `<button>` não
// é HTML válido. Só que num `div` o Espaço continua sendo o Espaço: o
// navegador rola a página uma tela para baixo.
//
// Quem abre uma obra pelo teclado abria a obra e perdia o lugar na
// estante ao mesmo tempo — ao fechar o formulário, voltava para outro
// ponto da lista. Um `<button>` de verdade não faz isso; este elemento
// tem de imitá-lo à mão.
//
// `fireEvent` devolve `false` quando o `preventDefault` foi chamado — é
// a mesma resposta do `dispatchEvent` do navegador, então é isto que
// separa "tratei a tecla" de "tratei e deixei rolar".
describe("Espaço abre sem rolar a página", () => {
  // O cartão que é `div[role=button]` é o da GRADE (`Tile`). Na lista o
  // desenho é outro — o `Card` deixa o artigo como artigo de propósito,
  // e o comentário dele explica por quê.
  it("no cartão de obra da grade", () => {
    useStore.setState({ viewMode: "grade" });
    const { container } = render(<Estante />);
    const cartao = container.querySelector('[role="button"][data-id="1"]');
    expect(cartao, "o cartão de obra sumiu da estante").toBeTruthy();

    const seguiu = fireEvent.keyDown(cartao, { key: " " });
    expect(seguiu, "o Espaço rolou a página junto com abrir a obra").toBe(false);
    expect(useStore.getState().formAberto).toBeTruthy();
  });

  it("na pasta de série", () => {
    const { container } = render(<Estante />);
    const pasta = [...container.querySelectorAll('[role="button"]')].find(
      (e) => !e.getAttribute("data-id")
    );
    expect(pasta, "a pasta de série sumiu da estante").toBeTruthy();

    const seguiu = fireEvent.keyDown(pasta, { key: " " });
    expect(seguiu, "o Espaço rolou a página junto com abrir a pasta").toBe(false);
    expect(useStore.getState().pastaAberta).toBeTruthy();
  });

  // A tecla que não é dele continua passando: sem esta guarda, um
  // `preventDefault` solto engoliria Tab, setas e PageDown dentro da
  // estante inteira.
  it("outra tecla segue o caminho normal", () => {
    useStore.setState({ viewMode: "grade" });
    const { container } = render(<Estante />);
    const cartao = container.querySelector('[role="button"][data-id="1"]');
    expect(fireEvent.keyDown(cartao, { key: "ArrowDown" })).toBe(true);
    expect(useStore.getState().formAberto).toBeFalsy();
  });
});
