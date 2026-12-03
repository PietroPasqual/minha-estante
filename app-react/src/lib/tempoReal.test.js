import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ESPERA_ESCONDIDA_MS,
  ouvirTempoReal,
  reiniciarTempoReal,
  tempoRealLigado,
} from "./tempoReal";

// ---------- aba escondida libera a vaga de conexão ----------
// O plano do Supabase limita quantos websockets ficam abertos AO MESMO
// TEMPO, e cada pessoa com o app aberto é um. Quem deixou a aba atrás de
// outras ou bloqueou o celular não precisa ocupar vaga — mas quem só
// trocou de app por dez segundos também não pode pagar uma reconexão.

const mostrar = (estado) => {
  Object.defineProperty(document, "visibilityState", { value: estado, configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
};

beforeEach(() => {
  vi.useFakeTimers();
  reiniciarTempoReal();
  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
});
afterEach(() => {
  reiniciarTempoReal();
  vi.useRealTimers();
});

describe("tempo real e a aba escondida", () => {
  it("começa ligado", () => {
    expect(tempoRealLigado()).toBe(true);
  });

  it("esconder por pouco tempo não desliga", () => {
    tempoRealLigado();
    mostrar("hidden");
    vi.advanceTimersByTime(ESPERA_ESCONDIDA_MS - 1000);
    mostrar("visible");
    vi.advanceTimersByTime(ESPERA_ESCONDIDA_MS);
    expect(tempoRealLigado(), "trocar de app e voltar não pode custar reconexão").toBe(true);
  });

  it("escondida além da espera, desliga — e avisa quem ouve", () => {
    const ouvinte = vi.fn();
    ouvirTempoReal(ouvinte);
    mostrar("hidden");
    vi.advanceTimersByTime(ESPERA_ESCONDIDA_MS);
    expect(tempoRealLigado()).toBe(false);
    expect(ouvinte).toHaveBeenCalledTimes(1);
  });

  it("voltar a ficar visível religa na hora", () => {
    const ouvinte = vi.fn();
    ouvirTempoReal(ouvinte);
    mostrar("hidden");
    vi.advanceTimersByTime(ESPERA_ESCONDIDA_MS);
    mostrar("visible");
    expect(tempoRealLigado()).toBe(true);
    expect(ouvinte).toHaveBeenCalledTimes(2);
  });

  it("aba que já nasce escondida conta a espera desde o início", () => {
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    expect(tempoRealLigado()).toBe(true);
    vi.advanceTimersByTime(ESPERA_ESCONDIDA_MS);
    expect(tempoRealLigado()).toBe(false);
  });

  it("um ouvinte que estoura não impede os outros", () => {
    const segundo = vi.fn();
    ouvirTempoReal(() => {
      throw new Error("quebrei");
    });
    ouvirTempoReal(segundo);
    mostrar("hidden");
    vi.advanceTimersByTime(ESPERA_ESCONDIDA_MS);
    expect(segundo).toHaveBeenCalled();
  });
});
