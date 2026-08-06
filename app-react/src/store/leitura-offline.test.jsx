import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { act } from "@testing-library/react";

const registrarLeituraNoBanco = vi.hoisted(() => vi.fn(async () => ({})));
vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async (id, campos) => ({ id, ...campos })),
  criarObra: vi.fn(async (o) => ({ ...o, id: "real" })),
  removerObra: vi.fn(async () => {}),
  lerObra: vi.fn(async () => null),
}));
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: (...a) => registrarLeituraNoBanco(...a),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "./useStore";
import { filaLer, filaLimpar } from "../lib/fila";

const obra = (p = {}) => ({
  id: "1",
  name: "Berserk",
  chapter: 10,
  status: "lendo",
  favorite: false,
  tags: [],
  last_chapter: null,
  tipo: "manga",
  updated_at: "2026-01-04T12:00:00.000Z",
  created_at: "2026-01-01T12:00:00.000Z",
  ...p,
});

const montar = (o = obra()) =>
  useStore.setState({
    obras: [o],
    user: { id: "u1" },
    novidades: {},
    pendentes: 0,
    toast: null,
    selecionadas: [],
    confirmarId: null,
  });

// O navegador diz se há rede por `navigator.onLine`; `lib/fila.js` lê de lá.
const semRede = (sim) =>
  Object.defineProperty(navigator, "onLine", { value: !sim, configurable: true });

beforeEach(() => {
  localStorage.clear();
  filaLimpar();
  registrarLeituraNoBanco.mockClear();
  semRede(false);
});
afterEach(() => semRede(false));

// ---------- O defeito ----------
// A gravação do capítulo caía na fila e era reenviada; a da LEITURA era
// um `.catch(() => {})` que morria ali. Quem lia 30 capítulos no metrô
// via `obras.chapter` subir 30 e o histórico ganhar nada.
describe("ler sem rede não some mais do histórico", () => {
  it("a leitura entra na fila junto com o capítulo", async () => {
    montar();
    semRede(true);

    await act(async () => {
      useStore.getState().mudarCap("1", +30);
      await useStore.getState().gravarCapPendente("1");
    });

    const fila = filaLer();
    const leituras = fila.filter((x) => x.t === "leitura");
    expect(leituras).toHaveLength(1);
    expect(leituras[0]).toMatchObject({ id: "1", delta: 30 });
    // e o capítulo continua sendo enfileirado como sempre
    expect(fila.some((x) => x.t === "update")).toBe(true);
  });

  // Sem o carimbo, o banco põe `now()` — que é a hora da sincronização.
  // A leitura de sexta no metrô apareceria no mapa de calor na segunda.
  it("e leva o instante em que aconteceu, não o da sincronização", async () => {
    montar();
    semRede(true);
    const antes = Date.now();

    await act(async () => {
      useStore.getState().mudarCap("1", +3);
      await useStore.getState().gravarCapPendente("1");
    });

    const { quando } = filaLer().find((x) => x.t === "leitura");
    const t = new Date(quando).getTime();
    expect(t).toBeGreaterThanOrEqual(antes);
    expect(t).toBeLessThanOrEqual(Date.now());
  });

  it("com rede, vai direto para o banco e não enche a fila", async () => {
    montar();

    await act(async () => {
      useStore.getState().mudarCap("1", +2);
      await useStore.getState().gravarCapPendente("1");
    });

    expect(registrarLeituraNoBanco).toHaveBeenCalledTimes(1);
    expect(registrarLeituraNoBanco.mock.calls[0][0]).toBe("1");
    expect(registrarLeituraNoBanco.mock.calls[0][1]).toBe(2);
    expect(filaLer().filter((x) => x.t === "leitura")).toHaveLength(0);
  });

  // A rede pode cair DEPOIS de a chamada sair. A fila recupera, e com o
  // horário certo.
  it("rede que cai no meio da gravação também vai para a fila", async () => {
    montar();
    registrarLeituraNoBanco.mockImplementationOnce(() =>
      Promise.reject(new TypeError("Failed to fetch"))
    );

    await act(async () => {
      useStore.getState().mudarCap("1", +4);
      await useStore.getState().gravarCapPendente("1");
      await Promise.resolve();
    });

    expect(filaLer().filter((x) => x.t === "leitura")).toHaveLength(1);
  });

  // Recuar o capítulo não é leitura: nada a registrar.
  it("delta negativo não registra nada", async () => {
    montar();
    semRede(true);

    await act(async () => {
      useStore.getState().mudarCap("1", -1);
      await useStore.getState().gravarCapPendente("1");
    });

    expect(filaLer().filter((x) => x.t === "leitura")).toHaveLength(0);
  });

  it("digitar o capítulo direto segue o mesmo caminho", async () => {
    montar();
    semRede(true);

    await act(async () => {
      await useStore.getState().definirCap("1", 25);
    });

    const leituras = filaLer().filter((x) => x.t === "leitura");
    expect(leituras).toHaveLength(1);
    expect(leituras[0].delta).toBe(15);
  });
});
