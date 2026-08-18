import { beforeEach, describe, expect, it } from "vitest";
import { _reiniciar } from "./armazenamento";
import {
  CHAVE_SESSAO_LEITURA,
  SESSAO_ANTIGA_MS,
  SESSAO_DESCARTAVEL_MS,
  acrescentarAoTimer,
  criarSessaoLeitura,
  criarTimer,
  formatarDuracao,
  pausarTimer,
  persistirSessaoLeitura,
  reconciliarTimer,
  restanteDoTimer,
  restaurarSessaoLeitura,
  retomarTimer,
  validarSessaoLeitura,
} from "./sessaoLeitura";

beforeEach(() => {
  localStorage.clear();
  _reiniciar();
});

describe("cronômetros da sessão usam horário absoluto", () => {
  it("recalcula o restante depois de tempo em segundo plano", () => {
    const timer = criarTimer(10, 1_000);
    expect(restanteDoTimer(timer, 121_000)).toBe(480_000);
    expect(reconciliarTimer(timer, 601_000).estado).toBe("finalizado");
  });

  it("pausa e retoma sem contar o tempo parado", () => {
    const pausado = pausarTimer(criarTimer(5, 10_000), 70_000);
    expect(pausado.estado).toBe("pausado");
    expect(restanteDoTimer(pausado, 9_000_000)).toBe(240_000);

    const retomado = retomarTimer(pausado, 9_000_000);
    expect(retomado.endsAt).toBe(9_240_000);
  });

  it("aceita acrescentar tempo, mas respeita o limite central", () => {
    const timer = criarTimer(715, 0);
    expect(acrescentarAoTimer(timer, 5, 0).duracaoMs).toBe(720 * 60_000);
    expect(acrescentarAoTimer(timer, 10, 0)).toEqual(timer);
  });

  it("formata duração curta e longa", () => {
    expect(formatarDuracao(61_000)).toBe("01:01");
    expect(formatarDuracao(3_661_000)).toBe("01:01:01");
  });
});

describe("restauração confiável da sessão", () => {
  it("preserva e reconcilia uma sessão após atualizar a página", () => {
    const sessao = criarSessaoLeitura("obra-1", 1_000);
    sessao.limiteLeitura = criarTimer(1, 1_000);
    sessao.atualizadaEm = 1_000;
    persistirSessaoLeitura(sessao);

    const restaurada = restaurarSessaoLeitura(31_000);
    expect(restaurada.antiga).toBe(false);
    expect(restanteDoTimer(restaurada.sessao.limiteLeitura, 31_000)).toBe(30_000);
  });

  it("avisa antes de restaurar sessão com mais de 24 horas", () => {
    const agora = 2_000 + SESSAO_ANTIGA_MS + 1;
    const sessao = criarSessaoLeitura("obra-1", 2_000);
    persistirSessaoLeitura(sessao);
    expect(restaurarSessaoLeitura(agora).antiga).toBe(true);
  });

  it("descarta sessão excessivamente antiga", () => {
    const sessao = criarSessaoLeitura("obra-1", 2_000);
    persistirSessaoLeitura(sessao);
    const restaurada = restaurarSessaoLeitura(2_000 + SESSAO_DESCARTAVEL_MS + 1);
    expect(restaurada.sessao).toBeNull();
    expect(localStorage.getItem(CHAVE_SESSAO_LEITURA)).toBeNull();
  });

  it("descarta JSON e timers corrompidos sem lançar", () => {
    localStorage.setItem(CHAVE_SESSAO_LEITURA, "{quebrado");
    expect(restaurarSessaoLeitura().sessao).toBeNull();

    const sessao = criarSessaoLeitura("obra-1", 1_000);
    sessao.limiteLeitura = { ...criarTimer(5, 1_000), endsAt: "não é data" };
    expect(validarSessaoLeitura(sessao, 2_000).limiteLeitura.estado).toBe("inativo");
  });
});
