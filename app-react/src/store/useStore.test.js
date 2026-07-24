import { describe, it, expect, beforeEach, vi } from "vitest";

// A camada de serviço é substituída: os testes não tocam o Supabase real.
vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async (id, campos) => campos),
  criarObra: vi.fn(async (o) => ({ ...o, id: "novo" })),
  removerObra: vi.fn(async () => {}),
}));

// o gráfico de leituras também não deve tocar o banco nos testes
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  inicioSemana: (d) => d,
}));

import { useStore } from "./useStore";

describe("useStore", () => {
  beforeEach(() => {
    useStore.setState({
      obras: [
        { id: "1", name: "A", chapter: 5, favorite: false, status: "lendo" },
        { id: "2", name: "B", chapter: 10, favorite: true, status: "lendo" },
      ],
      aba: "todos",
      confirmarId: null,
      toast: null,
    });
  });

  it("mudarCap incrementa o capítulo", async () => {
    await useStore.getState().mudarCap("1", +1);
    expect(useStore.getState().obras.find((o) => o.id === "1").chapter).toBe(6);
  });

  it("mudarCap não deixa capítulo negativo", async () => {
    useStore.setState({ obras: [{ id: "1", name: "A", chapter: 0, status: "lendo" }] });
    await useStore.getState().mudarCap("1", -1);
    expect(useStore.getState().obras[0].chapter).toBe(0);
  });

  it("toggleFavorito inverte o favorito", async () => {
    await useStore.getState().toggleFavorito("1");
    expect(useStore.getState().obras.find((o) => o.id === "1").favorite).toBe(true);
  });

  it("mudarStatus troca o status", async () => {
    await useStore.getState().mudarStatus("1", "finalizado");
    expect(useStore.getState().obras.find((o) => o.id === "1").status).toBe("finalizado");
  });

  it("setAba muda a aba ativa", () => {
    useStore.getState().setAba("favoritos");
    expect(useStore.getState().aba).toBe("favoritos");
  });

  it("primeiro clique em excluir só pede confirmação", () => {
    useStore.getState().pedirExclusao("1");
    expect(useStore.getState().confirmarId).toBe("1");
    expect(useStore.getState().obras).toHaveLength(2);
  });

  it("segundo clique remove da tela e oferece Desfazer", () => {
    useStore.getState().pedirExclusao("1");
    useStore.getState().pedirExclusao("1");
    expect(useStore.getState().obras).toHaveLength(1);
    expect(useStore.getState().toast.desfazer).toBeTypeOf("function");
  });

  it("Desfazer devolve a obra à lista", () => {
    useStore.getState().pedirExclusao("1");
    useStore.getState().pedirExclusao("1");
    useStore.getState().toast.desfazer();
    expect(useStore.getState().obras.find((o) => o.id === "1")).toBeTruthy();
  });
});

describe("navegação limpa o estado de exclusão", () => {
  beforeEach(() => {
    useStore.setState({
      obras: [{ id: "1", name: "A", chapter: 1, status: "lendo" }],
      confirmarId: "1",
      secao: "lib",
      aba: "todos",
    });
  });

  it("trocar de aba cancela o 'Confirmar?' pendente", () => {
    useStore.getState().setAba("lendo");
    expect(useStore.getState().confirmarId).toBeNull();
  });

  it("ir para o social cancela o 'Confirmar?' pendente", () => {
    useStore.getState().setSecao("social");
    expect(useStore.getState().confirmarId).toBeNull();
  });

  it("abrir uma pasta cancela o 'Confirmar?' pendente", () => {
    useStore.getState().abrirPasta("Minha Série");
    expect(useStore.getState().confirmarId).toBeNull();
  });
});
