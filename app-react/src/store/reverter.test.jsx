import { describe, it, expect, beforeEach, vi } from "vitest";

const { atualizarObra, lerObra, listarObras } = vi.hoisted(() => ({
  atualizarObra: vi.fn(async () => ({})),
  lerObra: vi.fn(async () => null),
  listarObras: vi.fn(async () => []),
}));
vi.mock("../services/estanteService", async (importOriginal) => ({
  ...(await importOriginal()),
  atualizarObra: (...a) => atualizarObra(...a),
  lerObra: (...a) => lerObra(...a),
  listarObras: (...a) => listarObras(...a),
  criarObra: vi.fn(async (o) => ({ ...o, id: "novo" })),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => {}),
  leiturasRecentes: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "./useStore";

const obra = (p = {}) => ({
  id: "o1",
  user_id: "u1",
  name: "Berserk",
  status: "lendo",
  chapter: 10,
  tags: [],
  favorite: false,
  rating: null,
  tipo: "manga",
  updated_at: "2026-01-01T00:00:00.000Z",
  ...p,
});

const recusa = () => Object.assign(new Error("violates check constraint"), { code: "23514" });

beforeEach(() => {
  atualizarObra.mockReset();
  lerObra.mockReset();
  atualizarObra.mockResolvedValue({});
  lerObra.mockResolvedValue(null);
  useStore.setState({ user: { id: "u1" }, obras: [obra()], toast: null });
});

// A alteração aparece na tela ANTES de sair para o banco. Quando o banco
// recusa (regra violada, permissão, campo fora de faixa), o app avisava
// que falhou e continuava exibindo o valor novo — que sumia sozinho no
// próximo carregamento, parecendo perda de dado.
describe("gravação recusada pelo banco", () => {
  it("recoloca na tela o que o servidor realmente tem", async () => {
    atualizarObra.mockRejectedValue(recusa());
    lerObra.mockResolvedValue(obra({ status: "lendo" }));

    useStore.setState({ obras: [obra({ status: "em_pausa" })] });
    await useStore.getState().salvarCampos("o1", { status: "em_pausa" }, "status");

    expect(lerObra).toHaveBeenCalledWith("o1");
    expect(useStore.getState().obras[0].status).toBe("lendo");
  });

  it("avisa a pessoa, além de desfazer", async () => {
    atualizarObra.mockRejectedValue(recusa());
    lerObra.mockResolvedValue(obra());
    await useStore.getState().salvarCampos("o1", { rating: 99 }, "nota");
    expect(useStore.getState().toast.msg).toMatch(/Não foi possível salvar/);
  });

  // Apagada em outro aparelho: o banco não devolve nada.
  it("obra que sumiu do banco sai da lista", async () => {
    atualizarObra.mockRejectedValue(recusa());
    lerObra.mockResolvedValue(null);
    await useStore.getState().salvarCampos("o1", { name: "x" }, "nome");
    expect(useStore.getState().obras).toHaveLength(0);
  });

  // Falta de rede tem outro caminho: vai para a fila, e a tela mantém o
  // valor novo de propósito — ele ainda vai ser gravado.
  it("sem rede NÃO desfaz: a alteração vai para a fila", async () => {
    atualizarObra.mockRejectedValue(new TypeError("Failed to fetch"));
    await useStore.getState().salvarCampos("o1", { status: "em_pausa" }, "status");
    expect(lerObra).not.toHaveBeenCalled();
    expect(useStore.getState().toast.msg).toMatch(/Sem conexão/);
  });

  it("gravação que dá certo não vai ler nada de volta", async () => {
    await useStore.getState().salvarCampos("o1", { chapter: 11 }, "capítulo");
    expect(lerObra).not.toHaveBeenCalled();
  });
});
