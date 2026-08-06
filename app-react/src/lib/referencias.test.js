import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async (id, campos) => ({ id, ...campos })),
  criarObra: vi.fn(async (o) => ({ ...o, id: "novo" })),
  removerObra: vi.fn(async () => {}),
  lerObra: vi.fn(async () => null),
}));
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  inicioSemana: (d) => d,
}));

import { useStore } from "../store/useStore";

// Estes testes protegem a otimização do Card: ele só redesenha quando a
// PRÓPRIA obra muda. Isso só funciona se o store preservar a referência
// das obras não alteradas — se alguém trocar por um .map() que recria
// tudo, o ganho desaparece silenciosamente e estes testes avisam.
describe("store preserva referências (base da memoização do Card)", () => {
  beforeEach(() => {
    useStore.setState({
      obras: [
        { id: "1", name: "A", chapter: 1, favorite: false, status: "lendo" },
        { id: "2", name: "B", chapter: 5, favorite: false, status: "lendo" },
        { id: "3", name: "C", chapter: 9, favorite: false, status: "lendo" },
      ],
    });
  });

  it("mudar capítulo de uma obra não recria as outras", async () => {
    const antes = useStore.getState().obras;
    await useStore.getState().mudarCap("2", +1);
    const depois = useStore.getState().obras;

    expect(depois[1]).not.toBe(antes[1]); // a alterada é nova
    expect(depois[0]).toBe(antes[0]); // as outras seguem idênticas
    expect(depois[2]).toBe(antes[2]);
  });

  it("favoritar não recria as outras obras", async () => {
    const antes = useStore.getState().obras;
    await useStore.getState().toggleFavorito("1");
    const depois = useStore.getState().obras;

    expect(depois[0]).not.toBe(antes[0]);
    expect(depois[1]).toBe(antes[1]);
    expect(depois[2]).toBe(antes[2]);
  });

  it("mudar status não recria as outras obras", async () => {
    const antes = useStore.getState().obras;
    await useStore.getState().mudarStatus("3", "finalizado");
    const depois = useStore.getState().obras;

    expect(depois[2]).not.toBe(antes[2]);
    expect(depois[0]).toBe(antes[0]);
    expect(depois[1]).toBe(antes[1]);
  });
});

// ---------- Os caminhos que estavam sem rede ----------
// Os três testes acima cobriam mudar capítulo, favoritar e mudar status.
// Havia outros treze lugares fazendo o mesmo `.map()` na mão, e nenhum
// deles era verificado — um `.map()` desatento em qualquer um deles
// mataria a memoização sem nada avisar na tela.
//
// Agora todos passam por `lib/obras.js`. Estes testes existem para que a
// próxima pessoa que trocar a implementação descubra na hora.
describe("os outros caminhos preservam referência também", () => {
  const tres = () => [
    { id: "1", name: "A", chapter: 1, favorite: false, status: "lendo", tags: [] },
    { id: "2", name: "B", chapter: 5, favorite: false, status: "lendo", tags: [] },
    { id: "3", name: "C", chapter: 9, favorite: false, status: "lendo", tags: [] },
  ];

  beforeEach(() => {
    localStorage.clear();
    useStore.setState({
      obras: tres(),
      user: { id: "u1" },
      selecionadas: [],
      toast: null,
      novidades: {},
      pendentes: 0,
      confirmarId: null,
    });
  });

  it("digitar o capítulo direto", async () => {
    const antes = useStore.getState().obras;
    await useStore.getState().definirCap("2", 40);
    const depois = useStore.getState().obras;
    expect(depois[1]).not.toBe(antes[1]);
    expect(depois[0]).toBe(antes[0]);
    expect(depois[2]).toBe(antes[2]);
  });

  it("arquivar uma obra", async () => {
    const antes = useStore.getState().obras;
    await useStore.getState().alternarArquivo("1");
    const depois = useStore.getState().obras;
    expect(depois[0]).not.toBe(antes[0]);
    expect(depois[1]).toBe(antes[1]);
    expect(depois[2]).toBe(antes[2]);
  });

  it("arquivar em lote mexe só nas marcadas", async () => {
    useStore.setState({ selecionadas: ["1", "3"] });
    const antes = useStore.getState().obras;
    await useStore.getState().arquivarSelecionadas();
    const depois = useStore.getState().obras;
    expect(depois[0]).not.toBe(antes[0]);
    expect(depois[2]).not.toBe(antes[2]);
    expect(depois[1]).toBe(antes[1]);
  });

  it("aplicar status em lote mexe só nas marcadas", async () => {
    useStore.setState({ selecionadas: ["2"] });
    const antes = useStore.getState().obras;
    await useStore.getState().aplicarEmLote({ status: "finalizado" }, "status");
    const depois = useStore.getState().obras;
    expect(depois[1]).not.toBe(antes[1]);
    expect(depois[0]).toBe(antes[0]);
    expect(depois[2]).toBe(antes[2]);
  });

  it("reler", async () => {
    useStore.setState({
      obras: tres().map((o) => (o.id === "3" ? { ...o, status: "finalizado" } : o)),
    });
    const antes = useStore.getState().obras;
    await useStore.getState().reler("3");
    const depois = useStore.getState().obras;
    expect(depois[2]).not.toBe(antes[2]);
    expect(depois[0]).toBe(antes[0]);
    expect(depois[1]).toBe(antes[1]);
  });

  // Excluir pede confirmação: o primeiro toque arma o "Confirmar?", o
  // segundo apaga.
  it("excluir mantém as sobreviventes idênticas", () => {
    const antes = useStore.getState().obras;
    useStore.getState().pedirExclusao("2");
    useStore.getState().pedirExclusao("2");
    const depois = useStore.getState().obras;
    expect(depois).toHaveLength(2);
    expect(depois[0]).toBe(antes[0]);
    expect(depois[1]).toBe(antes[2]);
  });

  // O ganho novo: a LISTA também mantém a referência quando nada muda.
  // Antes, todo `.map()` devolvia array novo mesmo sem alteração, e isso
  // fazia os `useMemo([obras])` (lista filtrada, agrupamento em pastas)
  // recalcularem à toa.
  it("mexer numa obra que não existe não recria a lista", async () => {
    const antes = useStore.getState().obras;
    await useStore.getState().toggleFavorito("nao-existe");
    expect(useStore.getState().obras).toBe(antes);
  });

  it("gravar o mesmo valor que já estava não recria a lista", async () => {
    const antes = useStore.getState().obras;
    await useStore.getState().mudarStatus("1", "lendo");
    expect(useStore.getState().obras).toBe(antes);
  });
});
