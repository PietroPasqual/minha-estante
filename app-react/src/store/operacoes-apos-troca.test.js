import { afterEach, beforeEach, expect, it, vi } from "vitest";

const servicos = vi.hoisted(() => ({
  listarObras: vi.fn(),
  atualizarObra: vi.fn(),
  lerObra: vi.fn(),
  registrarLeituraNoBanco: vi.fn(),
  leiturasRecentes: vi.fn(),
  conferirVarias: vi.fn(),
  buscarCapasDe: vi.fn(),
}));
vi.mock("../services/estanteService", () => ({
  listarObras: servicos.listarObras,
  atualizarObra: servicos.atualizarObra,
  lerObra: servicos.lerObra,
  NotaNaoSalva: class extends Error {},
}));
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: servicos.registrarLeituraNoBanco,
  leiturasRecentes: servicos.leiturasRecentes,
}));
vi.mock("../services/metaService", () => ({ salvarMeta: vi.fn(async () => {}) }));
vi.mock("../services/capitulosService", () => ({
  conferirVarias: servicos.conferirVarias,
  buscarCapasDe: servicos.buscarCapasDe,
}));
import { useStore } from "./useStore";
import { filaConta, filaLer } from "../lib/fila";
import { lerCache } from "../lib/cache";
import { filaAdd } from "../lib/fila";

const adiada = () => {
  let resolver, rejeitar;
  const promessa = new Promise((r, j) => {
    resolver = r;
    rejeitar = j;
  });
  return { promessa, resolver, rejeitar };
};
const obra = {
  id: "obra-A",
  user_id: "A",
  name: "Livro A",
  chapter: 2,
  status: "lendo",
  tipo: "manga",
  tags: [],
};
beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  localStorage.clear();
  filaConta("A");
  useStore.setState({
    user: { id: "A" },
    obras: [obra],
    leituras: [],
    toast: null,
    carregando: false,
    novidades: {},
    conferindo: null,
    preenchendoCapas: null,
    capasQuebradas: {},
  });
  servicos.listarObras.mockResolvedValue([obra]);
  servicos.atualizarObra.mockResolvedValue(obra);
  servicos.registrarLeituraNoBanco.mockResolvedValue(undefined);
  servicos.leiturasRecentes.mockResolvedValue([]);
});

it.each([
  ["conferirNovidades", "conferirVarias", "conferindo", {}],
  ["preencherCapas", "buscarCapasDe", "preenchendoCapas", { capas: {}, tentadas: 1, parou: false }],
])(
  "%s não atualiza a conta nova com respostas e progresso antigos",
  async (acao, servico, campo, resposta) => {
    const espera = adiada();
    let progresso;
    servicos[servico].mockImplementation((_alvos, cb) => {
      progresso = cb;
      return espera.promessa;
    });
    const tarefa = useStore.getState()[acao]();
    useStore.getState().setUser({ id: "B" });
    const atual = { feitas: 0, total: 2, nome: "Conta B" };
    useStore.setState({ [campo]: atual });
    progresso(1, 1, "Conta A");
    espera.resolver(resposta);
    await tarefa;
    expect(useStore.getState()[campo]).toBe(atual);
    expect(servicos.atualizarObra).not.toHaveBeenCalled();
    expect(useStore.getState().toast).toBeNull();
  }
);
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
});

it("sair não apaga a fila gravada por outra aba com o contador desatualizado", async () => {
  filaAdd({ t: "update", id: "obra-A", fields: { chapter: 4 } });
  useStore.setState({ pendentes: 0 });
  Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
  expect(await useStore.getState().sairComSeguranca()).toBe(false);
  expect(filaLer()).toHaveLength(1);
});

it("a falha da carga anterior não encerra o carregamento da conta nova", async () => {
  const espera = adiada();
  servicos.listarObras.mockReturnValueOnce(espera.promessa);
  const carga = useStore.getState().carregarObras();
  useStore.getState().setUser({ id: "B" });
  espera.rejeitar(new Error("offline"));
  await carga;
  expect(useStore.getState().carregando).toBe(true);
  expect(useStore.getState().toast).toBeNull();
});

it("o histórico adiado não consulta com a sessão nova nem polui o cache da antiga", async () => {
  let ocioso;
  vi.stubGlobal("requestIdleCallback", (cb) => {
    ocioso = cb;
  });
  await useStore.getState().carregarObras();
  useStore.getState().setUser({ id: "B" });
  ocioso();
  await Promise.resolve();
  expect(servicos.leiturasRecentes).not.toHaveBeenCalled();
  expect(lerCache("leituras", "A")).toBeNull();
});

it("o capítulo ainda agrupado fica na fila de A ao trocar de conta", async () => {
  useStore.getState().mudarCap("obra-A", 1);
  useStore.getState().setUser({ id: "B" });
  await vi.advanceTimersByTimeAsync(500);
  expect(servicos.atualizarObra).not.toHaveBeenCalled();
  expect(servicos.registrarLeituraNoBanco).not.toHaveBeenCalled();
  expect(filaLer()).toEqual([]);
  const deA = filaLer("A");
  expect(deA).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ t: "update", id: "obra-A", fields: { chapter: 3 }, userId: "A" }),
      expect.objectContaining({ t: "leitura", id: "obra-A", delta: 1, userId: "A" }),
    ])
  );
  expect(useStore.getState().leituras).toEqual([]);
});

it("a falha de rede atrasada preserva a gravação na fila de origem", async () => {
  const espera = adiada();
  servicos.atualizarObra.mockReturnValueOnce(espera.promessa);
  const grava = useStore.getState().salvarCampos("obra-A", { chapter: 4 }, "capítulo");
  useStore.getState().setUser({ id: "B" });
  espera.rejeitar(new Error("Failed to fetch"));
  await grava;
  expect(filaLer()).toEqual([]);
  expect(filaLer("A")).toEqual([expect.objectContaining({ id: "obra-A", fields: { chapter: 4 } })]);
  expect(useStore.getState().toast).toBeNull();
});

it("a falha tardia do histórico é guardada para a conta que leu", async () => {
  const espera = adiada();
  servicos.registrarLeituraNoBanco.mockReturnValueOnce(espera.promessa);
  useStore.getState().registrarNoHistorico("obra-A", 2);
  useStore.getState().setUser({ id: "B" });
  espera.rejeitar(new Error("Failed to fetch"));
  await Promise.resolve();
  expect(filaLer()).toEqual([]);
  expect(filaLer("A")).toEqual([expect.objectContaining({ t: "leitura", delta: 2, userId: "A" })]);
});

it("reverter uma gravação recusada preserva a anotação privada", async () => {
  useStore.setState({ obras: [{ ...obra, notes: "Minha anotação" }] });
  servicos.lerObra.mockResolvedValue({ ...obra, chapter: 1 });
  await useStore.getState().reverterObra("obra-A");
  expect(useStore.getState().obras[0]).toMatchObject({ chapter: 1, notes: "Minha anotação" });
});

it("a reversão atrasada não altera obras de outra sessão", async () => {
  const espera = adiada();
  servicos.lerObra.mockReturnValueOnce(espera.promessa);
  const reverte = useStore.getState().reverterObra("obra-A");
  useStore.getState().setUser({ id: "B" });
  useStore.setState({ obras: [{ id: "obra-B" }] });
  const antes = useStore.getState().obras;
  espera.resolver(obra);
  await reverte;
  expect(useStore.getState().obras).toBe(antes);
});
