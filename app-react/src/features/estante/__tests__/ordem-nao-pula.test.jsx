import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, act } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import { esquecerOrdem } from "../../../lib/ordem-estavel";
import Estante from "../Estante";

// ---------- a lista que não pula embaixo do dedo ----------
// Relato do dono: "quando vão para o topo a gente não vai junto e fica
// meio perdido nesse meio tempo, sendo necessário ter que subir".
//
// A estante é ordenada por "Recentes" e toda gravação carimba o
// `updated_at`: marcar o capítulo da décima obra mandava ela para a
// primeira posição NA HORA, com o dedo ainda em cima dela — e o próximo
// toque caía em outra obra.
//
// O que estes testes guardam é o comportamento, não a implementação: a
// obra que você acabou de mexer continua ONDE ESTAVA enquanto a estante
// está aberta, e a ordem de verdade volta nas fronteiras naturais.

const obra = (id, nome, quando, extra = {}) => ({
  id,
  name: nome,
  status: "lendo",
  chapter: 1,
  last_chapter: null,
  tags: [],
  tipo: "manga",
  updated_at: quando,
  ...extra,
});

// Três obras, da mais recente para a mais antiga: A, B, C.
const TRES = [
  obra("a", "Aaa", "2026-03-03T10:00:00.000Z"),
  obra("b", "Bbb", "2026-02-02T10:00:00.000Z"),
  obra("c", "Ccc", "2026-01-01T10:00:00.000Z"),
];

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "eu" },
    obras: TRES,
    aba: "todos",
    busca: "",
    filtroTipo: "",
    tagsAtivas: [],
    notaMin: 0,
    ordem: "recent",
    viewMode: "lista",
    carregando: false,
    pastaAberta: null,
    mostrarArquivadas: false,
    selecionadas: [],
    novidades: {},
    confirmarId: null,
    formAberto: null,
    ...p,
  });

// ---------- o carimbo vem do SERVIDOR, e é ele que reordena ----------
// `mudarCap` só mexe no `chapter` na tela; o `updated_at` novo chega
// quando a gravação responde, uns 450ms depois (o agrupamento do +).
// É AÍ que a lista se reordenava — e é isso que este ajudante encena,
// sem rede: a mesma obra, com o carimbo de agora.
const respostaDoServidor = (id, quando = "2026-09-09T10:00:00.000Z") =>
  act(() =>
    useStore.setState((s) => ({
      obras: s.obras.map((o) => (o.id === id ? { ...o, updated_at: quando } : o)),
    }))
  );

// A ordem que está na TELA, e não a que o store guarda: é a tela que
// pulava.
const naTela = (container) =>
  [...container.querySelectorAll("[data-id]")].map((n) => n.getAttribute("data-id"));

beforeEach(() => {
  esquecerOrdem();
  montar();
});
afterEach(() => {
  cleanup();
  esquecerOrdem();
});

describe("a obra que você acabou de mexer não salta para o topo", () => {
  it("marcar o capítulo da última não muda a ordem da tela", () => {
    const { container } = render(<Estante />);
    expect(naTela(container)).toEqual(["a", "b", "c"]);

    // O `+` da terceira obra. É o mesmo caminho do dedo: o botão do
    // card, não a ação do store chamada à mão.
    const maisDaC = [...container.querySelectorAll('[data-id="c"] .stepper')].at(-1);
    fireEvent.click(maisDaC);

    // O capítulo subiu…
    expect(useStore.getState().obras.find((o) => o.id === "c").chapter).toBe(2);
    // …a gravação respondeu com o carimbo novo, que é o que reordena…
    respostaDoServidor("c");
    // …e a obra continua no lugar dela.
    expect(naTela(container)).toEqual(["a", "b", "c"]);
  });

  it("o congelamento é da POSIÇÃO, não do conteúdo", () => {
    const { container } = render(<Estante />);
    const maisDaC = [...container.querySelectorAll('[data-id="c"] .stepper')].at(-1);
    fireEvent.click(maisDaC);
    // O número novo está na tela — congelar a ordem não pode congelar o
    // card junto.
    expect(container.querySelector('[data-id="c"] .cap-num').textContent).toBe("2");
  });

  it("obra NOVA aparece no topo, e não escondida no lugar de sempre", () => {
    const { container } = render(<Estante />);
    // Quem acabou de cadastrar precisa VER o que cadastrou. Entrou obra
    // na lista: o retrato é descartado e a ordem é recalculada.
    act(() =>
      useStore.setState({ obras: [obra("d", "Ddd", "2026-04-04T10:00:00.000Z"), ...TRES] })
    );
    expect(naTela(container)).toEqual(["d", "a", "b", "c"]);
  });

  it("sair da estante e voltar traz a ordem de verdade", () => {
    const { container, unmount } = render(<Estante />);
    const maisDaC = [...container.querySelectorAll('[data-id="c"] .stepper')].at(-1);
    fireEvent.click(maisDaC);
    respostaDoServidor("c");
    expect(naTela(container)).toEqual(["a", "b", "c"]);

    // É o que acontece ao abrir o Social, o Perfil ou o Em alta: a
    // estante desmonta. Ao voltar, o que você leu está no topo.
    unmount();
    const volta = render(<Estante />);
    expect(naTela(volta.container)).toEqual(["c", "a", "b"]);
  });

  it("trocar de aba recalcula a ordem", () => {
    const { container, rerender } = render(<Estante />);
    const maisDaC = [...container.querySelectorAll('[data-id="c"] .stepper')].at(-1);
    fireEvent.click(maisDaC);
    respostaDoServidor("c");
    expect(naTela(container)).toEqual(["a", "b", "c"]);

    // Mudar o contexto (aba, busca, filtro, ordenação) é pedir uma
    // lista nova — e uma lista nova vem ordenada.
    act(() => useStore.setState({ aba: "lendo" }));
    rerender(<Estante />);
    expect(naTela(container)).toEqual(["c", "a", "b"]);
  });
});

// ---------- e os favoritos vêm na frente ----------
// Pedido do dono: "na estante tem que deixar os favoritos no topo". Só
// na ordenação padrão, que foi a escolha dele — as outras três são
// ordens que a pessoa pede explicitamente.
describe("favoritos no topo", () => {
  it("o favorito mais antigo passa na frente do não-favorito mais novo", () => {
    montar({
      obras: [
        obra("a", "Aaa", "2026-03-03T10:00:00.000Z"),
        obra("b", "Bbb", "2026-02-02T10:00:00.000Z"),
        obra("c", "Ccc", "2026-01-01T10:00:00.000Z", { favorite: true }),
      ],
    });
    const { container } = render(<Estante />);
    expect(naTela(container)).toEqual(["c", "a", "b"]);
  });

  it("em A–Z o alfabeto continua mandando", () => {
    montar({
      ordem: "az",
      obras: [
        obra("a", "Aaa", "2026-03-03T10:00:00.000Z"),
        obra("z", "Zzz", "2026-02-02T10:00:00.000Z", { favorite: true }),
      ],
    });
    const { container } = render(<Estante />);
    expect(naTela(container)).toEqual(["a", "z"]);
  });
});

// ---------- o teto do capítulo, pelo caminho do dedo ----------
// A regra mora em `lib/releitura.js` (com os testes de unidade dela); o
// que este arquivo cobre é o botão da tela chegando lá.
describe("o + para no total", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("não passa do último capítulo cadastrado", () => {
    montar({
      obras: [
        // já acima do total e fora de "finalizado": é a obra em que o
        // número subia para sempre
        obra("a", "Aaa", "2026-03-03T10:00:00.000Z", { chapter: 210, last_chapter: 206 }),
        obra("b", "Bbb", "2026-02-02T10:00:00.000Z", { chapter: 205, last_chapter: 206 }),
      ],
    });
    const { container } = render(<Estante />);

    const mais = (id) => [...container.querySelectorAll(`[data-id="${id}"] .stepper`)].at(-1);

    // quem já estava acima do total não sobe mais — e não CAI
    fireEvent.click(mais("a"));
    expect(useStore.getState().obras.find((o) => o.id === "a").chapter).toBe(210);
    // e o aviso diz onde está o total (o toast mora no store; quem o
    // desenha é o App, e não a estante)
    expect(useStore.getState().toast.msg).toMatch(/aumente o total/i);

    // quem estava um antes do fim chega ao fim, e para lá
    fireEvent.click(mais("b"));
    expect(useStore.getState().obras.find((o) => o.id === "b").chapter).toBe(206);
  });
});
