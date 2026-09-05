import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const removerObra = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: (...a) => removerObra(...a),
  lerObra: vi.fn(async () => null),
  NotaNaoSalva: class extends Error {},
}));
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));
vi.mock("../services/notasService", () => ({ notasDaComunidade: vi.fn(async () => ({})) }));
vi.mock("../services/capaService", () => ({ apagarCapa: vi.fn() }));

import { useStore } from "./useStore";

// ---------- a exclusão que o banco recusou ----------
// A obra saía da tela na hora (otimista) e, quando a recusa não era de
// rede, só aparecia um aviso: a obra ficava fora da lista até o próximo
// recarregamento. A pessoa lia "não foi possível excluir" numa estante
// onde a obra já não estava, e ia embora achando que tinha sido excluída.

const obraDeA = { id: "A1", name: "Obra da conta A", chapter: 1, status: "lendo", tags: [] };

const excluirComConfirmacao = (id) => {
  useStore.getState().pedirExclusao(id); // primeiro toque: pede confirmação
  useStore.getState().pedirExclusao(id); // segundo: vale
};

beforeEach(() => {
  localStorage.clear();
  removerObra.mockReset();
  removerObra.mockResolvedValue(undefined);
  vi.useFakeTimers();
  useStore.setState({ user: { id: "A" }, obras: [obraDeA], confirmarId: null, toast: null });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("exclusão recusada devolve a obra", () => {
  it("a obra volta quando a recusa é permanente", async () => {
    removerObra.mockRejectedValue({ code: "42501", message: "permission denied" });
    excluirComConfirmacao("A1");
    expect(useStore.getState().obras, "a obra devia sair da tela na hora").toHaveLength(0);

    await vi.advanceTimersByTimeAsync(6000);
    expect(useStore.getState().obras, "a obra não voltou depois da recusa").toHaveLength(1);
    expect(useStore.getState().obras[0].id).toBe("A1");
  });

  it("e o aviso diz que ela continua na estante", async () => {
    removerObra.mockRejectedValue({ code: "42501" });
    excluirComConfirmacao("A1");
    await vi.advanceTimersByTimeAsync(6000);
    const aviso = String(useStore.getState().toast?.msg || useStore.getState().toast || "");
    expect(aviso).toMatch(/continua na sua estante/i);
  });

  // A obra volta com o que estava na memória, e não com o que o banco
  // devolveria: a anotação não é coluna de `obras`, e recarregar a linha
  // traria a obra sem ela.
  it("a obra volta inteira, com a anotação que só existe na memória", async () => {
    useStore.setState({ obras: [{ ...obraDeA, notes: "reler o capítulo 3" }] });
    removerObra.mockRejectedValue({ code: "42501" });
    excluirComConfirmacao("A1");
    await vi.advanceTimersByTimeAsync(6000);
    expect(useStore.getState().obras[0].notes).toBe("reler o capítulo 3");
  });

  // Um evento de realtime pode ter reposto a linha antes de a recusa
  // chegar. Devolver por cima faria a obra aparecer duas vezes.
  it("não duplica a obra se ela já tiver voltado por outro caminho", async () => {
    removerObra.mockRejectedValue({ code: "42501" });
    excluirComConfirmacao("A1");
    useStore.getState().definirObras([obraDeA]);
    await vi.advanceTimersByTimeAsync(6000);
    expect(useStore.getState().obras.filter((o) => o.id === "A1")).toHaveLength(1);
  });

  it("erro de REDE continua indo para a fila, sem devolver", async () => {
    removerObra.mockRejectedValue(new Error("Failed to fetch"));
    excluirComConfirmacao("A1");
    await vi.advanceTimersByTimeAsync(6000);
    expect(
      useStore.getState().obras,
      "a obra voltou quando devia ter ido para a fila"
    ).toHaveLength(0);
  });

  it("sucesso não devolve nada", async () => {
    excluirComConfirmacao("A1");
    await vi.advanceTimersByTimeAsync(6000);
    expect(useStore.getState().obras).toHaveLength(0);
  });
});
