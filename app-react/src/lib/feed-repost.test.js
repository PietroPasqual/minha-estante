import { describe, it, expect } from "vitest";
import {
  agruparFeed,
  fraseDoFeed,
  eventoDeRepost,
  podePublicar,
  temMais,
  cursorDe,
  TIPOS_PADRAO,
} from "./feed";

let n = 0;
const ev = (p = {}) => ({
  id: `e${++n}`,
  user_id: "u1",
  tipo: "adicionou",
  obra_id: "o1",
  obras: { id: "o1", name: "Berserk", tipo: "manga", cover_url: null },
  dados: {},
  created_at: "2026-08-06T12:00:00.000Z",
  ...p,
});

const original = () => ({
  id: "orig1",
  user_id: "u2",
  tipo: "postou",
  obra_id: null,
  obras: null,
  dados: { legenda: "Chorei com esse volume." },
  created_at: "2026-08-05T12:00:00.000Z",
});

// Como o banco devolve um `repostou`: sem obra própria, com `repost_de`
// e o original embutido pelo join (ou `null`, se a RLS esconder).
const repost = (p = {}) =>
  ev({
    tipo: "repostou",
    obra_id: null,
    obras: null,
    repost_de: "orig1",
    original: original(),
    dados: {},
    ...p,
  });

describe("o evento de repostar", () => {
  it("nasce sem obra, apontando para o original", () => {
    expect(eventoDeRepost("orig1")).toEqual([
      { tipo: "repostou", obra_id: null, repost_de: "orig1", dados: {} },
    ]);
  });

  it("com legenda, é o repost 'citando'", () => {
    expect(eventoDeRepost("orig1", "  olha só  ")).toEqual([
      { tipo: "repostou", obra_id: null, repost_de: "orig1", dados: { legenda: "olha só" } },
    ]);
  });

  it("legenda só de espaço conta como repost simples", () => {
    expect(eventoDeRepost("orig1", "   ")[0].dados).toEqual({});
  });

  it("sem o id do original, não nasce evento nenhum", () => {
    expect(eventoDeRepost(null)).toEqual([]);
    expect(eventoDeRepost(undefined)).toEqual([]);
    expect(eventoDeRepost("")).toEqual([]);
  });

  // Repostar é ato de botão, como o `postou` — não uma mudança
  // automática de obra, então não está no padrão de opt-in.
  it("não está no padrão: é opt-in, como todos fora de iniciar/terminar", () => {
    expect(TIPOS_PADRAO).not.toContain("repostou");
  });
});

describe("repostar nunca passa pelo interruptor", () => {
  it("publica mesmo com a preferência toda desligada", () => {
    expect(podePublicar("repostou", [])).toBe(true);
    expect(podePublicar("repostou", null)).toBe(true);
    expect(podePublicar("repostou", ["iniciou"])).toBe(true);
  });
});

describe("a frase do repostou", () => {
  it("é só 'repostou', sem obra — o conteúdo é o original", () => {
    const [l] = agruparFeed([repost()]);
    expect(fraseDoFeed(l, {})).toEqual({ acao: "repostou", comObra: false });
  });
});

// O mesmo problema do `obraVisivel`, um andar acima: `repost_de`
// aponta para OUTRO evento, e a RLS dele pode escondê-lo.
describe("o original que a RLS escondeu", () => {
  it("repost cujo original sumiu não vira linha", () => {
    expect(agruparFeed([repost({ original: null })])).toEqual([]);
  });

  it("repost com original visível passa, como sempre", () => {
    const linhas = agruparFeed([repost()]);
    expect(linhas).toHaveLength(1);
    expect(linhas[0].tipo).toBe("repostou");
  });

  it("na mesma página, some só o escondido", () => {
    const linhas = agruparFeed([repost({ original: null }), repost({ id: "e-visivel" }), ev()]);
    expect(linhas.map((l) => l.tipo)).toEqual(["repostou", "adicionou"]);
  });

  // A regra mora no agrupamento, não na consulta — mesma disciplina do
  // `listou`: o cursor e a contagem de página leem a página CRUA.
  it("o cursor sai da página crua, incluindo o repost escondido", () => {
    const escondido = repost({ original: null, id: "ultimo" });
    const pagina = [ev(), escondido];
    expect(cursorDe(pagina).id).toBe("ultimo");
    expect(agruparFeed(pagina)).toHaveLength(1);
  });

  it("página cheia de reposts escondidos ainda pede a próxima", () => {
    const pagina = Array.from({ length: 20 }, () => repost({ original: null }));
    expect(temMais(pagina, 20)).toBe(true);
    expect(agruparFeed(pagina)).toEqual([]);
  });
});
