import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, act } from "@testing-library/react";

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
import { VIEWS, VIEW_PADRAO, saneiaView } from "../../../store/uiSlice";
import { ABAS } from "../../../lib/helpers";
import { GUIA } from "../../../lib/guia";
import { ICONE_GUIA } from "../../../components/IconesGuia";
import Estante from "../Estante";
import Tabs from "../../../components/Tabs";

const obra = (id, status = "lendo") => ({
  id,
  name: "Obra " + id,
  chapter: 1,
  status,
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
});

const base = {
  obras: [obra("1", "lendo"), obra("2", "comecar"), obra("3", "em_pausa"), obra("4", "finalizado")],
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
};

beforeEach(() => useStore.setState(base));
afterEach(cleanup);

// ---------- o Quadro saiu, e não pode voltar por acidente ----------
// Ele foi tirado por decisão de produto. Como aconteceu com o Feed, o
// que saiu foi o CAMINHO: `Kanban.jsx` e o CSS continuam no repositório,
// sem porta nenhuma.
//
// Este arquivo é o par do bottom-nav/masthead que guardam a saída do
// Feed: sem ele, devolver "kanban" a qualquer uma das listas religaria
// o modo em silêncio, e ninguém veria até alguém reclamar da tela.
describe("nenhuma porta leva ao Quadro", () => {
  it("o ciclo de visualização tem três modos, e nenhum é o quadro", () => {
    expect(VIEWS).toEqual(["lista", "grade", "compacto"]);
    expect(VIEWS).not.toContain("kanban");
  });

  it("ciclar dá a volta pelos três sem passar pelo quadro", () => {
    const vistos = [];
    for (let i = 0; i < 8; i++) {
      vistos.push(useStore.getState().viewMode);
      act(() => useStore.getState().ciclarView());
    }
    expect(vistos).toEqual([
      "lista",
      "grade",
      "compacto",
      "lista",
      "grade",
      "compacto",
      "lista",
      "grade",
    ]);
    expect(vistos).not.toContain("kanban");
  });

  it("o ciclo volta ao começo, e não trava num modo só", () => {
    // A volta é o que garante que os três são alcançáveis pelo botão:
    // um ciclo que morresse no último deixaria dois modos inacessíveis.
    expect(new Set(VIEWS.map((v) => v)).size).toBe(3);
  });

  // ---------- e o modo guardado na máquina também não ----------
  // `estante:view` mora no localStorage. Quem estava no quadro na última
  // visita tem "kanban" gravado, e isso sobrevive à atualização do app.
  // Sem sanear, esse valor voltaria como modo atual e a barra mostraria
  // um botão de alternar sem ícone e sem rótulo.
  it("um 'kanban' guardado cai no modo padrão", () => {
    expect(saneiaView("kanban")).toBe(VIEW_PADRAO);
  });

  it("lixo guardado também cai no padrão", () => {
    for (const v of [null, undefined, "", "quadro", "KANBAN", 7, {}]) {
      expect(saneiaView(v)).toBe(VIEW_PADRAO);
    }
  });

  it("um modo válido guardado é respeitado", () => {
    for (const v of VIEWS) expect(saneiaView(v)).toBe(v);
  });
});

// Defesa em profundidade: mesmo que um "kanban" chegue ao estado por
// outro caminho, a estante não desenha quadro nenhum — ela cai na lista.
describe("com 'kanban' no estado, a estante desenha a lista", () => {
  it("não aparece quadro", () => {
    useStore.setState({ viewMode: "kanban" });
    const { container } = render(<Estante />);
    expect(container.querySelector(".kanban")).toBeNull();
    expect(container.querySelector(".kb-col")).toBeNull();
  });

  it("e as obras continuam na tela, em vez de sumirem", () => {
    // O defeito que isto evita é o pior: cair num ramo que não existe e
    // deixar a pessoa com a estante em branco.
    useStore.setState({ viewMode: "kanban" });
    const { container } = render(<Estante />);
    expect(container.querySelectorAll("[data-id]").length).toBe(base.obras.length);
  });
});

// ---------- o Guia é a tela que ENSINA o app ----------
// Ele prometia "Lista, grade, compacta ou quadro" e continuou prometendo
// depois da remoção: nenhum teste olhava para o texto dos verbetes, e o
// Guia é a única tela que fala do app em vez de mostrá-lo. Prometer um
// modo que não existe mais é pior do que não falar dele.
//
// A trava é pelo NÚMERO de modos, e não pela frase: o verbete pode ser
// reescrito à vontade, desde que não volte a citar um modo a mais do
// que existe.
describe("o Guia não promete o Quadro", () => {
  const verbete = GUIA.find((g) => /visualiza/i.test(g.nome));

  it("o verbete das visualizações existe", () => {
    expect(verbete, "sumiu o verbete que explica os modos").toBeTruthy();
  });

  it("o número no nome do verbete é o número de modos", () => {
    expect(verbete.nome).toContain(String(VIEWS.length));
  });

  it("nem o nome nem a descrição citam o quadro", () => {
    const texto = `${verbete.nome} ${verbete.desc}`.toLowerCase();
    expect(texto).not.toContain("quadro");
    expect(texto).not.toContain("kanban");
  });

  // O nome do verbete é a CHAVE do ícone (ver IconesGuia.js). Renomear o
  // verbete sem renomear a chave deixa o Guia sem ícone — foi o que
  // aconteceu ao trocar "4 visualizações" por "3 visualizações", e três
  // arquivos de teste caíram de uma vez. O `icones-guia.test.jsx` já
  // guarda isso para todos os verbetes; aqui fica só o lembrete.
  it("e o verbete continua tendo ícone", () => {
    expect(ICONE_GUIA[verbete.nome]).toBeTruthy();
  });
});

// ---------- as abas voltaram a valer em todos os modos ----------
// No Quadro elas sumiam pela metade: as colunas ERAM os status, então
// mostrar as abas de status era o mesmo controle duas vezes. Sem quadro,
// a exceção não tem mais motivo — e se ela voltar sozinha, alguma aba
// desaparece da tela sem explicação.
describe("as seis abas aparecem em todos os modos", () => {
  for (const modo of ["lista", "grade", "compacto"]) {
    it(`no modo ${modo}`, () => {
      useStore.setState({ viewMode: modo });
      const { container } = render(<Tabs />);
      expect(container.querySelectorAll(".tab")).toHaveLength(ABAS.length);
    });
  }
});
