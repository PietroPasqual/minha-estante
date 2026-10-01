import { act, renderHook, waitFor } from "@testing-library/react-native";

import type { SugestaoComNota } from "@/nucleo/catalogo/mesclar";
import {
  combinacoesParaVoce,
  generosParaVoce,
  sementesParaVoce,
  type ObraDoGosto,
} from "@/nucleo/gostos";
import type { NomeDeTipo } from "@/nucleo/tipos";
import { consultarParaVoce, type FontesDoParaVoce } from "@/recursos/descobrir/paraVoce";
import { useParaVoce } from "@/recursos/descobrir/useParaVoce";

// ---------- as duas famílias de pergunta, e o estado da seção (ADR 0033) ----------
const sug = (id: string, titulo = id): SugestaoComNota =>
  ({
    id,
    titulo,
    total: 0,
    pub: "lancamento",
    capa: null,
    ano: null,
    sinopse: "",
    generos: [],
    altTitles: [],
    adulto: false,
    ids: {},
  }) as SugestaoComNota;

type Pedido = { fonte: string; alvo: string | number; tipo: NomeDeTipo; pagina: number };

function fontes(
  responder: (p: Pedido) => SugestaoComNota[] | Promise<SugestaoComNota[]> = () => [],
  ids: Map<string, number> | (() => never) = new Map()
): FontesDoParaVoce & { pedidos: Pedido[]; idsPedidos: string[][] } {
  const pedidos: Pedido[] = [];
  const idsPedidos: string[][] = [];
  const pedir = async (p: Pedido) => {
    pedidos.push(p);
    return responder(p);
  };
  return {
    pedidos,
    idsPedidos,
    async idsDoAniList(midiaIds) {
      idsPedidos.push(midiaIds);
      if (typeof ids === "function") ids();
      return ids as Map<string, number>;
    },
    parecidasCom: (alvo, tipo, _n, pagina) => pedir({ fonte: "parecidas", alvo, tipo, pagina }),
    popularesPorGenero: (alvo, tipo, _n, pagina) => pedir({ fonte: "anilist", alvo, tipo, pagina }),
    popularesPorGeneroTmdb: (alvo, tipo, _n, pagina) =>
      pedir({ fonte: "tmdb", alvo, tipo, pagina }),
    espera: () => 0,
  };
}

const obra = (
  id: string,
  name: string,
  tipo: string,
  rating: number | null,
  tags: string[],
  midiaId: string | null = null
): ObraDoGosto => ({ id, name, tipo, rating, tags, midiaId });

// Fantasia com nota alta em mangá; uma série com nota alta e vínculo.
const ESTANTE = [
  obra("a1", "Berserk", "manga", 9, ["Fantasia", "Ação"], "m1"),
  obra("a2", "Frieren", "manga", 10, ["Fantasia"], "m2"),
  obra("a3", "Mushoku", "manga", 8, ["Fantasia"]),
  obra("a4", "Dark", "serie", 9, ["Mistério", "Ficção científica"], "m4"),
];

describe("as duas famílias, cada uma caindo sozinha", () => {
  const perguntaDe = (obras: ObraDoGosto[], tipos: NomeDeTipo[], rodada = 0) => ({
    sementes: sementesParaVoce(obras, rodada),
    combinacoes: combinacoesParaVoce(generosParaVoce(obras, [], 8), tipos),
    rodada,
  });

  it("semente no AniList, gênero na fonte de cada tipo, página = rodada + 1", async () => {
    const f = fontes(() => [], new Map([["m2", 30002]]));
    await consultarParaVoce(perguntaDe(ESTANTE, ["manga", "serie"], 1), f);
    // sementes da rodada 1: Berserk e Dark (Frieren girou para o fim)
    expect(f.idsPedidos).toEqual([["m1", "m4"]]);
    f.idsPedidos.length = 0;
    await consultarParaVoce(perguntaDe(ESTANTE, ["manga", "serie"], 0), f);
    expect(f.idsPedidos).toEqual([["m2", "m1"]]);
    expect(f.pedidos).toContainEqual({ fonte: "parecidas", alvo: 30002, tipo: "manga", pagina: 1 });
    expect(f.pedidos).toContainEqual({
      fonte: "anilist",
      alvo: "Fantasy",
      tipo: "manga",
      pagina: 1,
    });
    expect(f.pedidos).toContainEqual({ fonte: "tmdb", alvo: 10765, tipo: "serie", pagina: 1 });
  });

  it("a série bem avaliada não vira pergunta de semente (o AniList não a cobre)", async () => {
    const f = fontes(() => [], new Map([["m4", 999]]));
    await consultarParaVoce(
      { sementes: sementesParaVoce([ESTANTE[3] as ObraDoGosto]), combinacoes: [], rodada: 0 },
      f
    );
    expect(f.pedidos).toEqual([]);
  });

  it("semente primeiro, e o item leva a frase e o tipo da pergunta", async () => {
    const f = fontes(
      (p) => (p.fonte === "parecidas" ? [sug("p1")] : [sug(`${p.fonte}-${p.tipo}`)]),
      new Map([["m2", 1]])
    );
    const r = await consultarParaVoce(perguntaDe(ESTANTE, ["manga"]), f);
    expect(r.erro).toBe(false);
    expect(r.listas[0]?.[0]).toMatchObject({
      sug: { id: "p1" },
      motivo: "Porque você gostou de Frieren",
      tipo: "manga",
      base: "semente",
    });
    expect(r.listas[1]?.[0]).toMatchObject({
      motivo: "Porque você avaliou bem obras de Fantasia",
      genero: "Fantasia",
      tipo: "manga",
      base: "notas",
    });
  });

  it("uma consulta que cai não leva as outras, e com lista de pé não há erro", async () => {
    const f = fontes(
      (p) => {
        if (p.fonte === "parecidas") throw new Error("404 do id velho");
        return [sug("g1")];
      },
      new Map([["m2", 1]])
    );
    const r = await consultarParaVoce(perguntaDe(ESTANTE, ["manga"]), f);
    expect(r.listas.flat().map((i) => i.sug.id)).toEqual(["g1"]);
    expect(r.erro).toBe(false);
  });

  it("tudo caiu: aí sim é erro", async () => {
    const f = fontes(() => {
      throw new Error("sem rede");
    });
    const r = await consultarParaVoce(perguntaDe(ESTANTE, ["manga"]), f);
    expect(r.erro).toBe(true);
  });

  it("o vínculo das sementes que estoura derruba só a família dela", async () => {
    const f = fontes(
      () => [],
      () => {
        throw new Error("banco");
      }
    );
    const r = await consultarParaVoce(perguntaDe(ESTANTE, ["manga"]), f);
    // vazio sem queda das outras: a família da semente caiu, as de gênero não
    expect(r.erro).toBe(true);
    const comGenero = fontes(
      () => [sug("g")],
      () => {
        throw new Error("banco");
      }
    );
    expect((await consultarParaVoce(perguntaDe(ESTANTE, ["manga"]), comGenero)).erro).toBe(false);
  });

  it("sem semente e sem pergunta, nada sai daqui", async () => {
    const f = fontes();
    const r = await consultarParaVoce({ sementes: [], combinacoes: [], rodada: 0 }, f);
    expect(r).toEqual({ listas: [], erro: false, espera: 0 });
    expect(f.idsPedidos).toEqual([]);
  });
});

describe("o estado da seção", () => {
  const usar = (props: Partial<Parameters<typeof useParaVoce>[0]> & { fontes: FontesDoParaVoce }) =>
    renderHook((p: Parameters<typeof useParaVoce>[0]) => useParaVoce(p), {
      initialProps: {
        obras: ESTANTE,
        escolhidos: [],
        dispensadas: [],
        filtroTipo: null,
        esperandoEstante: false,
        ...props,
      },
    });

  it("estante a caminho não pergunta nada", async () => {
    const f = fontes(() => [sug("x")]);
    const { result } = usar({ fontes: f, esperandoEstante: true });
    await act(async () => {});
    expect(result.current.podeRecomendar).toBe(false);
    expect(f.pedidos).toEqual([]);
  });

  it("sem gosto nenhum, não pode recomendar; com gênero escolhido, pergunta em mangá", async () => {
    const f = fontes(() => [sug("x", "Fullmetal")]);
    const vazia = usar({ fontes: f, obras: [] });
    await act(async () => {});
    expect(vazia.result.current.podeRecomendar).toBe(false);
    const escolhida = usar({ fontes: f, obras: [], escolhidos: ["Terror"] });
    await waitFor(() => expect(escolhida.result.current.itens).toHaveLength(1));
    expect(escolhida.result.current.tipos).toEqual(["manga"]);
    expect(f.pedidos).toContainEqual({
      fonte: "anilist",
      alvo: "Horror",
      tipo: "manga",
      pagina: 1,
    });
  });

  it("o que está na estante e o dispensado saem; Trocar pede a página seguinte", async () => {
    const f = fontes((p) =>
      p.fonte === "anilist" ? [sug("1", "Berserk"), sug("2", "Claymore"), sug("3", "Vagabond")] : []
    );
    const { result, rerender } = usar({ fontes: f, dispensadas: ["3"] });
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(result.current.itens.map((i) => i.sug.titulo)).toEqual(["Claymore"]);
    act(() => result.current.trocar());
    await waitFor(() => expect(f.pedidos.some((p) => p.pagina === 2)).toBe(true));
    // dispensar tudo: vazio, que não é erro
    rerender({
      obras: ESTANTE,
      escolhidos: [],
      dispensadas: ["2", "3"],
      filtroTipo: null,
      esperandoEstante: false,
      fontes: f,
    });
    await waitFor(() => expect(result.current.vazio).toBe(true));
    expect(result.current.erro).toBe(false);
  });

  it("reler a estante com o mesmo conteúdo não refaz as perguntas", async () => {
    const f = fontes(() => [sug("x", "Claymore")]);
    const { result, rerender } = usar({ fontes: f });
    await waitFor(() => expect(result.current.carregando).toBe(false));
    const antes = f.pedidos.length;
    rerender({
      obras: ESTANTE.map((o) => ({ ...o })),
      escolhidos: [],
      dispensadas: [],
      filtroTipo: null,
      esperandoEstante: false,
      fontes: f,
    });
    await act(async () => {});
    expect(f.pedidos.length).toBe(antes);
  });

  it("o filtro mostra só o tipo; o tipo que não existe mais é ignorado", async () => {
    const f = fontes((p) => [sug(`${p.tipo}-${p.fonte}`, `${p.tipo} ${p.fonte}`)]);
    const { result, rerender } = usar({ fontes: f, filtroTipo: "serie" });
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(result.current.tipos).toEqual(["manga", "serie"]);
    expect(new Set(result.current.itens.map((i) => i.tipo))).toEqual(new Set(["serie"]));
    rerender({
      obras: ESTANTE,
      escolhidos: [],
      dispensadas: [],
      filtroTipo: "filme",
      esperandoEstante: false,
      fontes: f,
    });
    expect(new Set(result.current.itens.map((i) => i.tipo))).toEqual(new Set(["manga", "serie"]));
  });

  it("tudo caiu: erro; Tentar de novo refaz", async () => {
    let falhar = true;
    const f = fontes(() => {
      if (falhar) throw new Error("sem rede");
      return [sug("x", "Claymore")];
    });
    const { result } = usar({ fontes: f });
    await waitFor(() => expect(result.current.erro).toBe(true));
    expect(result.current.vazio).toBe(false);
    falhar = false;
    act(() => result.current.trocar());
    await waitFor(() => expect(result.current.itens).toHaveLength(1));
    expect(result.current.erro).toBe(false);
  });

  it("um tipo sem gênero que a fonte entenda e sem semente não perguntou", async () => {
    const obras = [
      obra("b1", "Mob", "manga", null, ["Sobrenatural"]),
      obra("b2", "JJK", "manga", null, ["Sobrenatural"]),
      obra("b3", "Uma série", "serie", null, []),
    ];
    const f = fontes(() => [sug("x", "Algo")]);
    const { result } = usar({ fontes: f, obras });
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(result.current.tiposSemPergunta).toEqual(["serie"]);
  });

  it("a pausa do AniList chega à tela", async () => {
    const f = { ...fontes(() => []), espera: () => 42 };
    const { result } = usar({ fontes: f });
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(result.current.vazio).toBe(true);
    expect(result.current.espera).toBe(42);
  });
});
