import { describe, it, expect, beforeEach, vi } from "vitest";
import { act } from "@testing-library/react";

const publicarAtividades = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../services/feedService", () => ({
  publicarAtividades: (...a) => publicarAtividades(...a),
  paginaDoFeed: vi.fn(async () => []),
  repostsDaPagina: vi.fn(async () => ({})),
}));
vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async (id, campos) => ({ id, ...campos })),
  criarObra: vi.fn(async (o) => ({ ...o, id: "real-1" })),
  removerObra: vi.fn(async () => {}),
  lerObra: vi.fn(async () => null),
}));
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => {}),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "./useStore";
import { filaAdd, filaLer, filaLimpar } from "../lib/fila";

const obra = (id, p = {}) => ({
  id,
  name: `Obra ${id}`,
  chapter: 10,
  status: "lendo",
  favorite: false,
  tags: [],
  last_chapter: null,
  tipo: "manga",
  created_at: "2025-01-01T12:00:00.000Z",
  updated_at: "2026-01-04T12:00:00.000Z",
  ...p,
});

// `feed_tipos` null = o padrão (iniciou + finalizou). Os testes que
// querem ver outro tipo passam a lista explícita.
const montar = (obras, feedTipos = null) =>
  useStore.setState({
    obras,
    user: { id: "u1" },
    perfil: { user_id: "u1", feed_tipos: feedTipos },
    novidades: {},
    toast: null,
    selecionadas: [],
    confirmarId: null,
    formAberto: null,
  });

// Todos os eventos publicados, de todas as chamadas.
const publicados = () => publicarAtividades.mock.calls.flatMap((c) => c[0]);
const semRede = (sim) =>
  Object.defineProperty(navigator, "onLine", { value: !sim, configurable: true });

beforeEach(() => {
  localStorage.clear();
  filaLimpar();
  publicarAtividades.mockClear();
  publicarAtividades.mockImplementation(async () => {});
  semRede(false);
});

// ---------- as portas ----------
// A regra mora em `eventosDe`; estes testes existem para provar que
// nenhum caminho do store a contorna, do mesmo jeito que os do
// `carimbarFim`.
describe("cada caminho publica o que deve", () => {
  it("o <select> do card e os outros caminhos de status", async () => {
    montar([obra("1", { status: "comecar" })]);
    await act(async () => useStore.getState().mudarStatus("1", "lendo"));
    expect(publicados()).toEqual([
      expect.objectContaining({ tipo: "iniciou", obra_id: "1", dados: {} }),
    ]);
  });

  it("bater no último capítulo", async () => {
    // finalizarSozinha segura o post até a janela do Desfazer passar
    // (ver o comentário lá) — sem avançar o relógio, o evento nunca sai.
    vi.useFakeTimers();
    montar([obra("1", { chapter: 227, last_chapter: 228 })]);
    await act(async () => {
      useStore.getState().mudarCap("1", +1);
      await useStore.getState().gravarCapPendente("1");
    });
    await act(async () => vi.advanceTimersByTime(5200));
    expect(publicados().map((e) => e.tipo)).toEqual(["finalizou"]);
    vi.useRealTimers();
  });

  // O total vem de uma API, e a API às vezes está atrasada — sem isto,
  // desfazer um "chegou ao fim" errado deixava o post no ar para sempre
  // (não existe UPDATE nem como saber o id de volta para apagar).
  it("desfazer o 'chegou ao fim' cancela o post — ele nunca sai", async () => {
    vi.useFakeTimers();
    montar([obra("1", { chapter: 227, last_chapter: 228 })]);
    await act(async () => {
      useStore.getState().mudarCap("1", +1);
      await useStore.getState().gravarCapPendente("1");
    });

    await act(async () => useStore.getState().toast.desfazer());
    await act(async () => vi.advanceTimersByTime(10000));

    expect(publicados()).toEqual([]);
    vi.useRealTimers();
  });

  it("a barra de seleção, em lote", async () => {
    montar([obra("1"), obra("2"), obra("3")]);
    useStore.setState({ selecionadas: ["1", "2", "3"] });
    await act(async () => useStore.getState().aplicarEmLote({ status: "finalizado" }, "status"));

    // uma leva só: dez obras marcadas não viram dez requisições
    expect(publicarAtividades).toHaveBeenCalledTimes(1);
    expect(publicados()).toHaveLength(3);
  });

  it("no lote, quem já estava finalizado não publica de novo", async () => {
    montar([obra("1"), obra("2", { status: "finalizado" })]);
    useStore.setState({ selecionadas: ["1", "2"] });
    await act(async () => useStore.getState().aplicarEmLote({ status: "finalizado" }, "status"));
    expect(publicados().map((e) => e.obra_id)).toEqual(["1"]);
  });

  // `adicionou` nasce desligado (é o tipo de volume), então o teste
  // liga — o que também prova que ligar funciona.
  it("adicionar uma obra nova, com o tipo ligado", async () => {
    montar([], ["adicionou"]);
    useStore.setState({ formAberto: {} });
    await act(async () =>
      useStore.getState().salvarObra({ name: "Nova", status: "comecar", tipo: "manga" })
    );
    expect(publicados()).toEqual([
      expect.objectContaining({ tipo: "adicionou", obra_id: "real-1", dados: {} }),
    ]);
  });

  // ---------- a quinta porta ----------
  // As outras quatro já passavam pelo carimbo e pelo feed; o formulário
  // não passava, e o sintoma era mudo — o status mudava e a data não
  // era gravada.
  it("o formulário, que é a porta mais fácil de esquecer", async () => {
    montar([obra("1")]);
    useStore.setState({ formAberto: { id: "1" } });
    await act(async () => useStore.getState().salvarObra({ name: "Obra 1", status: "finalizado" }));
    expect(publicados().map((e) => e.tipo)).toEqual(["finalizou"]);
    // e o carimbo de fim veio junto — é o mesmo buraco, um andar abaixo
    expect(useStore.getState().obras[0].finalizacoes).toHaveLength(1);
  });

  it("o formulário sem rede também carimba e enfileira", async () => {
    montar([obra("1")]);
    useStore.setState({ formAberto: { id: "1" } });
    semRede(true);
    await act(async () => useStore.getState().salvarObra({ name: "Obra 1", status: "finalizado" }));
    semRede(false);

    expect(useStore.getState().obras[0].finalizacoes).toHaveLength(1);
    const op = filaLer().find((x) => x.t === "atividade");
    expect(op).toMatchObject({ tipo: "finalizou", obra_id: "1" });
  });

  it("editar sem mexer em status, nota ou favorito não publica", async () => {
    montar([obra("1")]);
    useStore.setState({ formAberto: { id: "1" } });
    await act(async () =>
      useStore.getState().salvarObra({ name: "Obra 1", cover_url: "nova.jpg" })
    );
    expect(publicarAtividades).not.toHaveBeenCalled();
  });

  it("mexer no capítulo sem terminar não publica nada", async () => {
    montar([obra("1")]);
    await act(async () => {
      useStore.getState().mudarCap("1", +5);
      await useStore.getState().gravarCapPendente("1");
    });
    expect(publicarAtividades).not.toHaveBeenCalled();
  });
});

// ---------- o interruptor ----------
describe("a preferência decide antes de sair", () => {
  // Filtrar aqui e não no banco: o que a pessoa não quer publicar não
  // deve nem virar linha, e uma política que recusasse o insert faria o
  // app tentar e apanhar toda vez.
  it("tipo desligado não vira requisição nenhuma", async () => {
    montar([obra("1")], ["iniciou"]); // finalizou está fora
    await act(async () => useStore.getState().mudarStatus("1", "finalizado"));
    expect(publicarAtividades).not.toHaveBeenCalled();
  });

  it("lista vazia não publica nada", async () => {
    montar([obra("1", { status: "comecar" })], []);
    await act(async () => useStore.getState().mudarStatus("1", "lendo"));
    expect(publicarAtividades).not.toHaveBeenCalled();
  });

  it("ligar um tipo faz ele sair", async () => {
    montar([obra("1")], ["avaliou"]);
    useStore.setState({ formAberto: { id: "1" } });
    await act(async () => useStore.getState().salvarObra({ name: "Obra 1", rating: 8 }));
    expect(publicados().map((e) => e.tipo)).toEqual(["avaliou"]);
  });

  // ---------- o que ninguém lê não sai, nem com o interruptor ligado ----------
  // `favoritou` saiu do TIPOS_GRAVADOS (lib/feed.js): um perfil antigo
  // que ainda o tenha em `feed_tipos` não volta a gravar a linha.
  it("tipo que ninguém lê não sai mesmo ligado", async () => {
    montar([obra("1")], ["favoritou"]);
    await act(async () => useStore.getState().toggleFavorito("1"));
    expect(publicados()).toEqual([]);
  });

  // Uma mudança pode gerar dois eventos e só um passar no filtro.
  it("filtra evento a evento, não a leva inteira", async () => {
    montar([obra("1")], ["avaliou"]);
    useStore.setState({ formAberto: { id: "1" } });
    await act(async () =>
      useStore.getState().salvarObra({ name: "Obra 1", status: "finalizado", rating: 10 })
    );
    // a mudança gera `finalizou` E `avaliou`; só o segundo está ligado
    expect(publicados().map((e) => e.tipo)).toEqual(["avaliou"]);
  });
});

// ---------- sem rede ----------
describe("publicar sem rede", () => {
  it("o evento espera na fila, com o carimbo da hora certa", async () => {
    montar([obra("1")]);
    semRede(true);
    const antes = Date.now();
    await act(async () => useStore.getState().mudarStatus("1", "finalizado"));
    semRede(false);

    const op = filaLer().find((x) => x.t === "atividade");
    expect(op).toMatchObject({ tipo: "finalizou", obra_id: "1" });
    // sem o carimbo, o banco poria `now()` — o que você terminou na
    // sexta apareceria no feed dos amigos como se fosse de segunda
    const t = new Date(op.quando).getTime();
    expect(t).toBeGreaterThanOrEqual(antes);
    expect(t).toBeLessThanOrEqual(Date.now());
  });

  // A exclusão passa por confirmação e por um timer de Desfazer, então
  // a garantia se testa onde ela mora: no `filaAdd`. Publicar
  // "finalizou" uma obra que a pessoa acabou de apagar é anunciar o que
  // ela mandou sumir — e a FK apagaria a linha logo em seguida.
  it("apagar a obra descarta o evento pendente dela", () => {
    filaAdd({ t: "atividade", tipo: "finalizou", obra_id: "1", dados: {}, quando: "x" });
    filaAdd({ t: "atividade", tipo: "finalizou", obra_id: "2", dados: {}, quando: "x" });
    filaAdd({ t: "delete", id: "1" });

    const restantes = filaLer().filter((x) => x.t === "atividade");
    expect(restantes).toHaveLength(1);
    expect(restantes[0].obra_id).toBe("2");
  });

  // A tabela `atividades` só existe depois do SQL. Até lá, tudo aqui
  // falha em silêncio — e o status TEM de ir para o banco do mesmo
  // jeito.
  it("erro que não é de rede morre ali, sem toast e sem fila", async () => {
    montar([obra("1")]);
    publicarAtividades.mockImplementation(async () => {
      const e = new Error('relation "public.atividades" does not exist');
      e.code = "42P01";
      throw e;
    });

    await act(async () => {
      await useStore.getState().mudarStatus("1", "finalizado");
      await Promise.resolve();
    });

    expect(useStore.getState().obras[0].status).toBe("finalizado");
    expect(useStore.getState().toast).toBe(null);
    expect(filaLer().filter((x) => x.t === "atividade")).toHaveLength(0);
  });
});
