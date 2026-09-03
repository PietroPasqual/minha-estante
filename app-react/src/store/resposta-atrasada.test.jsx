import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const listarObras = vi.hoisted(() => vi.fn());
const removerObra = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../services/estanteService", () => ({
  listarObras: (...a) => listarObras(...a),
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

import { guardaDeConta } from "../lib/conta";
import { useStore } from "./useStore";

// ---------- a resposta que chega depois da troca de conta ----------
// Toda carga tem a mesma forma: lê `get().user`, vai à rede, espera, e
// escreve com `set()`. Entre o "vai" e o "escreve" a pessoa pode ter
// saído e entrado com outra conta — e o `set()` põe os dados de quem saiu
// na sessão de quem entrou, desfazendo sozinho a limpeza do `setUser`.

const obraDeA = { id: "A1", name: "Obra da conta A", chapter: 1, status: "lendo", tags: [] };

beforeEach(() => {
  localStorage.clear();
  listarObras.mockReset();
  removerObra.mockReset();
  removerObra.mockResolvedValue(undefined);
  useStore.setState({ user: null, obras: [], carregando: false, toast: null });
});

afterEach(() => vi.restoreAllMocks());

describe("a guarda de conta", () => {
  it("aprova enquanto a conta é a mesma", () => {
    useStore.setState({ user: { id: "A" } });
    const minha = guardaDeConta(useStore.getState);
    expect(minha()).toBe(true);
  });

  it("recusa depois da troca", () => {
    useStore.setState({ user: { id: "A" } });
    const minha = guardaDeConta(useStore.getState);
    useStore.setState({ user: { id: "B" } });
    expect(minha()).toBe(false);
  });

  // O Supabase entrega um `user` novo a cada renovação de token. Comparar
  // referência faria a guarda recusar resposta legítima de hora em hora.
  it("um objeto novo com o mesmo id continua sendo a mesma conta", () => {
    useStore.setState({ user: { id: "A" } });
    const minha = guardaDeConta(useStore.getState);
    useStore.setState({ user: { id: "A", token: "renovado" } });
    expect(minha()).toBe(true);
  });

  it("sair também é troca", () => {
    useStore.setState({ user: { id: "A" } });
    const minha = guardaDeConta(useStore.getState);
    useStore.setState({ user: null });
    expect(minha()).toBe(false);
  });
});

describe("a estante de quem saiu não aparece para quem entrou", () => {
  it("a resposta atrasada da conta A não é escrita na sessão de B", async () => {
    let responder;
    listarObras.mockImplementation(() => new Promise((r) => (responder = r)));

    useStore.setState({ user: { id: "A" } });
    const carga = useStore.getState().carregarObras();

    // a pessoa saiu e entrou com outra conta enquanto a rede voava
    useStore.getState().setUser({ id: "B" });

    responder([obraDeA]);
    await carga;

    expect(useStore.getState().obras, "a estante de A caiu na sessão de B").toEqual([]);
  });

  it("mas a resposta da própria conta é escrita normalmente", async () => {
    listarObras.mockResolvedValue([obraDeA]);
    useStore.setState({ user: { id: "A" } });
    await useStore.getState().carregarObras();
    expect(useStore.getState().obras).toHaveLength(1);
  });
});

// ---------- a exclusão que só sai daqui a 5,2s ----------
// O adiamento existe para o "desfazer" caber. Nesse tempo a pessoa pode
// ter trocado de conta: mandar agora seria apagar com as credenciais de
// quem entrou, e restaurar poria a obra de outra pessoa na tela dela.
describe("a exclusão adiada também olha a conta", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useStore.setState({ user: { id: "A" }, obras: [obraDeA], confirmarId: null });
  });

  afterEach(() => vi.useRealTimers());

  it("trocar de conta antes da hora cancela a exclusão em silêncio", async () => {
    useStore.getState().pedirExclusao("A1"); // primeiro toque: pede confirmação
    useStore.getState().pedirExclusao("A1"); // segundo: vale
    useStore.getState().setUser({ id: "B" });
    await vi.advanceTimersByTimeAsync(6000);
    expect(removerObra, "apagou com as credenciais de outra conta").not.toHaveBeenCalled();
  });
});
