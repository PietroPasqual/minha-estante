import { describe, it, expect, beforeEach, vi } from "vitest";

const listarObras = vi.fn(async () => [
  { id: "novo", name: "Do banco", chapter: 1, status: "lendo", tags: [] },
]);
vi.mock("../services/estanteService", () => ({
  listarObras: (...a) => listarObras(...a),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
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
import { gravarCache } from "../lib/cache";

describe("carregamento instantâneo", () => {
  beforeEach(() => {
    localStorage.clear();
    listarObras.mockClear();
    // `streak` e `leituras` entram no reset porque um teste deixava o
    // valor para o seguinte: a sequência calculada em "aparece sem
    // esperar a estante" vazava para o teste do cache corrompido e o
    // fazia passar por engano.
    useStore.setState({
      user: { id: "u1" },
      obras: [],
      carregando: true,
      novidades: {},
      leituras: [],
      streak: { atual: 0, hojeLido: false },
      melhor: 0,
    });
  });

  it("com cache, a estante aparece sem esperar a rede", async () => {
    gravarCache("obras", "u1", [
      { id: "c1", name: "Do cache", chapter: 5, status: "lendo", tags: [] },
    ]);
    const p = useStore.getState().carregarObras();
    // ainda no mesmo instante, antes de a rede responder:
    expect(useStore.getState().obras[0].name).toBe("Do cache");
    expect(useStore.getState().carregando).toBe(false);
    await p;
    expect(useStore.getState().obras[0].name).toBe("Do banco"); // atualizou
  });

  it("sem cache, mostra o estado de carregando", () => {
    useStore.getState().carregarObras();
    expect(useStore.getState().carregando).toBe(true);
  });

  it("a resposta do banco vira o novo cache", async () => {
    await useStore.getState().carregarObras();
    const { lerCache } = await import("../lib/cache");
    expect(lerCache("obras", "u1")[0].name).toBe("Do banco");
  });

  // ---------- a sequência entra junto, e não depois ----------
  // O 🔥 do cabeçalho tem cache próprio e não depende de obra nenhuma,
  // mas a leitura desse cache morava DEPOIS do `await listarObras`.
  // Resultado: o número aparecia uma ida ao servidor mais tarde que o
  // resto da página, piscando na cara de quem já estava lendo a tela.
  //
  // A rede é segurada de propósito neste teste: se a ordem voltar a ser
  // a antiga, o `streak` fica em 0 aqui e o teste cai. Sem segurar, o
  // teste passaria vazio — a promessa resolveria antes da conferência e
  // o número estaria lá de qualquer jeito.
  it("com cache, a sequência aparece sem esperar a estante", async () => {
    let soltarRede;
    listarObras.mockImplementationOnce(() => new Promise((r) => (soltarRede = r)));

    const hoje = new Date();
    const ontem = new Date(Date.now() - 86400000);
    gravarCache("leituras", "u1", [
      { delta: 1, created_at: hoje.toISOString() },
      { delta: 1, created_at: ontem.toISOString() },
    ]);

    const p = useStore.getState().carregarObras();
    // a estante ainda NÃO respondeu, e o número já está na tela
    expect(useStore.getState().streak.atual).toBe(2);
    expect(useStore.getState().streak.hojeLido).toBe(true);

    soltarRede([]);
    await p;
  });

  // ---------- o esqueleto eterno, de novo ----------
  // Subir o bloco para antes do `await` tirou ele do try/catch. Uma
  // exceção ali escapa de `carregarObras` DEPOIS de `carregando: true`,
  // e a tela fica girando para sempre — o pior defeito que este app já
  // teve, voltando por uma porta nova. `calcularStreak` faz `.forEach`
  // no que receber, e cache corrompido ou de uma versão antiga não é
  // lista.
  it("cache de leituras corrompido não trava a tela no esqueleto", async () => {
    localStorage.setItem(
      "cache:leituras:u1",
      JSON.stringify({ em: Date.now(), dados: { nao: "sou lista" } })
    );

    await useStore.getState().carregarObras();

    expect(useStore.getState().carregando).toBe(false);
    expect(useStore.getState().obras[0].name).toBe("Do banco");
    expect(useStore.getState().streak).toEqual({ atual: 0, hojeLido: false });
  });
});
