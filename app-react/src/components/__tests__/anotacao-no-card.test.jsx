import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";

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
import { saneiaNotasNoCard } from "../../store/uiSlice";
import Card from "../Card";

const TEXTO = "Reler o arco do Jeju depois";

const obra = (p = {}) => ({
  id: "1",
  name: "Solo Leveling",
  chapter: 12,
  status: "lendo",
  favorite: false,
  tags: [],
  cover_url: null,
  link: "",
  rating: 9,
  notes: TEXTO,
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

const montar = (mostrarNotasNoCard, props = {}) => {
  useStore.setState({
    obras: [obra(props)],
    user: { id: "u1" },
    selecionadas: [],
    notasComunidade: {},
    capasQuebradas: {},
    confirmarId: null,
    mostrarNotasNoCard,
  });
  return render(<Card obra={obra(props)} />);
};

const anotacao = () => screen.queryByRole("button", { name: TEXTO });

afterEach(cleanup);

// ---------- a anotação no card ----------
// Ela sempre apareceu, e agora tem interruptor (Configurações →
// Aparência). Estes testes prendem as duas pontas que um interruptor
// novo costuma soltar: o padrão, que não pode tirar nada de quem já
// tinha; e o desligado, que não pode APAGAR nada — só deixar de
// mostrar.
describe("a anotação aparece no card conforme a chave", () => {
  beforeEach(() => useStore.setState({ selecionadas: [] }));

  it("ligada, o texto da anotação está no card", () => {
    montar(true);
    expect(anotacao()).toBeTruthy();
  });

  it("desligada, o card não mostra a anotação", () => {
    montar(false);
    expect(anotacao()).toBeNull();
  });

  // O medo que o interruptor levanta, e a promessa que a frase de ajuda
  // do painel faz: desligar é deixar de MOSTRAR. Se um dia alguém
  // resolver "limpar" a anotação junto com a chave, é aqui que quebra.
  it("desligada, o texto continua na obra — o que sai é a exibição", () => {
    montar(false);
    expect(useStore.getState().obras[0].notes).toBe(TEXTO);
  });

  // Obra sem anotação nunca teve o bloco; a chave ligada não pode criar
  // um vazio com a borda dourada e o espaço dele.
  it("ligada, obra sem anotação não ganha um bloco vazio", () => {
    montar(true, { notes: null });
    expect(document.querySelector(".card-notes")).toBeNull();
  });
});

// ---------- o `-webkit-line-clamp` que nunca saía ----------
// O JSX escrevia `aberta` e o CSS só tinha `.card-notes.open`: tocar na
// anotação alternava um estado que nenhuma regra lia, então o texto
// longo ficava presa em duas linhas e o `title` prometia um "Toque para
// expandir" que não expandia. Este teste é a ponte entre as duas
// palavras — ele falha se elas voltarem a divergir.
describe("expandir a anotação usa a classe que o CSS conhece", () => {
  beforeEach(() => useStore.setState({ selecionadas: [] }));

  it("o toque acrescenta `open`, que é o seletor do index.css", () => {
    montar(true);
    const botao = anotacao();
    expect(botao.className).not.toMatch(/\bopen\b/);
    fireEvent.click(botao);
    expect(botao.className).toMatch(/\bopen\b/);
  });

  it("e o estado é anunciado, não só desenhado", () => {
    montar(true);
    const botao = anotacao();
    expect(botao.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(botao);
    expect(botao.getAttribute("aria-expanded")).toBe("true");
  });
});

// ---------- o valor guardado ----------
// Pura e testada direto, como o `saneiaView` ao lado dela. O que
// importa é a assimetria: só um "0" explícito desliga.
describe("o que estava guardado vira a chave", () => {
  it('só o "0" explícito desliga', () => {
    expect(saneiaNotasNoCard("0")).toBe(false);
  });

  it("chave ausente fica ligada — o padrão preserva o que já se via", () => {
    expect(saneiaNotasNoCard(null)).toBe(true);
  });

  it("lixo de outra versão fica ligado, e não some com a anotação", () => {
    expect(saneiaNotasNoCard("kanban")).toBe(true);
    expect(saneiaNotasNoCard("")).toBe(true);
  });
});
