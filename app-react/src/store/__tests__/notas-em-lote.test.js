import { describe, it, expect, beforeEach, vi } from "vitest";

const marcarTodasAsNotasNoBanco = vi.fn(async () => 0);

vi.mock("../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
  marcarTodasAsNotas: (...a) => marcarTodasAsNotasNoBanco(...a),
}));

import { useStore } from "../useStore";

const mostrarToast = vi.fn();

const montar = (obras) => useStore.setState({ user: { id: "u1" }, obras, mostrarToast });

const obras = () => useStore.getState().obras;

beforeEach(() => {
  vi.clearAllMocks();
  marcarTodasAsNotasNoBanco.mockResolvedValue(0);
});

// ---------- o banco primeiro, a tela depois ----------
// O resto da estante pinta antes e desfaz no erro. Aqui não: uma tela
// que diz "publicado" antes da confirmação do banco pode estar dizendo o
// contrário da verdade sobre privacidade, e ninguém volta para conferir.
describe("a tela só muda depois que o banco confirma", () => {
  it("a marca não vira enquanto a gravação não volta", async () => {
    let liberar;
    marcarTodasAsNotasNoBanco.mockReturnValue(new Promise((r) => (liberar = r)));
    montar([{ id: "o1", notes: "texto", notes_publica: false }]);

    const promessa = useStore.getState().marcarTodasAsNotas(true);
    expect(obras()[0].notes_publica).toBe(false); // ainda não

    liberar(1);
    await promessa;
    expect(obras()[0].notes_publica).toBe(true);
  });

  it("o erro do banco não deixa a tela dizer que publicou", async () => {
    marcarTodasAsNotasNoBanco.mockRejectedValue(new Error("boom"));
    montar([{ id: "o1", notes: "texto", notes_publica: false }]);

    await expect(useStore.getState().marcarTodasAsNotas(true)).rejects.toThrow();
    expect(obras()[0].notes_publica).toBe(false);
  });
});

// Obra sem texto não tem linha no banco para mudar; marcá-la na tela
// faria a estante discordar do banco no recarregamento seguinte.
describe("o alcance na tela é o mesmo do banco", () => {
  it("obra sem anotação não recebe marca", async () => {
    marcarTodasAsNotasNoBanco.mockResolvedValue(1);
    montar([
      { id: "o1", notes: "texto", notes_publica: false },
      { id: "o2", notes: null, notes_publica: false },
      { id: "o3", notes: "   ", notes_publica: false },
    ]);

    await useStore.getState().marcarTodasAsNotas(true);
    expect(obras().find((o) => o.id === "o1").notes_publica).toBe(true);
    expect(obras().find((o) => o.id === "o2").notes_publica).toBe(false);
  });

  it("esconder todas desmarca quem estava marcada", async () => {
    marcarTodasAsNotasNoBanco.mockResolvedValue(2);
    montar([
      { id: "o1", notes: "a", notes_publica: true },
      { id: "o2", notes: "b", notes_publica: true },
    ]);

    await useStore.getState().marcarTodasAsNotas(false);
    expect(obras().every((o) => o.notes_publica === false)).toBe(true);
  });
});

// O número vem do BANCO, e não da contagem da tela: a estante pode estar
// desatualizada, e o toast estaria mentindo com confiança.
describe("o aviso conta o que o banco mudou", () => {
  it("usa o número que a gravação devolveu", async () => {
    marcarTodasAsNotasNoBanco.mockResolvedValue(43);
    montar([{ id: "o1", notes: "texto" }]);
    await useStore.getState().marcarTodasAsNotas(true);
    expect(mostrarToast.mock.calls[0][0]).toMatch(/43 anotações aparecem/);
  });

  it("no singular, sem o 's' solto", async () => {
    marcarTodasAsNotasNoBanco.mockResolvedValue(1);
    montar([{ id: "o1", notes: "texto" }]);
    await useStore.getState().marcarTodasAsNotas(false);
    expect(mostrarToast.mock.calls[0][0]).toMatch(/1 anotação saiu/);
  });

  it("zero diz que não havia o que mudar, e não finge que mudou", async () => {
    marcarTodasAsNotasNoBanco.mockResolvedValue(0);
    montar([{ id: "o1", notes: "texto" }]);
    await useStore.getState().marcarTodasAsNotas(true);
    expect(mostrarToast.mock.calls[0][0]).toMatch(/Nada a mudar/);
  });
});
