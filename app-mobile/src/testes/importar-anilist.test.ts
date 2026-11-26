import { porteiroAniList, type Ambiente } from "@/recursos/catalogo/buscar";
import { erroDoAniList, lerListaDoAniList } from "@/recursos/importar/anilist";

// ---------- ler a lista do AniList (ADR 0035) ----------
const resposta = (corpo: unknown, status = 200, cabecalhos: Record<string, string> = {}) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k: string) => cabecalhos[k] ?? null },
    json: async () => corpo,
  }) as unknown as Response;

type Ida = { variables: { u: string; t: string } };

function ambiente(responder: (ida: Ida) => Response | Promise<Response>) {
  const idas: Ida[] = [];
  const amb: Ambiente = {
    agora: () => 1_000_000,
    invocar: async () => ({ data: null, error: null }),
    buscar: (async (_url: string, opcoes: RequestInit = {}) => {
      const ida = JSON.parse(String(opcoes.body)) as Ida;
      idas.push(ida);
      return responder(ida);
    }) as unknown as typeof fetch,
  };
  return { amb, idas };
}

const lista = (...entries: unknown[]) =>
  resposta({ data: { MediaListCollection: { lists: [{ entries }, { entries: [] }] } } });

const entrada = (id: number, titulo: string, type = "MANGA") => ({
  status: "CURRENT",
  progress: 3,
  media: { id, type, title: { english: titulo } },
});

beforeEach(() => porteiroAniList.liberar());

describe("ler a lista do AniList", () => {
  it("mangá e anime juntos, pelo @ sem a arroba", async () => {
    const { amb, idas } = ambiente((ida) =>
      ida.variables.t === "MANGA" ? lista(entrada(1, "Berserk")) : lista(entrada(2, "Mob", "ANIME"))
    );
    const r = await lerListaDoAniList("  @fulano ", amb);
    expect(r.map((e) => [e.titulo, e.tipo])).toEqual([
      ["Berserk", "manga"],
      ["Mob", "anime"],
    ]);
    expect(idas.map((i) => i.variables)).toEqual([
      { u: "fulano", t: "MANGA" },
      { u: "fulano", t: "ANIME" },
    ]);
  });

  it("uma coleção que falha não leva a outra", async () => {
    const { amb } = ambiente((ida) =>
      ida.variables.t === "MANGA" ? resposta({}, 500) : lista(entrada(2, "Mob", "ANIME"))
    );
    expect((await lerListaDoAniList("fulano", amb)).map((e) => e.titulo)).toEqual(["Mob"]);
  });

  it("as duas falham: a frase da primeira", async () => {
    const { amb } = ambiente(() =>
      resposta({ errors: [{ message: "User not found" }], data: null }, 404)
    );
    await expect(lerListaDoAniList("ninguem", amb)).rejects.toThrow(
      "Esse usuário não existe no AniList. Confira o @."
    );
  });

  it("lista privada, servidor fora e rede caída têm cada um a sua frase", async () => {
    await expect(
      lerListaDoAniList(
        "x",
        ambiente(() => resposta({ errors: [{ message: "Private User" }] }, 404)).amb
      )
    ).rejects.toThrow("A lista desse usuário está privada no AniList.");
    await expect(lerListaDoAniList("x", ambiente(() => resposta({}, 500)).amb)).rejects.toThrow(
      "O AniList não respondeu. Tente de novo daqui a pouco."
    );
    await expect(
      lerListaDoAniList(
        "x",
        ambiente(() => {
          throw new Error("sem rede");
        }).amb
      )
    ).rejects.toThrow("Não consegui falar com o AniList.");
  });

  it("o 429 barra o porteiro, e a segunda tentativa nem sai", async () => {
    const { amb, idas } = ambiente(() => resposta({}, 429, { "Retry-After": "40" }));
    await expect(lerListaDoAniList("x", amb)).rejects.toThrow("O AniList pediu uma pausa.");
    const antes = idas.length;
    await expect(lerListaDoAniList("x", amb)).rejects.toThrow("O AniList pediu uma pausa.");
    expect(idas.length).toBe(antes);
  });

  it("sem @, sem pergunta; lista vazia é dita", async () => {
    const { amb, idas } = ambiente(() => lista());
    await expect(lerListaDoAniList(" @ ", amb)).rejects.toThrow("Escreva o @ da conta no AniList.");
    expect(idas).toHaveLength(0);
    await expect(lerListaDoAniList("vazio", amb)).rejects.toThrow(
      "Não há obras nessa lista do AniList."
    );
  });

  it("resposta que não é JSON é 'não respondeu'", async () => {
    const quebrada = {
      ok: false,
      status: 502,
      headers: { get: () => null },
      json: async () => {
        throw new Error("html");
      },
    } as unknown as Response;
    await expect(lerListaDoAniList("x", ambiente(() => quebrada).amb)).rejects.toThrow(
      "O AniList não respondeu."
    );
  });

  it("erro sem mensagem conhecida", () => {
    expect(erroDoAniList([{ message: "Internal" }])).toBe(
      "O AniList não respondeu como esperado. Tente de novo daqui a pouco."
    );
    expect(erroDoAniList(null)).toBe(
      "O AniList não respondeu como esperado. Tente de novo daqui a pouco."
    );
  });
});
