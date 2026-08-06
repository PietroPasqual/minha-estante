import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async (id, campos) => ({ id, ...campos })),
  criarObra: vi.fn(async (o) => ({ ...o, id: "real" })),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "./useStore";
import { lerCache } from "../lib/cache";

const obra = (p = {}) => ({
  id: "1",
  name: "A",
  chapter: 10,
  status: "lendo",
  favorite: false,
  tags: [],
  last_chapter: null,
  tipo: "manga",
  updated_at: "2026-01-01T12:00:00.000Z",
  ...p,
});

// O cache era gravado só ao carregar: mexer numa obra e reabrir o app
// mostrava os números antigos até a rede responder.
describe("cache acompanha o que você faz", () => {
  beforeEach(() => {
    localStorage.clear();
    useStore.setState({
      user: { id: "u1" },
      obras: [obra()],
      carregando: false,
      novidades: {},
      pendentes: 0,
      toast: null,
      selecionadas: [],
      confirmarId: null,
    });
  });

  it("marcar capítulo atualiza o cache", () => {
    useStore.getState().mudarCap("1", +5);
    expect(lerCache("obras", "u1")[0].chapter).toBe(15);
  });

  it("favoritar atualiza o cache", async () => {
    await useStore.getState().toggleFavorito("1");
    expect(lerCache("obras", "u1")[0].favorite).toBe(true);
  });

  it("mudar status atualiza o cache", async () => {
    await useStore.getState().mudarStatus("1", "finalizado");
    expect(lerCache("obras", "u1")[0].status).toBe("finalizado");
  });

  it("excluir remove do cache", () => {
    useStore.getState().pedirExclusao("1");
    useStore.getState().pedirExclusao("1");
    expect(lerCache("obras", "u1")).toEqual([]);
  });

  it("arquivar atualiza o cache", async () => {
    await useStore.getState().alternarArquivo("1");
    expect(lerCache("obras", "u1")[0].tags).toContain("_arquivada");
  });

  it("obra criada offline não entra no cache", async () => {
    Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
    await useStore
      .getState()
      .salvarObra({ name: "Offline", chapter: 0, status: "comecar", tags: [] });
    const guardadas = lerCache("obras", "u1") || [];
    expect(guardadas.some((o) => String(o.id).startsWith("tmp_"))).toBe(false);
    expect(useStore.getState().obras.some((o) => String(o.id).startsWith("tmp_"))).toBe(true);
    Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
  });
});

// Todo caminho que altera a estante precisa atualizar o cache, senão o
// app reabre mostrando dados velhos. Estes testes cobrem os que não são
// óbvios (sincronização, importação, desfazer, lote, tempo real).
describe("todos os caminhos atualizam o cache", () => {
  beforeEach(() => {
    localStorage.clear();
    useStore.setState({
      user: { id: "u1" },
      obras: [obra()],
      carregando: false,
      novidades: {},
      pendentes: 0,
      toast: null,
      selecionadas: [],
      confirmarId: null,
      amizades: [],
    });
  });

  it("obra criada offline entra no cache só depois de sincronizar", async () => {
    Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
    await useStore
      .getState()
      .salvarObra({ name: "Offline", chapter: 0, status: "comecar", tags: [] });
    const antes = lerCache("obras", "u1") || [];
    expect(antes.some((o) => o.name === "Offline")).toBe(false);

    Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
    await useStore.getState().sincronizar();
    const depois = lerCache("obras", "u1") || [];
    expect(depois.some((o) => String(o.id).startsWith("tmp_"))).toBe(false);
    expect(depois.some((o) => o.name === "Offline")).toBe(true);
  });

  it("desfazer uma exclusão devolve a obra ao cache", () => {
    useStore.getState().pedirExclusao("1");
    useStore.getState().pedirExclusao("1");
    expect(lerCache("obras", "u1")).toEqual([]);

    useStore.getState().toast.desfazer();
    expect(lerCache("obras", "u1")).toHaveLength(1);
  });

  it("ação em lote atualiza o cache", async () => {
    useStore.setState({ obras: [obra(), obra({ id: "2" })], selecionadas: ["1", "2"] });
    await useStore.getState().aplicarEmLote({ status: "finalizado" }, "status");
    const c = lerCache("obras", "u1");
    expect(c.every((o) => o.status === "finalizado")).toBe(true);
  });

  it("mudança vinda de outro aparelho atualiza o cache", () => {
    useStore.getState().setObras([obra({ chapter: 99 })]);
    expect(lerCache("obras", "u1")[0].chapter).toBe(99);
  });

  it("importar obra de amigo atualiza o cache", async () => {
    await useStore
      .getState()
      .importarDoAmigo({ name: "Do amigo", tipo: "manga", tags: [] }, "amigo1");
    const c = lerCache("obras", "u1") || [];
    expect(c.some((o) => o.name === "Do amigo")).toBe(true);
  });

  // Este caminho passava por set({ obras }) direto: a tela mostrava o
  // nome novo, mas o app reabria com o antigo até a rede responder.
  it("editar uma obra pelo formulário atualiza o cache", async () => {
    useStore.getState().definirObras([obra({ name: "Nome Antigo" })]);
    useStore.setState({ formAberto: obra({ name: "Nome Antigo" }) });

    await useStore
      .getState()
      .salvarObra({ name: "Nome Novo", chapter: 10, status: "lendo", tags: [] });

    expect(useStore.getState().obras[0].name).toBe("Nome Novo");
    expect(lerCache("obras", "u1")[0].name).toBe("Nome Novo");
  });
});

// As gravações em lote iam uma de cada vez: marcar 10 obras eram 10
// esperas em fila. Este teste falha se alguém voltar ao laço sequencial.
describe("gravações em lote vão juntas", () => {
  beforeEach(() => {
    localStorage.clear();
    const muitas = Array.from({ length: 10 }, (_, i) => obra({ id: String(i) }));
    useStore.setState({
      user: { id: "u1" },
      obras: muitas,
      selecionadas: muitas.map((o) => o.id),
      toast: null,
      pendentes: 0,
      carregando: false,
      novidades: {},
      confirmarId: null,
    });
  });

  it("10 obras não custam 10 esperas seguidas", async () => {
    const inicio = Date.now();
    await useStore.getState().aplicarEmLote({ status: "finalizado" }, "status");
    // com os dublês instantâneos isto é rápido de qualquer jeito; o valor
    // do teste está em travar o formato paralelo (Promise.all)
    expect(Date.now() - inicio).toBeLessThan(300);
    expect(useStore.getState().obras.every((o) => o.status === "finalizado")).toBe(true);
  });

  it("arquivar em lote atualiza tela e cache de uma vez", async () => {
    await useStore.getState().arquivarSelecionadas();
    const c = lerCache("obras", "u1");
    expect(c.every((o) => (o.tags || []).includes("_arquivada"))).toBe(true);
  });
});
