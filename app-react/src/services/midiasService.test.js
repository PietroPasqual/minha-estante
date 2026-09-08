import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn(async () => ({ data: "uuid-1", error: null })) }));
// A leitura da ficha é a única consulta de TABELA deste service (o resto
// é RPC), e a cadeia é sempre a mesma: `from → select → eq → maybeSingle`.
// O dublê devolve `maybeSingle` como uma função que os testes trocam.
const { maybeSingle, naLista, from } = vi.hoisted(() => {
  const maybeSingle = vi.fn(async () => ({ data: null, error: null }));
  // `in` é a consulta em LOTE dos ids externos: ela não termina em
  // `maybeSingle`, termina na própria promessa.
  const naLista = vi.fn(async () => ({ data: [], error: null }));
  const cadeia = {
    select: () => cadeia,
    eq: () => cadeia,
    in: (...a) => naLista(...a),
    maybeSingle: (...a) => maybeSingle(...a),
  };
  return { maybeSingle, naLista, from: vi.fn(() => cadeia) };
});
vi.mock("../lib/supabase", () => ({ sb: { rpc, from } }));

const { offline } = vi.hoisted(() => ({ offline: vi.fn(() => false) }));
vi.mock("../lib/fila", () => ({ estaOffline: (...a) => offline(...a) }));

import { vincular, buscarMidia, idsDoAniList, esquecerMidias } from "./midiasService";

const sug = (extra = {}) => ({
  id: "1",
  titulo: "Chainsaw Man",
  total: 97,
  capa: "capa.jpg",
  ano: 2018,
  sinopse: "Denji quer uma vida simples.",
  generos: ["Action"],
  altTitles: [],
  adulto: false,
  ids: { anilist: "105778" },
  ...extra,
});

beforeEach(() => {
  esquecerMidias();
  from.mockClear();
  maybeSingle.mockReset();
  maybeSingle.mockResolvedValue({ data: null, error: null });
  rpc.mockClear();
  rpc.mockResolvedValue({ data: "uuid-1", error: null });
  offline.mockReturnValue(false);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("vincular: o caminho feliz", () => {
  it("devolve o uuid da linha do catálogo", async () => {
    expect(await vincular(sug(), "manga")).toBe("uuid-1");
  });

  it("chama a função com os parâmetros nomeados", async () => {
    await vincular(sug(), "anime");
    const [nome, params] = rpc.mock.calls[0];
    expect(nome).toBe("vincular_midia");
    expect(params.p_ids).toEqual({ anilist: "105778" });
    expect(params.p_tipo).toBe("anime");
    expect(params.p_titulo).toBe("Chainsaw Man");
  });
});

// A regra que manda no arquivo: nada aqui pode impedir alguém de
// salvar uma obra. Vínculo é enfeite; a estante funciona sem ele.
describe("toda falha vira null, e ninguém fica sem salvar", () => {
  it("sugestão sem id externo nem chega a virar requisição", async () => {
    expect(await vincular(sug({ ids: {} }))).toBe(null);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("offline nem tenta — seria esperar 8s para falhar igual", async () => {
    offline.mockReturnValue(true);
    expect(await vincular(sug())).toBe(null);
    expect(rpc).not.toHaveBeenCalled();
  });

  // O caso mais provável no dia a dia: o supabase/midias.sql ainda não
  // foi rodado no painel, então a função não existe.
  it("função inexistente no banco devolve null, sem estourar", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { message: "function public.vincular_midia does not exist" },
    });
    expect(await vincular(sug())).toBe(null);
  });

  it("erro de rede devolve null, sem estourar", async () => {
    rpc.mockRejectedValue(new Error("Failed to fetch"));
    expect(await vincular(sug())).toBe(null);
  });

  it("resposta sem dado nenhum devolve null", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    expect(await vincular(sug())).toBe(null);
  });

  it("nunca lança — nem com sugestão estragada", async () => {
    await expect(vincular(null)).resolves.toBe(null);
    await expect(vincular(undefined)).resolves.toBe(null);
    await expect(vincular({})).resolves.toBe(null);
  });
});

describe("requisição pendurada não segura o formulário", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("desiste depois de 8 segundos", async () => {
    rpc.mockReturnValue(new Promise(() => {})); // nunca resolve
    const p = vincular(sug());
    await vi.advanceTimersByTimeAsync(8000);
    expect(await p).toBe(null);
  });

  it("resposta que chega antes do limite continua valendo", async () => {
    rpc.mockReturnValue(
      new Promise((r) => setTimeout(() => r({ data: "uuid-2", error: null }), 3000))
    );
    const p = vincular(sug());
    await vi.advanceTimersByTimeAsync(3000);
    expect(await p).toBe("uuid-2");
  });
});

// ---------- a leitura que a ficha da descoberta faz ----------
// Ao contrário do `vincular`, esta função ERRA quando a consulta falha: a
// ficha precisa separar "o catálogo não tem esta obra" de "não deu para
// perguntar", porque só a segunda tem o que tentar de novo.
describe("buscarMidia", () => {
  const LINHA = { id: "m1", titulo: "Berserk", sinopse: "…", generos: ["Action"] };

  it("devolve a linha do catálogo", async () => {
    maybeSingle.mockResolvedValue({ data: LINHA, error: null });
    expect(await buscarMidia("m1")).toEqual(LINHA);
    expect(from).toHaveBeenCalledWith("midias");
  });

  // `maybeSingle` e não `single`: id que não está na tabela é resposta
  // legítima, e com `single` o PostgREST devolveria erro — a ficha diria
  // "falhou" para uma obra que apenas não tem linha.
  it("id sem linha devolve null, e não erro", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    expect(await buscarMidia("m9")).toBe(null);
  });

  it("erro do banco sobe, para a tela poder oferecer nova tentativa", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: { message: "caiu" } });
    await expect(buscarMidia("m1")).rejects.toBeTruthy();
  });

  it("sem id, nem consulta", async () => {
    expect(await buscarMidia(null)).toBe(null);
    expect(from).not.toHaveBeenCalled();
  });

  // ---------- reabrir a mesma ficha não custa outra consulta ----------
  // As duas listas repetem obras, e voltar para uma ficha é comum.
  it("guarda a resposta e não pergunta duas vezes", async () => {
    maybeSingle.mockResolvedValue({ data: LINHA, error: null });
    await buscarMidia("m1");
    await buscarMidia("m1");
    expect(maybeSingle).toHaveBeenCalledTimes(1);
  });

  it("guarda também a ausência de linha", async () => {
    await buscarMidia("m9");
    await buscarMidia("m9");
    expect(maybeSingle).toHaveBeenCalledTimes(1);
  });

  // Falha NÃO entra no cache: senão o "Tentar novamente" devolveria a
  // mesma falha sem tocar na rede.
  it("depois de uma falha, tenta de novo", async () => {
    maybeSingle.mockResolvedValueOnce({ data: null, error: { message: "caiu" } });
    maybeSingle.mockResolvedValueOnce({ data: LINHA, error: null });

    await expect(buscarMidia("m1")).rejects.toBeTruthy();
    expect(await buscarMidia("m1")).toEqual(LINHA);
    expect(maybeSingle).toHaveBeenCalledTimes(2);
  });

  // Duas fichas abertas antes de a primeira resposta chegar são uma
  // consulta só.
  it("chamadas simultâneas dividem a mesma consulta", async () => {
    let soltar;
    maybeSingle.mockImplementation(
      () => new Promise((r) => (soltar = () => r({ data: LINHA, error: null })))
    );
    const a = buscarMidia("m1");
    const b = buscarMidia("m1");
    soltar();

    expect(await a).toEqual(LINHA);
    expect(await b).toEqual(LINHA);
    expect(maybeSingle).toHaveBeenCalledTimes(1);
  });

  // Cada id tem a sua entrada — o cache não pode servir a obra errada.
  it("ids diferentes não se misturam", async () => {
    maybeSingle.mockResolvedValueOnce({ data: LINHA, error: null });
    maybeSingle.mockResolvedValueOnce({ data: { id: "m2", titulo: "Outra" }, error: null });

    expect((await buscarMidia("m1")).titulo).toBe("Berserk");
    expect((await buscarMidia("m2")).titulo).toBe("Outra");
  });
});

// ---------- o id que a recomendação por semente precisa ----------
// "Quem gostou de Berserk também gostou de..." só pode ser perguntado ao
// AniList com o id DELE, que mora no `ids_externos` da linha do catálogo.
describe("ids do AniList em lote", () => {
  beforeEach(() => naLista.mockReset());

  it("uma consulta só para todas as sementes", async () => {
    naLista.mockResolvedValue({
      data: [
        { id: "m1", ids_externos: { anilist: "30002" } },
        { id: "m2", ids_externos: { anilist: "1" } },
      ],
      error: null,
    });

    const mapa = await idsDoAniList(["m1", "m2"]);

    expect(naLista).toHaveBeenCalledTimes(1);
    expect(naLista.mock.calls[0][1]).toEqual(["m1", "m2"]);
    // O jsonb guarda TEXTO, e o AniList pede Int: a conversão é aqui.
    expect(mapa.get("m1")).toBe(30002);
    expect(mapa.get("m2")).toBe(1);
  });

  it("id repetido vira um só, e vazio nem consulta", async () => {
    naLista.mockResolvedValue({ data: [], error: null });
    await idsDoAniList(["m1", "m1", null]);
    expect(naLista.mock.calls[0][1]).toEqual(["m1"]);

    naLista.mockClear();
    expect(await idsDoAniList([])).toEqual(new Map());
    expect(await idsDoAniList(undefined)).toEqual(new Map());
    expect(naLista).not.toHaveBeenCalled();
  });

  // Obra sem vínculo com o AniList (só TMDB, ou nenhum) simplesmente não
  // entra: não é falha, é a maior parte do catálogo.
  it("linha sem id do AniList não entra no mapa", async () => {
    naLista.mockResolvedValue({
      data: [
        { id: "m1", ids_externos: { tmdb: "1396" } },
        { id: "m2", ids_externos: null },
        { id: "m3", ids_externos: { anilist: "não é número" } },
      ],
      error: null,
    });
    expect(await idsDoAniList(["m1", "m2", "m3"])).toEqual(new Map());
  });

  // A recomendação cai para o caminho por gênero, que não depende de
  // vínculo nenhum — e isso é melhor que a seção inteira falhar.
  it("falha do banco devolve mapa vazio, sem estourar", async () => {
    naLista.mockResolvedValue({ data: null, error: { message: "caiu" } });
    expect(await idsDoAniList(["m1"])).toEqual(new Map());
  });
});
