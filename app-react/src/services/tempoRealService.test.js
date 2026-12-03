import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sb = vi.hoisted(() => ({ removeChannel: vi.fn() }));
vi.mock("../lib/supabase", () => ({ sb }));

import { acompanharCanal } from "./tempoRealService";

// Um canal falso que guarda o callback de status, para o teste dizer o
// que o servidor respondeu.
function canalFalso() {
  const c = {
    status: null,
    subscribe: vi.fn((cb) => {
      c.status = cb;
      return c;
    }),
  };
  return c;
}

// deixa a promessa do `recuperar` andar
const assentar = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  sb.removeChannel.mockClear();
});
afterEach(() => vi.useRealTimers());

describe("acompanharCanal", () => {
  it("assina com callback de status — sem ele, recusa do servidor passava em silêncio", () => {
    const canal = canalFalso();
    acompanharCanal(canal, {});
    expect(canal.subscribe).toHaveBeenCalledWith(expect.any(Function));
  });

  it("a primeira confirmação não recupera: o estado acabou de ser carregado", async () => {
    const canal = canalFalso();
    const recuperar = vi.fn();
    acompanharCanal(canal, { recuperar });
    canal.status("SUBSCRIBED");
    await assentar();
    expect(recuperar).not.toHaveBeenCalled();
  });

  it("reabertura (a aba voltou) recupera na hora, sem esperar o servidor", async () => {
    const canal = canalFalso();
    const recuperar = vi.fn();
    acompanharCanal(canal, { recuperar, recuperarJa: true });
    await assentar();
    expect(recuperar).toHaveBeenCalledTimes(1);
  });

  it("voltar depois de uma queda recupera o que passou", async () => {
    const canal = canalFalso();
    const recuperar = vi.fn();
    acompanharCanal(canal, { recuperar });
    canal.status("SUBSCRIBED");
    canal.status("CHANNEL_ERROR");
    canal.status("SUBSCRIBED");
    await assentar();
    expect(recuperar).toHaveBeenCalledTimes(1);
  });

  it("recusado pelo servidor (limite de conexões), pergunta ao banco de tempos em tempos", async () => {
    const canal = canalFalso();
    const recuperar = vi.fn();
    acompanharCanal(canal, { recuperar, reservaMs: 60_000 });
    canal.status("CHANNEL_ERROR");
    await vi.advanceTimersByTimeAsync(60_000 * 3);
    expect(
      recuperar,
      "a reserva é o que mantém o app funcionando sem tempo real"
    ).toHaveBeenCalledTimes(3);
  });

  it("TIMED_OUT também liga a reserva", async () => {
    const canal = canalFalso();
    const recuperar = vi.fn();
    acompanharCanal(canal, { recuperar, reservaMs: 1000 });
    canal.status("TIMED_OUT");
    await vi.advanceTimersByTimeAsync(1000);
    expect(recuperar).toHaveBeenCalledTimes(1);
  });

  it("a reserva para quando o canal volta", async () => {
    const canal = canalFalso();
    const recuperar = vi.fn();
    acompanharCanal(canal, { recuperar, reservaMs: 1000 });
    canal.status("CHANNEL_ERROR");
    canal.status("SUBSCRIBED"); // uma recuperação, pela volta
    await vi.advanceTimersByTimeAsync(5000);
    expect(recuperar).toHaveBeenCalledTimes(1);
  });

  it("cancelar remove o canal e não deixa reserva rodando", async () => {
    const canal = canalFalso();
    const recuperar = vi.fn();
    const cancelar = acompanharCanal(canal, { recuperar, reservaMs: 1000 });
    canal.status("CHANNEL_ERROR");
    cancelar();
    // o CLOSED que o próprio removeChannel provoca não religa nada
    canal.status("CLOSED");
    await vi.advanceTimersByTimeAsync(5000);
    expect(sb.removeChannel).toHaveBeenCalledWith(canal);
    expect(recuperar).not.toHaveBeenCalled();
  });

  it("uma recuperação que falha não vira erro solto no navegador", async () => {
    const canal = canalFalso();
    const recuperar = vi.fn(() => Promise.reject(new Error("sem rede")));
    acompanharCanal(canal, { recuperar, recuperarJa: true });
    await assentar();
    expect(recuperar).toHaveBeenCalled();
  });
});
