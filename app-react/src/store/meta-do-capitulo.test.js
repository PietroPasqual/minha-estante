import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async (id, campos) => ({ id, ...campos })),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
  lerObra: vi.fn(async () => null),
}));
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasRecentes: vi.fn(async () => []),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));
vi.mock("../services/metaService", () => ({
  lerMetaDoBanco: vi.fn(async () => null),
  salvarMeta: vi.fn(async () => ({})),
}));

import { useStore } from "./useStore";
import { semanaAtual } from "../lib/meta";

// ---------- "coloca e tira, e o contador semanal contabiliza" ----------
// Relato do dono. E era isso mesmo: o `+` somava na meta da semana no
// clique, e o `−` não devolvia nada. Colocar e tirar um capítulo deixava
// +1 na barra para sempre — e quem fica ajustando o número (o caso do
// relato) inflava a meta sem ter lido nada.
//
// A regra passou a seguir o CAPÍTULO: subir soma, descer devolve — no
// máximo o que aquela obra pôs na semana. Não depende de tempo nenhum,
// e é isso que estes testes guardam: a primeira versão do conserto
// amarrou a devolução à leva de 450ms e falhava justamente no jeito que
// a pessoa faz (clicar, olhar, desfazer um segundo depois).

const obra = (p = {}) => ({
  id: "o1",
  name: "Berserk",
  chapter: 100,
  last_chapter: null,
  status: "lendo",
  favorite: false,
  tags: [],
  tipo: "manga",
  updated_at: "2026-01-04T12:00:00.000Z",
  created_at: "2026-01-01T12:00:00.000Z",
  ...p,
});

const montar = (o = obra()) => {
  localStorage.clear();
  useStore.setState({
    obras: [o],
    user: { id: "u1" },
    meta: { alvo: 30, lidos: 0, semana: semanaAtual() },
    novidades: {},
    leituras: [],
    streak: { atual: 0, hojeLido: false },
    melhor: 0,
    toast: null,
  });
};

const lidos = () => useStore.getState().meta.lidos;
const cap = () => useStore.getState().obras[0].chapter;

beforeEach(() => {
  vi.useFakeTimers();
  montar();
});
// A leva de cliques vive num módulo (`pendenteCap`, no estanteSlice), e
// não no store: sem descarregá-la, a leva de um teste continuava aberta
// no seguinte e o `creditado` dela era descontado de outra conta. É a
// mesma porta que o app usa ao esconder a página.
afterEach(() => {
  useStore.getState().gravarCapsPendentes();
  vi.useRealTimers();
});

describe("a meta semanal conta o que foi lido, não os cliques", () => {
  it("colocar e tirar fecha em zero", () => {
    useStore.getState().mudarCap("o1", +1);
    expect(lidos()).toBe(1); // a barra anda NA HORA, sem esperar os 450ms
    useStore.getState().mudarCap("o1", -1);
    expect(lidos()).toBe(0);
    expect(cap()).toBe(100);
  });

  it("o vaivém do relato não infla nada", () => {
    for (let i = 0; i < 5; i++) {
      useStore.getState().mudarCap("o1", +1);
      useStore.getState().mudarCap("o1", -1);
    }
    expect(lidos()).toBe(0);
    expect(cap()).toBe(100);
  });

  it("subir cinco e voltar dois conta três", () => {
    for (let i = 0; i < 5; i++) useStore.getState().mudarCap("o1", +1);
    expect(lidos()).toBe(5);
    useStore.getState().mudarCap("o1", -1);
    useStore.getState().mudarCap("o1", -1);
    expect(lidos()).toBe(3);
    expect(cap()).toBe(103);
  });

  // ---------- o caso que reprovou o primeiro conserto ----------
  // Clicar, olhar, e desfazer um segundo depois. A leva de gravação já
  // fechou (450ms), e mesmo assim a devolução tem de acontecer: quem
  // desfaz não leu. Medido no navegador antes de virar teste.
  it("desfazer DEPOIS que a gravação já saiu também devolve", () => {
    useStore.getState().mudarCap("o1", +1);
    expect(lidos()).toBe(1);
    vi.advanceTimersByTime(2000); // a leva fechou, a gravação foi

    useStore.getState().mudarCap("o1", -1);
    expect(lidos()).toBe(0);
    expect(cap()).toBe(100);
  });

  // Cada obra devolve o que ELA pôs: apertar − numa obra que você não
  // leu nesta semana não pode descontar o que outra obra contou.
  it("uma obra não devolve o que a outra contou", () => {
    useStore.setState({
      obras: [obra(), obra({ id: "o2", name: "Vagabond", chapter: 50 })],
    });
    useStore.getState().mudarCap("o1", +1);
    expect(lidos()).toBe(1);

    useStore.getState().mudarCap("o2", -1);
    expect(lidos(), "a o2 nunca contou nesta semana").toBe(1);
    useStore.getState().mudarCap("o2", -1);
    expect(lidos()).toBe(1);
  });

  // A guarda que impede a correção de virar castigo: descer mais do que
  // se subiu não pode deixar a barra negativa nem descontar o que outra
  // obra leu. A devolução para quando o crédito daquela obra acaba.
  it("descer mais do que subiu para em zero, e não abaixo", () => {
    for (let i = 0; i < 3; i++) useStore.getState().mudarCap("o1", +1);
    expect(lidos()).toBe(3);

    for (let i = 0; i < 5; i++) useStore.getState().mudarCap("o1", -1);
    expect(lidos()).toBe(0);
    expect(cap()).toBe(98);
  });

  // Era contagem dupla: os cliques contavam por si, e o número digitado
  // contava o delta inteiro da leva por cima.
  it("digitar o número depois de clicar não conta duas vezes", async () => {
    for (let i = 0; i < 5; i++) useStore.getState().mudarCap("o1", +1);
    expect(lidos()).toBe(5);
    await useStore.getState().definirCap("o1", 105);
    expect(lidos()).toBe(5);
    expect(cap()).toBe(105);
  });

  it("digitar um número menor devolve o que aquela obra contou", async () => {
    for (let i = 0; i < 5; i++) useStore.getState().mudarCap("o1", +1);
    await useStore.getState().definirCap("o1", 100);
    expect(lidos()).toBe(0);
    expect(cap()).toBe(100);
  });

  it("digitar direto conta o que subiu", async () => {
    await useStore.getState().definirCap("o1", 110);
    expect(lidos()).toBe(10);
  });
});
