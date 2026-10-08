import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";

const atualizarObra = vi.fn(async () => ({}));
const criarObra = vi.fn(async (o) => ({ ...o, id: "criada" }));
vi.mock("../services/estanteService", async (importOriginal) => ({
  ...(await importOriginal()),
  listarObras: vi.fn(async () => []),
  atualizarObra: (...a) => atualizarObra(...a),
  criarObra: (...a) => criarObra(...a),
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
import { filaLer, filaLimpar } from "../lib/fila";

const obra = { id: "o1", user_id: "u1", name: "Berserk", chapter: 300, status: "lendo", tags: [] };

const semRede = (v) => Object.defineProperty(navigator, "onLine", { value: v, configurable: true });

// Editar uma obra sem internet precisa virar UPDATE na fila. Enfileirar
// um insert (o que acontecia) cria uma cópia da obra no banco quando a
// conexão volta e deixa a original intacta: a edição some e sobra um
// duplicado na estante.
describe("editar obra sem internet", () => {
  beforeEach(() => {
    filaLimpar();
    atualizarObra.mockClear();
    criarObra.mockClear();
    useStore.setState({
      user: { id: "u1" },
      obras: [obra],
      formAberto: obra,
      toast: null,
      novidades: {},
    });
  });
  afterEach(() => semRede(true));

  it("navegador offline: guarda um update, não um insert", async () => {
    semRede(false);
    await useStore.getState().salvarObra({ ...obra, chapter: 310 });

    const fila = filaLer();
    expect(fila).toHaveLength(1);
    expect(fila[0].t).toBe("update");
    expect(fila[0].id).toBe("o1");
    expect(fila[0].fields.chapter).toBe(310);
  });

  it("navegador offline: não duplica a obra na estante", async () => {
    semRede(false);
    await useStore.getState().salvarObra({ ...obra, chapter: 310 });

    const obras = useStore.getState().obras;
    expect(obras).toHaveLength(1);
    expect(obras[0].id).toBe("o1");
    expect(obras[0].chapter).toBe(310);
  });

  it("rede caiu no meio do envio: também vira update", async () => {
    atualizarObra.mockRejectedValueOnce(new Error("Failed to fetch"));
    await useStore.getState().salvarObra({ ...obra, name: "Berserk (Deluxe)" });

    const fila = filaLer();
    expect(fila).toHaveLength(1);
    expect(fila[0].t).toBe("update");
    expect(useStore.getState().obras).toHaveLength(1);
    expect(useStore.getState().obras[0].name).toBe("Berserk (Deluxe)");
  });

  it("obra criada offline (id temporário) é editável sem virar cópia", async () => {
    const tmp = { ...obra, id: "tmp_123" };
    useStore.setState({ obras: [tmp], formAberto: tmp });
    await useStore.getState().salvarObra({ ...tmp, chapter: 5 });

    expect(atualizarObra).not.toHaveBeenCalled();
    expect(useStore.getState().obras).toHaveLength(1);
    expect(filaLer()[0].t).toBe("update");
  });

  it("obra nova sem internet continua sendo insert", async () => {
    semRede(false);
    useStore.setState({ obras: [], formAberto: {} });
    await useStore.getState().salvarObra({ name: "Nova", chapter: 1, status: "lendo", tags: [] });

    expect(filaLer()[0].t).toBe("insert");
    expect(useStore.getState().obras).toHaveLength(1);
  });
});
