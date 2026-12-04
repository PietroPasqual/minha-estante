import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Canais gravados: quantos estão ABERTOS agora é o número que este
// arquivo existe para prender — é ele que vira websocket no servidor.
const canais = vi.hoisted(() => []);
const sb = vi.hoisted(() => ({
  channel(nome) {
    const c = {
      nome,
      aberto: true,
      on(_ev, _f, cb) {
        this.cb = cb;
        return this;
      },
      subscribe(status) {
        this.status = status;
        return this;
      },
    };
    canais.push(c);
    return c;
  },
  removeChannel(c) {
    c.aberto = false;
  },
}));
vi.mock("../lib/supabase", () => ({ sb }));

const listarObras = vi.hoisted(() => vi.fn());
vi.mock("../services/estanteService", () => ({ listarObras }));

import { useStore } from "../store/useStore";
import { useRealtimeObras } from "./useRealtimeObras";
import { useMensagens } from "./useMensagens";
import { ESPERA_ESCONDIDA_MS, reiniciarTempoReal } from "../lib/tempoReal";
import { limparOuvintes, ouvirRecuperacao } from "../lib/mensagensRecebidas";

function App() {
  useRealtimeObras();
  useMensagens();
  return null;
}

const abertos = () => canais.filter((c) => c.aberto).map((c) => c.nome.split("-")[0]);

const mostrar = (estado) =>
  act(() => {
    Object.defineProperty(document, "visibilityState", { value: estado, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });

const carregarNaoLidas = vi.fn();
const obra = { id: "o1", user_id: "u1", name: "Frieren", chapter: 5, notes: "nota" };

beforeEach(() => {
  vi.useFakeTimers();
  reiniciarTempoReal();
  limparOuvintes();
  canais.length = 0;
  listarObras.mockReset();
  carregarNaoLidas.mockReset();
  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  useStore.setState({ user: { id: "u1" }, obras: [obra], carregarNaoLidas });
});
afterEach(() => {
  cleanup();
  reiniciarTempoReal();
  vi.useRealTimers();
});

describe("aba escondida libera a conexão de tempo real", () => {
  it("com a aba visível, os dois canais de sempre ficam abertos", () => {
    render(<App />);
    expect(abertos().sort()).toEqual(["msgs", "obras"]);
  });

  it("escondida por pouco tempo, nada fecha", () => {
    render(<App />);
    mostrar("hidden");
    act(() => vi.advanceTimersByTime(ESPERA_ESCONDIDA_MS - 1000));
    expect(abertos()).toHaveLength(2);
  });

  it("escondida além da espera, fecha TODOS — é o que fecha o websocket", () => {
    render(<App />);
    mostrar("hidden");
    act(() => vi.advanceTimersByTime(ESPERA_ESCONDIDA_MS));
    expect(abertos(), "sobrou canal aberto: o websocket continua ocupando vaga").toEqual([]);
  });

  it("de volta, reabre e recupera o que mudou nos outros aparelhos", async () => {
    render(<App />);
    mostrar("hidden");
    act(() => vi.advanceTimersByTime(ESPERA_ESCONDIDA_MS));

    // enquanto isso, no celular: capítulo 9 (a linha vem sem a nota)
    listarObras.mockResolvedValue([{ id: "o1", user_id: "u1", name: "Frieren", chapter: 9 }]);
    const conversaAberta = vi.fn();
    ouvirRecuperacao(conversaAberta);

    mostrar("visible");
    await act(() => vi.advanceTimersByTimeAsync(0));

    expect(abertos().sort()).toEqual(["msgs", "obras"]);
    const [o] = useStore.getState().obras;
    expect(o.chapter, "o capítulo do outro aparelho não chegou").toBe(9);
    expect(o.notes, "a recuperação apagou a anotação").toBe("nota");
    expect(carregarNaoLidas, "o pontinho de não lida não foi recalculado").toHaveBeenCalled();
    expect(conversaAberta, "a conversa aberta não recarregou").toHaveBeenCalled();
  });

  it("na primeira abertura não recupera nada: a carga inicial acabou de rodar", async () => {
    render(<App />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(listarObras).not.toHaveBeenCalled();
    expect(carregarNaoLidas).not.toHaveBeenCalled();
  });
});

describe("servidor recusa o canal (limite de conexões do plano)", () => {
  it("as mensagens passam a vir do banco de tempos em tempos", async () => {
    render(<App />);
    const msgs = canais.find((c) => c.nome.startsWith("msgs-"));
    act(() => msgs.status("CHANNEL_ERROR"));
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(carregarNaoLidas, "sem tempo real, ninguém mais via mensagem nova").toHaveBeenCalled();
  });
});
