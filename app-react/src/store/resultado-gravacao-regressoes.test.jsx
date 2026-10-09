import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const servicos = vi.hoisted(() => ({
  atualizarObra: vi.fn(),
  lerObra: vi.fn(),
  publicarAtividades: vi.fn(),
  NotaNaoSalva: class NotaNaoSalva extends Error {},
}));
vi.mock("../services/estanteService", () => ({ ...servicos, listarObras: vi.fn(async () => []) }));
vi.mock("../services/feedService", () => ({ publicarAtividades: servicos.publicarAtividades }));
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => {}),
  leiturasRecentes: vi.fn(async () => []),
}));
import { useStore } from "./useStore";
import { filaConta, filaLer } from "../lib/fila";
import { TAG_ARQUIVO } from "../lib/arquivo";
const original = useStore.getState();
const obra = (id = "o1", campos = {}) => ({
  id,
  user_id: "A",
  name: `Obra ${id}`,
  tipo: "manga",
  status: "comecar",
  chapter: 0,
  tags: [],
  ...campos,
});
const recusa = () => Object.assign(new Error("permission denied"), { code: "42501" });
const adiada = () => {
  let resolver;
  const promessa = new Promise((r) => {
    resolver = r;
  });
  return { promessa, resolver };
};
const msg = () => useStore.getState().toast?.msg || "";
const eventos = () => servicos.publicarAtividades.mock.calls.flatMap(([lista]) => lista);
let serial = 0;
beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  localStorage.clear();
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
  const user = { id: `teste-gravacao-${++serial}` };
  filaConta(user.id);
  useStore.setState({
    ...original,
    user,
    versaoDaSessao: serial,
    obras: [obra()],
    perfil: { feed_tipos: ["iniciou", "finalizou", "releu", "resenhou", "favoritou"] },
    selecionadas: [],
    formAberto: null,
    toast: null,
    pendentes: 0,
    persistenciaLocalOk: true,
  });
  servicos.atualizarObra.mockReset().mockResolvedValue({});
  servicos.lerObra.mockReset().mockImplementation(async (id) => obra(id));
  servicos.publicarAtividades.mockReset().mockResolvedValue(undefined);
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
});

describe("o resultado acompanha a persistência real", () => {
  it("arquivamento recusado espera a reversão e nunca exibe sucesso", async () => {
    servicos.atualizarObra.mockRejectedValue(recusa());
    const espera = adiada();
    servicos.lerObra.mockReturnValue(espera.promessa);
    let terminou = false;
    const tarefa = useStore
      .getState()
      .alternarArquivo("o1")
      .then((r) => {
        terminou = true;
        return r;
      });
    await Promise.resolve();
    await Promise.resolve();
    expect(terminou).toBe(false);
    expect(msg()).toMatch(/Não foi possível salvar/);
    espera.resolver(obra());
    expect(await tarefa).toBe("recusado");
    expect(useStore.getState().obras[0].tags).not.toContain(TAG_ARQUIVO);
    expect(msg()).not.toMatch(/foi arquivada|voltou para a estante/);
    expect(eventos()).toEqual([]);
  });
  it.each(["salvarCampos", "salvarOpcional"])(
    "%s separa confirmado, pendente, parcial e temporário",
    async (acao) => {
      expect(await useStore.getState()[acao]("o1", { favorite: true }, "favorito")).toBe(
        "confirmado"
      );
      servicos.atualizarObra.mockRejectedValueOnce(new Error("Failed to fetch"));
      expect(await useStore.getState()[acao]("o2", { favorite: true }, "favorito")).toBe(
        "pendente"
      );
      expect(filaLer()).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: "o2", t: "update" })])
      );
      servicos.atualizarObra.mockRejectedValueOnce(new servicos.NotaNaoSalva());
      expect(await useStore.getState()[acao]("o3", { notes: "rascunho" }, "nota")).toBe(
        "nota-nao-salva"
      );
      const setItem = Storage.prototype.setItem;
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (chave, valor) {
        if (chave.startsWith("sync:fila:"))
          throw new DOMException("Quota exceeded", "QuotaExceededError");
        return setItem.call(this, chave, valor);
      });
      servicos.atualizarObra.mockRejectedValueOnce(new Error("Failed to fetch"));
      expect(await useStore.getState()[acao]("o4", { favorite: true }, "favorito")).toBe(
        "temporario"
      );
      expect(msg()).toMatch(/Sem espaço/);
    }
  );
  it.each([
    [null, "confirmado"],
    [() => new Error("Failed to fetch"), "pendente"],
    [recusa, "recusado"],
    [() => new servicos.NotaNaoSalva(), "nota-nao-salva"],
  ])("fallback de coluna opcional: %s / %s", async (erro, esperado) => {
    servicos.atualizarObra.mockRejectedValueOnce(
      Object.assign(new Error("missing column"), { code: "42703" })
    );
    if (erro) servicos.atualizarObra.mockRejectedValueOnce(erro());
    else servicos.atualizarObra.mockResolvedValueOnce({});
    expect(
      await useStore
        .getState()
        .salvarOpcional("o1", { status: "lendo", releituras: [], finalizacoes: [] }, "status")
    ).toBe(esperado);
    expect(servicos.atualizarObra).toHaveBeenNthCalledWith(2, "o1", { status: "lendo" });
  });
  it("formulário recusado fica aberto sem reaplicar campos nem publicar", async () => {
    const form = { id: "o1" };
    useStore.setState({ formAberto: form });
    servicos.atualizarObra.mockRejectedValue(recusa());
    expect(await useStore.getState().salvarObra({ name: "Nome recusado", status: "lendo" })).toBe(
      false
    );
    expect(useStore.getState().formAberto).toBe(form);
    expect(useStore.getState().obras[0]).toMatchObject({ name: "Obra o1", status: "comecar" });
    expect(msg()).toMatch(/Não foi possível salvar/);
    expect(eventos()).toEqual([]);
  });
  it.each([
    ["mudarStatus", ["o1", "lendo"]],
    ["reler", ["o1"]],
    ["salvarResenha", ["o1", { resenha: "Resenha recusada" }]],
    ["finalizarSozinha", ["o1"]],
  ])("%s recusado não publica nem arma publicação atrasada", async (acao, args) => {
    servicos.atualizarObra.mockRejectedValue(recusa());
    expect(await useStore.getState()[acao](...args)).toBe("recusado");
    expect(msg()).toMatch(/Não foi possível salvar/);
    await vi.advanceTimersByTimeAsync(6000);
    expect(eventos()).toEqual([]);
    expect(filaLer().filter((op) => op.t === "atividade")).toEqual([]);
    expect(useStore.getState().obras[0]).toMatchObject(obra());
  });
});

describe("lotes anunciam apenas as gravações aceitas", () => {
  it("oito de dez: aguarda as duas reversões e publica somente oito", async () => {
    const obras = Array.from({ length: 10 }, (_, i) => obra(`o${i}`));
    useStore.setState({ obras, selecionadas: obras.map((o) => o.id) });
    const espera = adiada();
    servicos.atualizarObra.mockImplementation(async (id) => {
      if (["o8", "o9"].includes(id)) throw recusa();
      return {};
    });
    servicos.lerObra.mockImplementation(async (id) => {
      await espera.promessa;
      return obra(id);
    });
    let terminou = false;
    const tarefa = useStore
      .getState()
      .aplicarEmLote({ status: "lendo" }, "status")
      .then(() => {
        terminou = true;
      });
    await Promise.resolve();
    await Promise.resolve();
    expect(terminou).toBe(false);
    expect(eventos()).toEqual([]);
    espera.resolver();
    await tarefa;
    expect(msg()).toMatch(/8 obras atualizadas/);
    expect(msg()).toMatch(/2 falhas ao salvar/);
    expect(
      eventos()
        .map((e) => e.obra_id)
        .sort()
    ).toEqual(obras.slice(0, 8).map((o) => o.id));
    expect(
      useStore
        .getState()
        .obras.filter((o) => o.status === "comecar")
        .map((o) => o.id)
    ).toEqual(["o8", "o9"]);
  });
  it("arquivar dez com duas recusas não anuncia dez arquivadas", async () => {
    const obras = Array.from({ length: 10 }, (_, i) => obra(`o${i}`));
    useStore.setState({ obras, selecionadas: obras.map((o) => o.id) });
    servicos.atualizarObra.mockImplementation(async (id) => {
      if (["o8", "o9"].includes(id)) throw recusa();
      return {};
    });
    await useStore.getState().arquivarSelecionadas();
    expect(msg()).toMatch(/8 obras arquivadas/);
    expect(msg()).toMatch(/2 falhas ao salvar/);
    expect(useStore.getState().obras.filter((o) => o.tags.includes(TAG_ARQUIVO))).toHaveLength(8);
  });
  it("lote misto separa confirmado, fila, anotação e cota; feed não passa à frente da fila", async () => {
    const obras = ["confirmada", "fila", "nota", "cota", "recusada"].map((id) => obra(id));
    useStore.setState({ obras, selecionadas: obras.map((o) => o.id) });
    useStore.setState({
      enfileirar: vi.fn((op, dono) => (op.id === "cota" ? false : original.enfileirar(op, dono))),
    });
    servicos.atualizarObra.mockImplementation(async (id) => {
      if (id === "fila" || id === "cota") throw new Error("Failed to fetch");
      if (id === "nota") throw new servicos.NotaNaoSalva();
      if (id === "recusada") throw recusa();
      return {};
    });
    await useStore.getState().aplicarEmLote({ status: "lendo" }, "status");
    expect(msg()).toMatch(/1 obra atualizada/);
    expect(msg()).toMatch(/1 alteração guardada no aparelho, aguardando envio/);
    expect(msg()).toMatch(/1 obra salva, mas a anotação não/);
    expect(msg()).toMatch(/1 falha ao salvar/);
    expect(msg()).toMatch(/1 alteração só nesta aba/);
    expect(eventos().map((e) => e.obra_id)).toEqual(["confirmada"]);
    expect(
      filaLer()
        .filter((op) => op.t === "atividade")
        .map((op) => op.obra_id)
    ).toEqual(["fila"]);
  });
});

describe("respostas e desfazer pertencem à sessão que começou", () => {
  const trocar = () => {
    useStore.setState({
      user: { id: "B" },
      versaoDaSessao: serial + 1000,
      obras: [obra("B")],
      toast: { msg: "Conta B" },
      formAberto: { id: "B" },
    });
    filaConta("B");
  };
  it.each([
    ["alternarArquivo", ["o1"]],
    ["mudarStatus", ["o1", "lendo"]],
    ["reler", ["o1"]],
    ["salvarResenha", ["o1", { resenha: "Texto" }]],
    ["finalizarSozinha", ["o1"]],
    ["salvarObra", [{ status: "lendo" }]],
  ])("%s não toca na conta que entrou durante o await", async (acao, args) => {
    const espera = adiada();
    servicos.atualizarObra.mockReturnValue(espera.promessa);
    useStore.setState({ formAberto: { id: "o1" } });
    const tarefa = useStore.getState()[acao](...args);
    trocar();
    const estadoB = useStore.getState();
    espera.resolver({});
    await tarefa;
    await vi.advanceTimersByTimeAsync(6000);
    expect(useStore.getState().obras).toBe(estadoB.obras);
    expect(useStore.getState().formAberto).toBe(estadoB.formAberto);
    expect(useStore.getState().toast).toBe(estadoB.toast);
    expect(eventos()).toEqual([]);
    expect(filaLer()).toEqual([]);
  });
  it.each(["finalizarSozinha", "mudarStatus", "aplicarEmLote"])(
    "%s: desfazer antigo e timer não atuam na conta nova",
    async (acao) => {
      useStore.setState({
        obras: [
          obra("o1", { status: "lendo", chapter: 1, last_chapter: 10, pub_status: "completo" }),
        ],
        selecionadas: ["o1"],
      });
      if (acao === "aplicarEmLote")
        await useStore.getState()[acao]({ status: "finalizado" }, "status");
      else await useStore.getState()[acao]("o1", "finalizado");
      const desfazer = useStore.getState().toast?.desfazer;
      expect(desfazer).toBeTypeOf("function");
      trocar();
      const estadoB = useStore.getState();
      const escritas = servicos.atualizarObra.mock.calls.length;
      desfazer();
      await vi.advanceTimersByTimeAsync(6000);
      expect(servicos.atualizarObra).toHaveBeenCalledTimes(escritas);
      expect(useStore.getState().obras).toBe(estadoB.obras);
      expect(eventos()).toEqual([]);
    }
  );
});

describe("convite de legenda não sobrevive à identidade da sessão", () => {
  const trocar = () => {
    useStore.getState().setUser({ id: "B" });
    useStore.setState({ obras: [obra("B")], legendaAberto: null });
  };
  it("trocar A por B antes de seis segundos não publica o evento de A", async () => {
    await useStore.getState().mudarStatus("o1", "lendo", { legenda: true });
    expect(useStore.getState().toast.acao.label).toBe("Adicionar legenda");
    expect(msg()).not.toMatch(/publicado no feed/);
    trocar();
    await vi.advanceTimersByTimeAsync(6000);
    expect(eventos()).toEqual([]);
    expect(filaLer()).toEqual([]);
  });
  it("botão de toast antigo não abre modal de legenda em B", async () => {
    await useStore.getState().mudarStatus("o1", "lendo", { legenda: true });
    const abrirAntigo = useStore.getState().toast.acao.onClick;
    trocar();
    abrirAntigo();
    expect(useStore.getState().legendaAberto).toBeNull();
    await vi.advanceTimersByTimeAsync(6000);
    expect(eventos()).toEqual([]);
  });
  it("callback do modal antigo não publica com as credenciais de B", async () => {
    await useStore.getState().mudarStatus("o1", "lendo", { legenda: true });
    useStore.getState().toast.acao.onClick();
    const publicarAntigo = useStore.getState().legendaAberto.onPublicar;
    trocar();
    publicarAntigo("Texto da conta A");
    await vi.advanceTimersByTimeAsync(6000);
    expect(eventos()).toEqual([]);
    expect(filaLer()).toEqual([]);
  });
});
