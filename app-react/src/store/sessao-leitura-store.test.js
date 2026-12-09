import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decorridoDaSessao } from "../lib/sessaoLeitura";
import { criarSessaoLeituraSlice } from "./sessaoLeituraSlice";

function montarStore() {
  let estado;
  const mostrarToast = vi.fn();
  const get = () => estado;
  const set = (mudanca) => {
    estado = { ...estado, ...(typeof mudanca === "function" ? mudanca(estado) : mudanca) };
  };
  estado = { mostrarToast, user: { id: "u1" }, ...criarSessaoLeituraSlice(set, get) };
  return { get, mostrarToast };
}

beforeEach(() => localStorage.clear());

describe("uma única sessão de leitura", () => {
  it("inicia a primeira obra no modo Foco", () => {
    const { get } = montarStore();
    expect(get().iniciarSessaoLeitura({ id: "a" })).toBe(true);
    expect(get().sessaoLeitura.obraId).toBe("a");
    expect(get().sessaoLeitura.usuarioId).toBe("u1");
    expect(get().modoFocoAberto).toBe(true);
  });

  it("pede confirmação antes de substituir outra obra", () => {
    const { get } = montarStore();
    get().iniciarSessaoLeitura({ id: "a" });
    expect(get().iniciarSessaoLeitura({ id: "b", name: "Outra" })).toBe(false);
    expect(get().sessaoLeitura.obraId).toBe("a");
    expect(get().trocaSessaoPendente.id).toBe("b");
    get().confirmarTrocaSessao();
    expect(get().sessaoLeitura.obraId).toBe("b");
  });

  it("pausar a sessão também congela o limite de leitura", () => {
    const { get } = montarStore();
    get().iniciarSessaoLeitura({ id: "a" });
    get().iniciarLimiteLeitura(25);
    get().alternarPausaSessao();
    expect(get().sessaoLeitura.estado).toBe("pausado");
    expect(get().sessaoLeitura.limiteLeitura.estado).toBe("pausado");
    get().alternarPausaSessao();
    expect(get().sessaoLeitura.limiteLeitura.estado).toBe("em_andamento");
  });

  it("mantém limite e pausa independentes", () => {
    const { get } = montarStore();
    get().iniciarSessaoLeitura({ id: "a" });
    get().iniciarLimiteLeitura(25);
    get().iniciarCronometroPausa(5);
    expect(get().sessaoLeitura.estado).toBe("intervalo");
    expect(get().sessaoLeitura.limiteLeitura.estado).toBe("pausado");
    expect(get().sessaoLeitura.cronometroPausa.estado).toBe("em_andamento");
    get().voltarParaLeitura();
    expect(get().sessaoLeitura.estado).toBe("lendo");
    expect(get().sessaoLeitura.limiteLeitura.estado).toBe("em_andamento");
    expect(get().sessaoLeitura.cronometroPausa.estado).toBe("cancelado");
  });

  it("encerra sem alterar progresso de obra", () => {
    const { get } = montarStore();
    get().iniciarSessaoLeitura({ id: "a" });
    get().encerrarSessaoLeitura();
    expect(get().sessaoLeitura).toBeNull();
    expect(get().modoFocoAberto).toBe(false);
  });
});

// ---------- o relógio da sessão, dirigido pela loja ----------
// As ações é que abrem e fecham a pausa do relógio; o relógio em si é a
// subtração do `decorridoDaSessao`. Aqui o tempo é de mentira para dar
// para pular dez minutos sem esperar dez minutos.
describe("o relógio da sessão acompanha as ações", () => {
  const MIN = 60_000;
  const em = (ms) => vi.setSystemTime(ms);
  beforeEach(() => vi.useFakeTimers({ now: 0 }));
  afterEach(() => vi.useRealTimers());

  it("pausar a sessão congela, retomar continua de onde parou", () => {
    const { get } = montarStore();
    get().iniciarSessaoLeitura({ id: "a", chapter: 3 });
    em(10 * MIN);
    get().alternarPausaSessao();
    em(40 * MIN);
    expect(decorridoDaSessao(get().sessaoLeitura, Date.now())).toBe(10 * MIN);
    get().alternarPausaSessao();
    em(45 * MIN);
    expect(decorridoDaSessao(get().sessaoLeitura, Date.now())).toBe(15 * MIN);
    expect(get().sessaoLeitura.tempoPausadoMs).toBe(30 * MIN);
  });

  it("o intervalo também para o relógio, e voltar a ler o solta", () => {
    const { get } = montarStore();
    get().iniciarSessaoLeitura({ id: "a" });
    em(5 * MIN);
    get().iniciarCronometroPausa(5);
    em(9 * MIN);
    get().voltarParaLeitura();
    em(10 * MIN);
    expect(decorridoDaSessao(get().sessaoLeitura, Date.now())).toBe(6 * MIN);
  });

  it("começar um limite de leitura com a sessão parada volta a contar", () => {
    const { get } = montarStore();
    get().iniciarSessaoLeitura({ id: "a" });
    get().alternarPausaSessao();
    em(7 * MIN);
    get().iniciarLimiteLeitura(25);
    expect(get().sessaoLeitura.estado).toBe("lendo");
    expect(get().sessaoLeitura.tempoPausadoMs).toBe(7 * MIN);
  });

  it("cancelar a pausa deixa a sessão parada, com o relógio parado", () => {
    const { get } = montarStore();
    get().iniciarSessaoLeitura({ id: "a" });
    em(2 * MIN);
    get().iniciarCronometroPausa(5);
    em(3 * MIN);
    get().cancelarCronometroPausa();
    expect(get().sessaoLeitura.estado).toBe("pausado");
    expect(get().sessaoLeitura.pausadaSessaoEm).toBe(2 * MIN);
  });

  it("retomar a sessão de ontem não conta o dia que passou", () => {
    const { get } = montarStore();
    get().iniciarSessaoLeitura({ id: "a" });
    em(20 * MIN);
    get().definirMetaSessao(5); // a última gravação: 20 min de leitura
    em(30 * 60 * MIN);
    get().aceitarSessaoAntiga();
    expect(decorridoDaSessao(get().sessaoLeitura, Date.now())).toBe(20 * MIN);
  });
});

describe("a obra e a meta da sessão", () => {
  it("a obra pendurada guarda o capítulo de partida, e a troca também", () => {
    const { get } = montarStore();
    get().iniciarSessaoLeitura({ id: "a", chapter: 29 });
    expect(get().sessaoLeitura.capituloInicial).toBe(29);
    get().iniciarSessaoLeitura({ id: "b", chapter: 4 });
    get().confirmarTrocaSessao();
    expect(get().sessaoLeitura.capituloInicial).toBe(4);
    get().definirObraDaSessao({ id: "c", chapter: 0 });
    expect(get().sessaoLeitura).toMatchObject({ obraId: "c", capituloInicial: 0 });
  });

  it("a meta entra, troca e sai; o que não é meta não muda nada", () => {
    const { get } = montarStore();
    expect(get().definirMetaSessao(5), "sem sessão não há meta").toBe(false);
    get().iniciarSessaoLeitura({ id: "a" });
    expect(get().definirMetaSessao(5)).toBe(true);
    expect(get().sessaoLeitura.metaSessao).toBe(5);
    expect(get().definirMetaSessao(0)).toBe(false);
    expect(get().definirMetaSessao("abc")).toBe(false);
    expect(get().sessaoLeitura.metaSessao).toBe(5);
    expect(get().definirMetaSessao(null)).toBe(true);
    expect(get().sessaoLeitura.metaSessao).toBeNull();
  });
});
