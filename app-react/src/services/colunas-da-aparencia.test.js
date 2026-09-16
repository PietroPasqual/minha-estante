import { describe, it, expect, vi, beforeEach } from "vitest";

// ---------- o que a aba Social pede, e o que ela NÃO pede ----------
// O `nomesDe` roda para dezenas de pessoas de uma vez: os autores de uma
// página do feed, a lista de amigos, o ranking. Duas colunas a mais ali
// são duas colunas vezes trinta pessoas, a cada abertura da aba, no
// celular — e a vitrine de destaques não é desenhada em nenhuma dessas
// telas.
//
// É o mesmo cuidado do `colunas-amigo.test.js`, do outro lado: lá o que
// não pode descer é a anotação privada; aqui é o que não vai ser usado.

const chamadas = [];

const criarSb = (respostas) => ({
  from: () => ({
    select: (colunas) => {
      chamadas.push(colunas);
      const r = respostas.shift() || { data: [], error: null };
      return {
        in: () => Promise.resolve(r),
        eq: () => ({ maybeSingle: () => Promise.resolve(r) }),
      };
    },
  }),
  rpc: () => Promise.resolve({ data: null, error: { code: "PGRST202", message: "sem função" } }),
});

// Cada teste recarrega o módulo: o recuo de coluna é estado de MÓDULO
// (uma tentativa perdida por sessão, de propósito), e sem isto o
// primeiro teste que derrubasse uma coluna a deixaria derrubada para os
// seguintes.
const carregar = async (respostas = []) => {
  vi.resetModules();
  chamadas.length = 0;
  vi.doMock("../lib/supabase", () => ({ sb: criarSb(respostas) }));
  return import("./socialService");
};

beforeEach(() => vi.resetAllMocks());

describe("o feed pede o selo, e nada além dele", () => {
  it("pede o título e a cor", async () => {
    const { nomesDe } = await carregar();
    await nomesDe(["u1"]);
    const colunas = chamadas[0].split(",").map((c) => c.trim());
    expect(colunas).toContain("titulo");
    expect(colunas).toContain("cor_destaque");
  });

  // ---------- este é o teste que o recurso precisa ter ----------
  // Pôr `destaques` no `PERFIL_BASE` seria o atalho óbvio no dia em que
  // alguém quiser a vitrine em mais uma tela, e nada quebraria — só
  // ficaria mais lento para todo mundo, o tempo todo.
  it("NÃO pede a vitrine de destaques", async () => {
    const { nomesDe } = await carregar();
    await nomesDe(["u1"]);
    expect(chamadas[0]).not.toContain("destaques");
  });

  it("nunca pede `*`", async () => {
    const { nomesDe } = await carregar();
    await nomesDe(["u1"]);
    expect(chamadas[0]).not.toBe("*");
  });
});

// ---------- o app funciona ANTES de o SQL ser rodado ----------
// Pedir coluna que não existe faz o PostgREST recusar a consulta
// INTEIRA. Sem o recuo, a lista de amigos ficaria sem nome nenhum até
// alguém abrir o painel do Supabase.
describe("banco sem a migração", () => {
  const erro42703 = (coluna) => ({
    data: null,
    error: { code: "42703", message: `column perfis.${coluna} does not exist` },
  });

  it("desiste só da coluna que o banco nomeou", async () => {
    const { nomesDe } = await carregar([
      erro42703("cor_destaque"),
      { data: [{ user_id: "u1", display_name: "Ana", estante_visivel: "publico" }], error: null },
    ]);
    const mapa = await nomesDe(["u1"]);

    expect(chamadas[1]).not.toContain("cor_destaque");
    // ---------- e mantém as outras ----------
    // Com um interruptor só, este banco perderia o `estante_visivel`
    // junto — e a estante de todo amigo voltaria a cair no padrão
    // `amigos` sem precisar.
    expect(chamadas[1]).toContain("estante_visivel");
    expect(chamadas[1]).toContain("titulo");
    expect(mapa.u1.estanteVisivel).toBe("publico");
  });

  it("o nome continua chegando, e a cor vira nulo", async () => {
    const { nomesDe } = await carregar([
      erro42703("cor_destaque"),
      { data: [{ user_id: "u1", display_name: "Ana" }], error: null },
    ]);
    const mapa = await nomesDe(["u1"]);
    expect(mapa.u1.nome).toBe("Ana");
    expect(mapa.u1.cor).toBeNull();
    expect(mapa.u1.titulo).toBeNull();
  });

  it("um 42703 sem nome de coluna cai para o mínimo de uma vez", async () => {
    const { nomesDe } = await carregar([
      { data: null, error: { code: "42703", message: "column does not exist" } },
      { data: [{ user_id: "u1", display_name: "Ana" }], error: null },
    ]);
    await nomesDe(["u1"]);
    for (const opcional of ["estante_visivel", "titulo", "cor_destaque"]) {
      expect(chamadas[1]).not.toContain(opcional);
    }
    expect(chamadas[1]).toContain("display_name");
  });

  it("a aparência de uma pessoa vira nulo em vez de estourar", async () => {
    const { aparenciaDe } = await carregar([erro42703("destaques")]);
    expect(await aparenciaDe("u1")).toBeNull();
  });
});

describe("a aparência de uma pessoa", () => {
  it("pede três colunas, e nenhuma é de obra", async () => {
    const { aparenciaDe } = await carregar([
      { data: { titulo: "Maratonista", cor_destaque: "jade", destaques: ["o1"] }, error: null },
    ]);
    const a = await aparenciaDe("u1");
    expect(
      chamadas[0]
        .split(",")
        .map((c) => c.trim())
        .sort()
    ).toEqual(["cor_destaque", "destaques", "titulo"]);
    expect(a).toEqual({ titulo: "Maratonista", cor: "jade", destaques: ["o1"] });
  });

  // A vitrine desce como uuid, e a capa é resolvida contra a estante que
  // a tela já baixou. Pedir nome ou capa daqui seria dado repetido —
  // e, pior, dado de obra fora da função que decide o que é visível.
  it("não pede nome nem capa de obra", async () => {
    const { aparenciaDe } = await carregar([{ data: null, error: null }]);
    await aparenciaDe("u1");
    expect(chamadas[0]).not.toContain("cover_url");
    expect(chamadas[0]).not.toContain("name");
  });

  it("sem id não vai ao banco", async () => {
    const { aparenciaDe } = await carregar();
    expect(await aparenciaDe("")).toBeNull();
    expect(chamadas).toHaveLength(0);
  });
});
