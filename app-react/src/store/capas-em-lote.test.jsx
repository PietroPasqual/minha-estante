import { describe, it, expect, beforeEach, vi } from "vitest";

const buscarCapasDe = vi.hoisted(() => vi.fn());
vi.mock("../services/capitulosService", async (real) => ({
  ...(await real()),
  buscarCapasDe: (...a) => buscarCapasDe(...a),
}));

const atualizarObra = vi.hoisted(() => vi.fn(async () => ({})));
vi.mock("../services/estanteService", async (real) => ({
  ...(await real()),
  atualizarObra: (...a) => atualizarObra(...a),
}));

import { useStore } from "./useStore";

const obra = (id, cover_url = null) => ({
  id,
  name: "Obra " + id,
  tipo: "manga",
  status: "lendo",
  tags: [],
  cover_url,
});

const montar = (obras) => {
  useStore.setState({
    user: { id: "u1" },
    obras,
    preenchendoCapas: null,
    pararCapas: false,
    capasQuebradas: {},
    // O toast é o resumo do fim, e vários testes daqui o leem.
    toast: null,
  });
};

beforeEach(() => {
  buscarCapasDe.mockReset();
  atualizarObra.mockClear();
  buscarCapasDe.mockResolvedValue({ capas: {}, tentadas: 0, parou: false });
});

describe("o lote de capas, pelo store", () => {
  it("grava no estado e no banco o que achou", async () => {
    montar([obra("a"), obra("b")]);
    buscarCapasDe.mockResolvedValue({
      capas: { a: { capa: "https://x/a.jpg" } },
      tentadas: 2,
      parou: false,
    });

    await useStore.getState().preencherCapas();

    const porId = new Map(useStore.getState().obras.map((o) => [o.id, o]));
    expect(porId.get("a").cover_url).toBe("https://x/a.jpg");
    expect(porId.get("b").cover_url).toBe(null);
    expect(atualizarObra).toHaveBeenCalledWith("a", { cover_url: "https://x/a.jpg" });
    expect(atualizarObra).toHaveBeenCalledTimes(1);
  });

  it("só as obras SEM capa entram na varredura", async () => {
    montar([obra("a"), obra("b", "https://x/ja-tem.jpg"), obra("c")]);
    await useStore.getState().preencherCapas();
    const alvo = buscarCapasDe.mock.calls[0][0];
    expect(alvo.map((o) => o.id)).toEqual(["a", "c"]);
  });

  it("inclui e recupera uma URL que falhou de verdade no navegador", async () => {
    const quebrada = "https://x/quebrada.jpg";
    montar([obra("a", quebrada), obra("b", "https://x/funciona.jpg")]);
    useStore.getState().registrarCapaQuebrada("a", quebrada);
    buscarCapasDe.mockResolvedValue({
      capas: { a: { capa: "https://x/recuperada.jpg" } },
      tentadas: 1,
      parou: false,
    });

    await useStore.getState().preencherCapas();

    expect(buscarCapasDe.mock.calls[0][0].map((o) => o.id)).toEqual(["a"]);
    expect(useStore.getState().obras[0].cover_url).toBe("https://x/recuperada.jpg");
    expect(useStore.getState().capasQuebradas).toEqual({});
    expect(atualizarObra).toHaveBeenCalledWith("a", { cover_url: "https://x/recuperada.jpg" });
  });

  it("uma URL que volta a carregar deixa de ser marcada como quebrada", () => {
    const url = "https://x/oscilou.jpg";
    montar([obra("a", url)]);
    useStore.getState().registrarCapaQuebrada("a", url);
    expect(useStore.getState().capasQuebradas).toEqual({ a: url });

    useStore.getState().confirmarCapaFuncionando("a", "https://x/outra.jpg");
    expect(useStore.getState().capasQuebradas).toEqual({ a: url });

    useStore.getState().confirmarCapaFuncionando("a", url);
    expect(useStore.getState().capasQuebradas).toEqual({});
  });

  it("erro atrasado de uma URL antiga não marca a capa nova", () => {
    montar([obra("a", "https://x/nova.jpg")]);
    useStore.getState().registrarCapaQuebrada("a", "https://x/antiga.jpg");
    expect(useStore.getState().capasQuebradas).toEqual({});
  });

  // ---------- o guarda que só o store consegue provar ----------
  // O lote de 700 leva minutos. Nesse tempo a capa pode chegar à mão ou
  // por outro aparelho (`useRealtimeObras`). Se a gravação usasse a
  // lista que ENTROU na varredura, ela desfaria a escolha mais nova com
  // um palpite mais velho — e a pessoa veria a capa que escolheu ser
  // trocada sozinha, minutos depois, sem ter tocado em nada.
  it("não escreve por cima da capa que chegou durante o lote", async () => {
    montar([obra("a")]);
    buscarCapasDe.mockImplementation(async () => {
      // outro aparelho pôs a capa enquanto a varredura corria
      useStore.setState({ obras: [obra("a", "https://x/de-outro-aparelho.jpg")] });
      return { capas: { a: { capa: "https://x/achada.jpg" } }, tentadas: 1, parou: false };
    });

    await useStore.getState().preencherCapas();

    expect(useStore.getState().obras[0].cover_url).toBe("https://x/de-outro-aparelho.jpg");
    expect(atualizarObra).not.toHaveBeenCalled();
  });

  it("estante toda com capa nem chama a busca", async () => {
    montar([obra("a", "https://x/a.jpg")]);
    await useStore.getState().preencherCapas();
    expect(buscarCapasDe).not.toHaveBeenCalled();
    expect(useStore.getState().toast.msg).toMatch(/já têm capa/);
  });

  // Dois lotes ao mesmo tempo fariam duas varreduras da mesma lista, com
  // duas barras disputando o mesmo campo de progresso.
  it("não começa um segundo lote por cima do primeiro", async () => {
    montar([obra("a")]);
    useStore.setState({ preenchendoCapas: { feitas: 1, total: 10, nome: "x" } });
    await useStore.getState().preencherCapas();
    expect(buscarCapasDe).not.toHaveBeenCalled();
  });

  it("o progresso aparece durante e some no fim", async () => {
    montar([obra("a")]);
    const vistos = [];
    buscarCapasDe.mockImplementation(async (_alvo, aoProgresso) => {
      aoProgresso(1, 1, "Obra a");
      vistos.push(useStore.getState().preenchendoCapas);
      return { capas: {}, tentadas: 1, parou: false };
    });

    await useStore.getState().preencherCapas();

    expect(vistos[0]).toEqual({ feitas: 1, total: 1, nome: "Obra a" });
    expect(useStore.getState().preenchendoCapas).toBe(null);
  });

  // ---------- parar ----------
  it("o pedido de parada chega ao serviço", async () => {
    montar([obra("a")]);
    let respondeu = null;
    buscarCapasDe.mockImplementation(async (_alvo, _prog, deveParar) => {
      respondeu = deveParar();
      useStore.getState().pararDePreencherCapas();
      return { capas: {}, tentadas: 1, parou: deveParar() };
    });

    await useStore.getState().preencherCapas();

    expect(respondeu, "o lote nasceu já mandando parar").toBe(false);
  });

  it("parar no meio ainda grava o que já tinha achado", async () => {
    montar([obra("a"), obra("b")]);
    buscarCapasDe.mockResolvedValue({
      capas: { a: { capa: "https://x/a.jpg" } },
      tentadas: 1,
      parou: true,
    });

    await useStore.getState().preencherCapas();

    expect(useStore.getState().obras[0].cover_url).toBe("https://x/a.jpg");
    expect(useStore.getState().toast.msg).toMatch(/^Parado/);
    // e a bandeira volta ao lugar, senão o lote seguinte para na 1ª obra
    expect(useStore.getState().pararCapas).toBe(false);
  });

  it("uma falha na varredura não deixa a barra presa na tela", async () => {
    montar([obra("a")]);
    buscarCapasDe.mockRejectedValue(new Error("caiu"));

    await useStore.getState().preencherCapas();

    expect(useStore.getState().preenchendoCapas).toBe(null);
    expect(useStore.getState().pararCapas).toBe(false);
    expect(useStore.getState().toast.msg).toMatch(/Não foi possível/);
  });
});
