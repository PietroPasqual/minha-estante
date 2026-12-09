import { beforeEach, describe, expect, it } from "vitest";
import { _reiniciar } from "./armazenamento";
import {
  CHAVE_SESSAO_LEITURA,
  MAXIMO_META_SESSAO,
  SESSAO_ANTIGA_MS,
  SESSAO_DESCARTAVEL_MS,
  acrescentarAoTimer,
  criarSessaoLeitura,
  criarTimer,
  decorridoDaSessao,
  descontarAusencia,
  formatarDuracao,
  metaSessaoValida,
  mudarEstadoDaSessao,
  pausarTimer,
  pendurarObra,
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

const MIN = 60_000;

// ---------- o relógio da sessão ----------
// Ele é progressivo e só corre lendo: pausa e intervalo não são leitura,
// e o ritmo do fim da sessão divide por ele.
describe("o relógio da sessão só corre lendo", () => {
  it("conta desde a criação quando nada pausou", () => {
    expect(decorridoDaSessao(criarSessaoLeitura("o", 1_000), 61_000)).toBe(60_000);
  });

  it("a sessão gravada antes do relógio conta tudo desde criadaEm", () => {
    const antiga = criarSessaoLeitura("o", 0);
    expect("tempoPausadoMs" in antiga).toBe(false);
    expect(decorridoDaSessao(antiga, 18 * MIN)).toBe(18 * MIN);
  });

  it("a pausa congela o relógio, e voltar a ler soma o tempo parado", () => {
    let s = mudarEstadoDaSessao(criarSessaoLeitura("o", 0), "pausado", 10 * MIN);
    expect(s.pausadaSessaoEm).toBe(10 * MIN);
    expect(decorridoDaSessao(s, 50 * MIN)).toBe(10 * MIN);

    // pausado → intervalo: a pausa é a mesma, e continua aberta
    s = mudarEstadoDaSessao(s, "intervalo", 20 * MIN);
    expect(s.pausadaSessaoEm).toBe(10 * MIN);

    s = mudarEstadoDaSessao(s, "lendo", 30 * MIN);
    expect(s.tempoPausadoMs).toBe(20 * MIN);
    expect(s.pausadaSessaoEm).toBeNull();
    expect(decorridoDaSessao(s, 40 * MIN)).toBe(20 * MIN);
  });

  it("trocar para o mesmo lado não mexe na pausa", () => {
    const s = criarSessaoLeitura("o", 0);
    expect(mudarEstadoDaSessao(s, "lendo", MIN)).toEqual(s);
  });

  it("voltar a ler sem o instante da pausa não inventa pausa", () => {
    const parada = { ...criarSessaoLeitura("o", 0), estado: "pausado" };
    const s = mudarEstadoDaSessao(parada, "lendo", 5 * MIN);
    expect(s.tempoPausadoMs).toBe(0);
  });

  it("sem sessão, ou com dado estragado, nunca fica negativo", () => {
    expect(decorridoDaSessao(null, 1_000)).toBe(0);
    expect(decorridoDaSessao({ criadaEm: "ontem" }, 1_000)).toBe(0);
    expect(decorridoDaSessao({ criadaEm: 5_000 }, 1_000)).toBe(0);
    expect(decorridoDaSessao({ criadaEm: 0, tempoPausadoMs: 9 * MIN }, MIN)).toBe(0);
    // pausa "aberta no futuro" para no agora, não depois dele
    expect(decorridoDaSessao({ criadaEm: 0, pausadaSessaoEm: 9 * MIN }, MIN)).toBe(MIN);
  });
});

describe("retomar a sessão de ontem não reconta a ausência", () => {
  it("a sessão que ficou lendo volta de onde parou", () => {
    const s = { ...criarSessaoLeitura("o", 0), atualizadaEm: 20 * MIN };
    const retomada = descontarAusencia(s, 30 * 60 * MIN);
    expect(decorridoDaSessao(retomada, 30 * 60 * MIN)).toBe(20 * MIN);
  });

  it("a sessão parada já tem a ausência dentro da pausa", () => {
    const parada = mudarEstadoDaSessao(criarSessaoLeitura("o", 0), "pausado", 5 * MIN);
    expect(descontarAusencia(parada, 99 * MIN)).toBe(parada);
    expect(descontarAusencia(null, 1)).toBeNull();
  });
});

describe("a obra pendurada guarda de onde partiu", () => {
  it("o capítulo de agora vira o ponto de partida da sessão", () => {
    const s = pendurarObra(criarSessaoLeitura(null, 0), { id: "a", chapter: 29 });
    expect(s.obraId).toBe("a");
    expect(s.capituloInicial).toBe(29);
  });

  it("obra ainda sem capítulo parte do zero, como a tela mostra", () => {
    const comA = pendurarObra(criarSessaoLeitura(null, 0), { id: "a", chapter: 29 });
    expect(pendurarObra(comA, { id: "b" }).capituloInicial).toBe(0);
    expect(pendurarObra(comA, { id: "b", chapter: null }).capituloInicial).toBe(0);
    expect(pendurarObra(comA, { id: "b", chapter: "" }).capituloInicial).toBe(0);
  });

  it("capítulo que não é número apaga o ponto de partida da anterior", () => {
    const comA = pendurarObra(criarSessaoLeitura(null, 0), { id: "a", chapter: 29 });
    const comB = pendurarObra(comA, { id: "b", chapter: "abc" });
    expect(comB.obraId).toBe("b");
    expect("capituloInicial" in comB).toBe(false);
    expect("capituloInicial" in pendurarObra(comA, { id: "c", chapter: -1 })).toBe(false);
  });
});

describe("a meta da sessão", () => {
  it.each([
    [5, 5],
    ["10", 10],
    [MAXIMO_META_SESSAO, MAXIMO_META_SESSAO],
    [MAXIMO_META_SESSAO + 1, null],
    [0, null],
    [-3, null],
    [2.5, null],
    ["abc", null],
    ["", null],
    [null, null],
  ])("%s vira %s", (entrada, saida) => {
    expect(metaSessaoValida(entrada)).toBe(saida);
  });
});

describe("os campos novos que voltam do armazenamento", () => {
  const base = () => criarSessaoLeitura("o", 1_000, "u1");

  it("a sessão sem eles volta igual, sem ganhar campo nenhum", () => {
    expect(validarSessaoLeitura(base(), 2_000)).toEqual(base());
  });

  it("os válidos voltam como número", () => {
    const s = validarSessaoLeitura(
      { ...base(), tempoPausadoMs: "500", metaSessao: "5", capituloInicial: 12 },
      2_000
    );
    expect(s.tempoPausadoMs).toBe(500);
    expect(s.metaSessao).toBe(5);
    expect(s.capituloInicial).toBe(12);
  });

  it("o estragado sai sozinho, sem levar a sessão junto", () => {
    const s = validarSessaoLeitura(
      { ...base(), tempoPausadoMs: -1, metaSessao: 0, capituloInicial: null },
      2_000
    );
    expect(s).not.toBeNull();
    expect("tempoPausadoMs" in s).toBe(false);
    expect("metaSessao" in s).toBe(false);
    expect("capituloInicial" in s).toBe(false);
    expect(validarSessaoLeitura({ ...base(), metaSessao: null }, 2_000).metaSessao).toBeNull();
  });

  it("sessão lendo não tem pausa aberta", () => {
    const s = validarSessaoLeitura({ ...base(), pausadaSessaoEm: 1_500 }, 2_000);
    expect(s.pausadaSessaoEm).toBeNull();
  });

  it("a pausa aberta fica entre a criação e a última gravação", () => {
    const parada = { ...base(), estado: "pausado", atualizadaEm: 1_800 };
    expect(validarSessaoLeitura({ ...parada, pausadaSessaoEm: 9_000 }, 2_000).pausadaSessaoEm).toBe(
      1_800
    );
    expect(validarSessaoLeitura({ ...parada, pausadaSessaoEm: 10 }, 2_000).pausadaSessaoEm).toBe(
      1_000
    );
  });

  it("parada de antes do relógio para o relógio na última gravação", () => {
    const parada = { ...base(), estado: "pausado", atualizadaEm: 1_800 };
    const s = validarSessaoLeitura(parada, 9_000);
    expect(s.pausadaSessaoEm).toBe(1_800);
    expect(decorridoDaSessao(s, 9_000)).toBe(800);
  });
});
