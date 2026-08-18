import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../services/pastaService", () => ({
  estruturaPastasAusente: vi.fn((erro) => erro?.code === "42P01"),
  listarPastas: vi.fn(),
  criarPasta: vi.fn(),
  atualizarPasta: vi.fn(),
  moverObrasParaPasta: vi.fn(),
  excluirPasta: vi.fn(),
}));

import * as servico from "../services/pastaService";
import { criarPastasSlice } from "./pastasSlice";

const arvore = [
  { id: "a", nome: "Biblioteca", parent_id: null },
  { id: "b", nome: "Mangás", parent_id: "a" },
  { id: "c", nome: "Lendo", parent_id: "b" },
];

function montarStore() {
  let estado;
  const mostrarToast = vi.fn();
  const get = () => estado;
  const set = (mudanca) => {
    estado = { ...estado, ...(typeof mudanca === "function" ? mudanca(estado) : mudanca) };
  };
  const definirObras = (obras) => set({ obras });
  estado = {
    mostrarToast,
    definirObras,
    obras: [
      { id: "1", pasta_id: "b", serie: "Mangás" },
      { id: "2", pasta_id: "c", serie: "Mangás" },
    ],
    selecionadas: [],
    user: { id: "u1" },
    ...criarPastasSlice(set, get),
  };
  return { get, mostrarToast };
}

beforeEach(() => vi.clearAllMocks());

describe("store de pastas", () => {
  it("mantém o sistema legado quando o SQL ainda não existe", async () => {
    servico.listarPastas.mockRejectedValue({ code: "42P01" });
    const { get } = montarStore();
    await get().carregarPastas();
    expect(get().pastasStatus).toBe("legado");
  });

  it("recusa nomes irmãos iguais apesar de caixa e espaços", async () => {
    const { get, mostrarToast } = montarStore();
    get().pastasHierarquicas = arvore;
    const ok = await get().criarPastaHierarquica("  MANGÁS ", "a");
    expect(ok).toBe(false);
    expect(servico.criarPasta).not.toHaveBeenCalled();
    expect(mostrarToast).toHaveBeenCalledWith(expect.stringMatching(/já existe/i));
  });

  it("bloqueia ciclos antes de chamar o banco", async () => {
    const { get } = montarStore();
    get().pastasHierarquicas = arvore;
    const ok = await get().moverPastaHierarquica("a", "c");
    expect(ok).toBe(false);
    expect(servico.atualizarPasta).not.toHaveBeenCalled();
  });

  it("move obras sem alterar o campo legado serie", async () => {
    servico.moverObrasParaPasta.mockResolvedValue([{ id: "1" }]);
    const { get } = montarStore();
    await get().moverObrasParaPasta(["1"], "c");
    expect(get().obras[0]).toMatchObject({ pasta_id: "c", serie: "Mangás" });
  });

  it("excluir uma árvore deixa obras sem pasta, nunca as apaga", async () => {
    servico.excluirPasta.mockResolvedValue();
    const { get } = montarStore();
    get().pastasHierarquicas = arvore;
    await get().excluirPastaHierarquica("b", "sem_pasta");
    expect(get().obras).toHaveLength(2);
    expect(get().obras.every((obra) => obra.pasta_id === null)).toBe(true);
    expect(get().pastasHierarquicas.map((pasta) => pasta.id)).toEqual(["a"]);
  });
});
