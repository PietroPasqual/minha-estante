import { beforeEach, describe, expect, it, vi } from "vitest";

const { criarObra, atualizarObra, enviarMensagem } = vi.hoisted(() => ({
  criarObra: vi.fn(),
  atualizarObra: vi.fn(),
  enviarMensagem: vi.fn(),
}));
vi.mock("../services/estanteService", async (importOriginal) => ({
  ...(await importOriginal()),
  criarObra,
  atualizarObra,
}));
vi.mock("../services/chatService", () => ({ enviarMensagem }));
vi.mock("../services/feedService", () => ({ publicarAtividades: vi.fn(async () => {}) }));

import { useStore } from "./useStore";
import { filaLer } from "../lib/fila";
import { lerCache } from "../lib/cache";
import { NotaNaoSalva } from "../services/estanteService";

const obraA = { id: "A1", user_id: "A", name: "Privada de A", status: "lendo", tags: [] };
const obraB = { id: "B1", user_id: "B", name: "Privada de B", status: "lendo", tags: [] };
const pendente = (mock) => {
  let resolve, reject;
  mock.mockImplementationOnce(
    () =>
      new Promise((ok, erro) => {
        resolve = ok;
        reject = erro;
      })
  );
  return { resolver: (valor) => resolve(valor), recusar: (erro) => reject(erro) };
};
const entrarB = () => {
  useStore.getState().setUser({ id: "B" });
  useStore.setState({ obras: [obraB], formAberto: obraB, recomendando: obraB });
};
const conferirB = () => {
  const estado = useStore.getState();
  expect(estado.obras).toEqual([obraB]);
  expect(estado.formAberto).toBe(obraB);
  expect(estado.recomendando).toBe(obraB);
  expect(estado.toast).toBeNull();
  expect(lerCache("obras", "B")).toBeNull();
};

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
  useStore.setState({ ...useStore.getInitialState(), user: null });
  useStore.getState().setUser({ id: "A" });
  useStore.setState({ obras: [obraA], formAberto: {}, recomendando: obraA, toast: null });
});

describe("respostas de modal não atravessam a troca de conta", () => {
  it("criação concluída por A não reidrata a estante/cache nem fecha o formulário de B", async () => {
    const rede = pendente(criarObra);
    const salvando = useStore.getState().salvarObra({ name: "Privada de A" });
    entrarB();
    rede.resolver(obraA);
    expect(await salvando).toBe(false);
    conferirB();
  });

  it("edição concluída por A não fecha o formulário de B", async () => {
    useStore.setState({ formAberto: obraA });
    const rede = pendente(atualizarObra);
    const salvando = useStore.getState().salvarObra({ name: "Editada por A" });
    entrarB();
    rede.resolver(obraA);
    expect(await salvando).toBe(false);
    conferirB();
  });

  it("falha de rede tardia guarda a criação para A sem publicar a cópia para B", async () => {
    const rede = pendente(criarObra);
    const salvando = useStore.getState().salvarObra({ name: "Privada de A" });
    entrarB();
    rede.recusar(new TypeError("Failed to fetch"));
    expect(await salvando).toBe(false);
    conferirB();
    expect(filaLer()).toEqual([]);
    useStore.getState().setUser({ id: "A" });
    expect(filaLer()).toEqual([
      expect.objectContaining({
        userId: "A",
        t: "insert",
        obra: expect.objectContaining({ name: "Privada de A", user_id: "A" }),
      }),
    ]);
  });

  it.each([
    ["recusa do banco", new Error("Operação recusada para A")],
    ["anotação não salva", new NotaNaoSalva(obraA, new Error("Anotação recusada"))],
  ])("%s de A não altera o formulário nem a estante de B", async (_caso, erro) => {
    const rede = pendente(criarObra);
    const salvando = useStore.getState().salvarObra({ name: "Privada de A" });
    entrarB();
    rede.recusar(erro);
    expect(await salvando).toBe(false);
    conferirB();
    expect(filaLer()).toEqual([]);
  });

  it("A→null→A não aceita a resposta da sessão encerrada", async () => {
    const rede = pendente(criarObra);
    const salvando = useStore.getState().salvarObra({ name: "Privada de A" });
    useStore.getState().setUser(null);
    useStore.getState().setUser({ id: "A" });
    const novoFormulario = { name: "Novo rascunho" };
    useStore.setState({ formAberto: novoFormulario });
    rede.resolver(obraA);
    expect(await salvando).toBe(false);
    expect(useStore.getState().obras).toEqual([]);
    expect(useStore.getState().formAberto).toBe(novoFormulario);
  });

  it("a renovação da mesma conta permite concluir o formulário", async () => {
    const rede = pendente(criarObra);
    const salvando = useStore.getState().salvarObra({ name: "Privada de A" });
    useStore.getState().setUser({ id: "A", email: "renovada@exemplo.com" });
    rede.resolver(obraA);
    expect(await salvando).toBe(true);
    expect(useStore.getState().formAberto).toBeNull();
    expect(useStore.getState().obras).toContainEqual(obraA);
  });

  it.each(["sucesso", "erro"])(
    "recomendação com %s tardio de A não altera o modal de B",
    async (resultado) => {
      const rede = pendente(enviarMensagem);
      const enviando = useStore.getState().enviarRecomendacao("X", obraA, "Amigo de A");
      entrarB();
      if (resultado === "sucesso") rede.resolver({});
      else rede.recusar(new Error("Falha privada de A"));
      await enviando;
      conferirB();
    }
  );
});
