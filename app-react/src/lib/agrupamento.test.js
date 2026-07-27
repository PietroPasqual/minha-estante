import { describe, it, expect, beforeEach, vi } from "vitest";

const atualizarObra = vi.fn(async () => ({}));
const registrarLeituraNoBanco = vi.fn(async () => ({}));

vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: (...a) => atualizarObra(...a),
  criarObra: vi.fn(async (o) => ({ ...o, id: "novo" })),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: (...a) => registrarLeituraNoBanco(...a),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  inicioSemana: (d) => d,
}));

import { useStore } from "../store/useStore";

// Vários cliques no + devem virar UMA gravação, não uma por clique.
describe("agrupamento de cliques no capítulo", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    atualizarObra.mockClear();
    registrarLeituraNoBanco.mockClear();
    useStore.setState({
      obras: [{ id: "1", name: "A", chapter: 10, status: "lendo", favorite: false }],
      user: { id: "u1" },
      pendentes: 0,
    });
  });

  it("a tela atualiza a cada clique, na hora", () => {
    const { mudarCap } = useStore.getState();
    mudarCap("1", +1);
    mudarCap("1", +1);
    mudarCap("1", +1);
    expect(useStore.getState().obras[0].chapter).toBe(13);   // resposta imediata
  });

  it("5 cliques rápidos geram só 1 gravação no banco", async () => {
    const { mudarCap } = useStore.getState();
    for (let i = 0; i < 5; i++) mudarCap("1", +1);

    expect(atualizarObra).not.toHaveBeenCalled();   // ainda esperando

    await vi.advanceTimersByTimeAsync(500);
    expect(atualizarObra).toHaveBeenCalledTimes(1);
    expect(atualizarObra.mock.calls[0][1].chapter).toBe(15);   // valor final
  });

  it("o total de capítulos lidos é somado numa única entrada", async () => {
    const { mudarCap } = useStore.getState();
    mudarCap("1", +1);
    mudarCap("1", +1);
    mudarCap("1", +1);

    await vi.advanceTimersByTimeAsync(500);
    expect(registrarLeituraNoBanco).toHaveBeenCalledTimes(1);
    expect(registrarLeituraNoBanco.mock.calls[0][1]).toBe(3);   // 3 de uma vez
  });

  it("voltar capítulo (−) não registra leitura", async () => {
    const { mudarCap } = useStore.getState();
    mudarCap("1", -1);
    await vi.advanceTimersByTimeAsync(500);
    expect(registrarLeituraNoBanco).not.toHaveBeenCalled();
    expect(atualizarObra).toHaveBeenCalledTimes(1);
  });
});

// A gravação agrupada não pode se perder se o app fechar antes dos 450ms.
describe("descarregar pendências ao sair", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    atualizarObra.mockClear();
    registrarLeituraNoBanco.mockClear();
    useStore.setState({
      obras: [{ id: "1", name: "A", chapter: 10, status: "lendo", favorite: false }],
      user: { id: "u1" },
      pendentes: 0,
    });
  });

  it("grava na hora quando pedido, sem esperar o tempo", async () => {
    const { mudarCap, gravarCapsPendentes } = useStore.getState();
    mudarCap("1", +1);
    mudarCap("1", +1);
    expect(atualizarObra).not.toHaveBeenCalled();

    gravarCapsPendentes();          // simula fechar/esconder a página
    await vi.advanceTimersByTimeAsync(0);

    expect(atualizarObra).toHaveBeenCalledTimes(1);
    expect(atualizarObra.mock.calls[0][1].chapter).toBe(12);
  });

  it("não grava de novo quando o tempo passa depois do flush", async () => {
    const { mudarCap, gravarCapsPendentes } = useStore.getState();
    mudarCap("1", +1);
    gravarCapsPendentes();
    await vi.advanceTimersByTimeAsync(1000);
    expect(atualizarObra).toHaveBeenCalledTimes(1);   // uma vez só
  });

  it("sem pendência, o flush não faz nada", async () => {
    useStore.getState().gravarCapsPendentes();
    await vi.advanceTimersByTimeAsync(500);
    expect(atualizarObra).not.toHaveBeenCalled();
  });
});

// Digitar o capítulo tem que vencer uma gravação agrupada pendente.
describe("digitar capítulo cancela a gravação pendente", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    atualizarObra.mockClear();
    registrarLeituraNoBanco.mockClear();
    useStore.setState({
      obras: [{ id: "1", name: "A", chapter: 10, status: "lendo", favorite: false }],
      user: { id: "u1" },
      pendentes: 0,
    });
  });

  it("o valor digitado não é sobrescrito pelo timer do +", async () => {
    const { mudarCap, definirCap } = useStore.getState();
    mudarCap("1", +1);            // fica pendente (11)
    await definirCap("1", 50);    // digita 50, grava na hora

    await vi.advanceTimersByTimeAsync(1000);   // o timer antigo não deve agir

    expect(useStore.getState().obras[0].chapter).toBe(50);
    const ultima = atualizarObra.mock.calls[atualizarObra.mock.calls.length - 1];
    expect(ultima[1].chapter).toBe(50);
  });

  it("grava uma vez só, não duas", async () => {
    const { mudarCap, definirCap } = useStore.getState();
    mudarCap("1", +1);
    await definirCap("1", 50);
    await vi.advanceTimersByTimeAsync(1000);
    expect(atualizarObra).toHaveBeenCalledTimes(1);
  });
});

// Excluir a obra deve descartar a gravação de capítulo pendente.
describe("excluir descarta a pendência", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    atualizarObra.mockClear();
    localStorage.clear();
    useStore.setState({
      obras: [{ id: "1", name: "A", chapter: 10, status: "lendo", favorite: false }],
      user: { id: "u1" }, pendentes: 0, confirmarId: null, toast: null,
    });
  });

  it("não gasta requisição atualizando obra que será apagada", async () => {
    const s = useStore.getState();
    s.mudarCap("1", +1);
    s.pedirExclusao("1");
    s.pedirExclusao("1");                      // confirma
    await vi.advanceTimersByTimeAsync(6000);
    expect(atualizarObra).not.toHaveBeenCalled();
  });

  it("desfazer mantém a obra, sem gravação fantasma", async () => {
    const s = useStore.getState();
    s.mudarCap("1", +1);
    s.pedirExclusao("1");
    s.pedirExclusao("1");
    useStore.getState().toast.desfazer();      // desfaz na hora
    await vi.advanceTimersByTimeAsync(6000);
    expect(useStore.getState().obras.find((o) => o.id === "1")).toBeTruthy();
    expect(atualizarObra).not.toHaveBeenCalled();
  });
});
