import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, act } from "@testing-library/react";

const atualizarObra = vi.hoisted(() => vi.fn(async () => ({})));
const criarObra = vi.hoisted(() => vi.fn(async (o) => ({ ...o, id: "novo" })));
vi.mock("../../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: (...a) => atualizarObra(...a),
  criarObra: (...a) => criarObra(...a),
  removerObra: vi.fn(async () => {}),
  lerObra: vi.fn(async () => null),
}));
vi.mock("../../../services/capitulosService", () => ({
  buscarCapitulos: vi.fn(async () => null),
  buscarSugestoes: vi.fn(async () => []),
}));
vi.mock("../../../services/capaService", () => ({ enviarCapa: vi.fn() }));
vi.mock("../../../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "../../../store/useStore";
import ObraForm from "../ObraForm";
import Estante from "../Estante";
import BarraSelecao from "../BarraSelecao";

// ---------- Dropado na tela: formulário, <select> do card e lote ----------
// As regras moram no store (ver store/dropado.test.jsx). O que se mede
// aqui é o que a pessoa VÊ: a opção existe na ordem certa, o aviso
// aparece antes de salvar, e o número do capítulo não se mexe sozinho.

const obra = (p = {}) => ({
  id: "o1",
  user_id: "u1",
  name: "Berserk",
  tipo: "manga",
  status: "comecar",
  chapter: 0,
  first_chapter: null,
  last_chapter: null,
  favorite: false,
  tags: [],
  cover_url: null,
  link: "",
  rating: null,
  notes: null,
  pub_status: "lancamento",
  temporada: null,
  serie: null,
  volumes: null,
  releituras: [],
  finalizacoes: [],
  updated_at: "2026-01-04T12:00:00.000Z",
  created_at: "2026-01-01T12:00:00.000Z",
  ...p,
});

const semRede = (v) =>
  Object.defineProperty(navigator, "onLine", { value: !v, configurable: true });

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  semRede(false);
});
afterEach(cleanup);

// ============================================================
// O formulário
// ============================================================
const campo = () => document.getElementById("f-chap");
const chip = (nome) => screen.getByRole("button", { name: nome });
const abrirForm = (o) => {
  useStore.setState({ user: { id: "u1" }, obras: o.id ? [o] : [], toast: null, formAberto: o });
  return render(<ObraForm />);
};
const AVISO = /Dropado é para o que você começou e parou/;

describe("o formulário oferece Fila e Dropado, na ordem", () => {
  it("Lendo, Fila, Em pausa, Dropado, Finalizado", () => {
    abrirForm(obra());
    const chips = [...document.querySelectorAll(".status-obra .chip")].map((b) => b.textContent);
    expect(chips).toEqual(["Lendo", "Fila", "Em pausa", "Dropado", "Finalizado"]);
  });

  it("a criação também oferece Fila", () => {
    abrirForm({});
    expect(chip("Fila")).toBeTruthy();
  });
});

describe("Dropado sem progresso no formulário", () => {
  it("escolher o chip mostra o aviso, e o capítulo não se mexe", () => {
    abrirForm(obra());
    expect(screen.queryByText(AVISO)).toBeNull();
    fireEvent.click(chip("Dropado"));
    expect(screen.getByText(AVISO)).toBeTruthy();
    expect(campo().value).toBe("0");
  });

  it("salvar é recusado: nada vai ao banco, e o formulário fica aberto", async () => {
    abrirForm(obra());
    fireEvent.click(chip("Dropado"));
    await act(async () => fireEvent.click(chip("Salvar alterações")));
    expect(atualizarObra).not.toHaveBeenCalled();
    expect(useStore.getState().formAberto).not.toBeNull();
    expect(useStore.getState().obras[0]).toMatchObject({ status: "comecar", chapter: 0 });
    expect(campo().value).toBe("0");
  });

  it("registrar o progresso no campo tira o aviso, e aí salva", async () => {
    abrirForm(obra());
    fireEvent.click(chip("Dropado"));
    fireEvent.change(campo(), { target: { value: "14" } });
    expect(screen.queryByText(AVISO)).toBeNull();
    await act(async () => fireEvent.click(chip("Salvar alterações")));
    expect(atualizarObra).toHaveBeenCalledWith(
      "o1",
      expect.objectContaining({ status: "dropado", chapter: 14 })
    );
  });

  it("o capítulo inicial do campo também vale", () => {
    abrirForm(obra({ chapter: 4, first_chapter: 5, status: "lendo" }));
    fireEvent.click(chip("Dropado"));
    expect(screen.getByText(AVISO)).toBeTruthy();
  });

  // A pessoa que já estava em Dropado e baixou para 0 pelo − não pode
  // ficar presa na hora de corrigir outro campo.
  it("quem já estava dropado não vê o aviso", () => {
    abrirForm(obra({ status: "dropado", chapter: 0 }));
    expect(screen.queryByText(AVISO)).toBeNull();
  });

  it("Fila sem progresso continua salvando normalmente", async () => {
    abrirForm(obra({ status: "lendo", chapter: 0 }));
    fireEvent.click(chip("Fila"));
    await act(async () => fireEvent.click(chip("Salvar alterações")));
    expect(atualizarObra).toHaveBeenCalledWith(
      "o1",
      expect.objectContaining({ status: "comecar" })
    );
  });
});

// A descoberta abre o formulário JÁ em Fila quando não dá para
// adicionar direto; a obra nasce no zero, como no caminho direto.
describe("o formulário que chega da descoberta", () => {
  it("abre em Fila com o capítulo 0", () => {
    abrirForm({ name: "Vagabond", tipo: "manga", status: "comecar" });
    expect(chip("Fila").className).toMatch(/\bon\b/);
    expect(campo().value).toBe("0");
  });

  it("o cadastro à mão comum continua começando no 1", () => {
    abrirForm({});
    expect(campo().value).toBe("1");
  });
});

// ============================================================
// O <select> do card
// ============================================================
const montarEstante = (obras, aba = "todos") => {
  useStore.setState({
    obras,
    user: { id: "u1" },
    aba,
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
    selecionadas: [],
    novidades: {},
    streak: { atual: 0, hojeLido: false },
    melhor: 0,
    leituras: [],
  });
  return render(<Estante />);
};
const select = () => screen.getByRole("combobox", { name: /Status de Berserk/ });

describe("o <select> do card", () => {
  it("tem os cinco status, na ordem", () => {
    montarEstante([obra()]);
    expect([...select().options].map((o) => o.textContent)).toEqual([
      "Lendo",
      "Fila",
      "Em pausa",
      "Dropado",
      "Finalizado",
    ]);
  });

  it("sem progresso: o select volta, o aviso aparece e nada é gravado", async () => {
    montarEstante([obra()]);
    await act(async () => fireEvent.change(select(), { target: { value: "dropado" } }));
    expect(select().value).toBe("comecar");
    expect(useStore.getState().toast.msg).toMatch(AVISO);
    expect(atualizarObra).not.toHaveBeenCalled();
  });

  it("com progresso: vira Dropado, com a cor do Dropado, e continua na estante", async () => {
    const { container } = montarEstante([obra({ status: "lendo", chapter: 30 })]);
    await act(async () => fireEvent.change(select(), { target: { value: "dropado" } }));
    expect(select().value).toBe("dropado");
    expect(select().className).toMatch(/\bdropado\b/);
    expect(container.querySelector(".card.st-dropado")).toBeTruthy();
    expect(atualizarObra).toHaveBeenCalledWith("o1", { status: "dropado" });
  });

  it("a aba Dropados mostra a obra dropada, e não a da fila", () => {
    montarEstante(
      [obra({ id: "d", status: "dropado", chapter: 3 }), obra({ id: "f", name: "Na fila" })],
      "dropado"
    );
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "Berserk",
    ]);
  });
});

// ============================================================
// A barra do lote
// ============================================================
describe("a barra de seleção", () => {
  it("oferece os cinco status, na ordem", () => {
    useStore.setState({ selecionadas: ["o1"], obras: [obra()] });
    render(<BarraSelecao />);
    const status = [...document.querySelectorAll(".barra-selecao .con-btn")]
      .map((b) => b.textContent)
      .slice(0, 5);
    expect(status).toEqual(["Lendo", "Fila", "Em pausa", "Dropado", "Finalizado"]);
  });
});
