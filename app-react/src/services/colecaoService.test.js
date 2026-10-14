import { describe, it, expect, beforeEach, vi } from "vitest";

// ---------- um dublê que GRAVA a cadeia ----------
// O que importa neste serviço não é o retorno: é o FILTRO. Um `delete`
// em `colecoes` sem `eq("user_id", …)` apaga a lista de todo mundo, e um
// `select` sem ele mostra a de todo mundo. O dublê registra cada elo
// para o teste poder cobrar exatamente isso.
const chamadas = [];
const cadeia = (resposta) => {
  const alvo = {
    ...resposta,
    then: undefined,
  };
  const proxy = new Proxy(alvo, {
    get(_, prop) {
      if (prop === "then") {
        // vira "thenable" só no fim, para o `await` funcionar
        return (ok) => ok(resposta);
      }
      return (...args) => {
        chamadas.push([String(prop), ...args]);
        return proxy;
      };
    },
  });
  return proxy;
};

let resposta = { data: null, error: null };
const sb = {
  from: (tabela) => {
    chamadas.push(["from", tabela]);
    return cadeia(resposta);
  },
  rpc: (nome, args) => {
    chamadas.push(["rpc", nome, args]);
    return Promise.resolve(resposta);
  },
};
vi.mock("../lib/supabase", () => ({
  sb: { from: (...a) => sb.from(...a), rpc: (...a) => sb.rpc(...a) },
}));

import {
  apagarEventosDaLista,
  definirVisibilidadeColecao,
  listaPublica,
  listarColecoes,
  garantirPastas,
  pastasEmUso,
  removerColecao,
  tirarObrasDaPasta,
} from "./colecaoService";

const EU = "eu-1";
const filtros = () => chamadas.filter((c) => c[0] === "eq").map((c) => [c[1], c[2]]);

beforeEach(() => {
  chamadas.length = 0;
  resposta = { data: null, error: null };
});

describe("nada vaza para fora da conta", () => {
  it("incorpora pastas sem sobrescrever tokens ou visibilidade", async () => {
    resposta = { data: [{ nome: "A" }], error: null };
    await expect(garantirPastas(EU, ["A", " B "])).resolves.toEqual([{ nome: "A" }]);
    expect(chamadas).toContainEqual([
      "upsert",
      [
        { user_id: EU, nome: "A" },
        { user_id: EU, nome: " B " },
      ],
      { onConflict: "user_id,nome", ignoreDuplicates: true },
    ]);
  });

  it("sem pastas novas não faz uma gravação", async () => {
    await expect(garantirPastas(EU, [])).resolves.toEqual([]);
    expect(chamadas).toEqual([]);
  });
  // A RLS de `colecoes` é de dono, mas o filtro aqui é a segunda porta —
  // e é a única que vale para o `delete`, onde errar apaga dado.
  it("listar filtra pelo dono", async () => {
    resposta = { data: [], error: null };
    await listarColecoes(EU);
    expect(filtros()).toContainEqual(["user_id", EU]);
  });

  it("despublicar mexe só na coleção daquela pessoa", async () => {
    await definirVisibilidadeColecao(EU, "Clássicos", "privada");
    expect(filtros()).toEqual([
      ["user_id", EU],
      ["nome", "Clássicos"],
    ]);
  });

  // O mais perigoso do arquivo: apagar linha, e não só esconder.
  it("remover apaga só a linha daquela pessoa, com aquele nome", async () => {
    await removerColecao(EU, "Clássicos");
    expect(chamadas[0]).toEqual(["from", "colecoes"]);
    expect(
      chamadas.some((c) => c[0] === "delete"),
      "não é delete"
    ).toBe(true);
    expect(filtros()).toEqual([
      ["user_id", EU],
      ["nome", "Clássicos"],
    ]);
  });

  // A resposta decide se uma pasta excluída volta: precisa olhar só as
  // obras daquela pessoa, com o nome exato (aspas e vírgulas incluídas).
  it("conferir as pastas em uso olha só as obras daquela pessoa, nome a nome", async () => {
    resposta = { data: [{ id: "o1" }], error: null };
    expect(await pastasEmUso(EU, ['Clássicos, "anos 90"'])).toEqual(
      new Set(['Clássicos, "anos 90"'])
    );
    expect(chamadas[0]).toEqual(["from", "obras"]);
    expect(filtros()).toEqual([
      ["user_id", EU],
      ["serie", 'Clássicos, "anos 90"'],
    ]);
    chamadas.length = 0;
    resposta = { data: [], error: null };
    expect(await pastasEmUso(EU, ["Vazia"])).toEqual(new Set());
  });

  it("tirar obras da pasta mexe só nas obras daquela pessoa, naquela pasta", async () => {
    resposta = { data: [{ id: "o1" }, { id: "o2" }], error: null };
    expect(await tirarObrasDaPasta(EU, "Clássicos")).toBe(2);
    expect(chamadas[0]).toEqual(["from", "obras"]);
    expect(chamadas.find((c) => c[0] === "update")[1]).toMatchObject({ serie: null });
    expect(filtros()).toEqual([
      ["user_id", EU],
      ["serie", "Clássicos"],
    ]);
  });

  it("apagar os anúncios pega só os `listou` daquela lista", async () => {
    await apagarEventosDaLista(EU, "Clássicos");
    expect(chamadas[0]).toEqual(["from", "atividades"]);
    expect(filtros()).toEqual([
      ["user_id", EU],
      ["tipo", "listou"],
      ["colecao", "Clássicos"],
    ]);
  });
});

describe("republicar devolve o link antigo, e não emite outro", () => {
  // O `share_id` fora do payload é o que faz isso. Mandá-lo emitiria
  // token novo e furaria o endereço que a pessoa já mandou para alguém.
  it("o upsert não escreve `share_id`", async () => {
    await definirVisibilidadeColecao(EU, "Clássicos", "link");
    const upsert = chamadas.find((c) => c[0] === "upsert");
    expect(upsert[1]).toEqual({ user_id: EU, nome: "Clássicos", visibilidade: "link" });
    expect(upsert[1], "o upsert reemitiu o token").not.toHaveProperty("share_id");
    expect(upsert[2]).toEqual({ onConflict: "user_id,nome" });
  });

  // Despublicar é `update`, e não `upsert`: criar linha para registrar
  // "isto está privado" seria guardar o padrão como se fosse escolha.
  it("despublicar não cria linha", async () => {
    await definirVisibilidadeColecao(EU, "Clássicos", "privada");
    expect(
      chamadas.some((c) => c[0] === "upsert"),
      "despublicar virou upsert"
    ).toBe(false);
    expect(chamadas.some((c) => c[0] === "update")).toBe(true);
  });
});

describe("a lista aberta por link", () => {
  it("passa pela função do banco, que é quem protege", async () => {
    resposta = { data: [{ id: 1 }], error: null };
    await expect(listaPublica("tok")).resolves.toEqual([{ id: 1 }]);
    expect(chamadas).toContainEqual(["rpc", "colecao_publica", { share: "tok" }]);
  });

  it("sem resultado devolve lista vazia, e não `null`", async () => {
    resposta = { data: null, error: null };
    await expect(listaPublica("tok")).resolves.toEqual([]);
  });
});

describe("erro do banco não é engolido", () => {
  // O cabeçalho do arquivo diz que tudo aqui falha antes do
  // `listas-publicas.sql`, e que quem chama trata. Isso só funciona se o
  // erro CHEGAR a quem chama.
  it.each([
    ["listarColecoes", () => listarColecoes(EU)],
    ["definirVisibilidadeColecao (link)", () => definirVisibilidadeColecao(EU, "x", "link")],
    ["definirVisibilidadeColecao (privada)", () => definirVisibilidadeColecao(EU, "x", "privada")],
    ["removerColecao", () => removerColecao(EU, "x")],
    ["apagarEventosDaLista", () => apagarEventosDaLista(EU, "x")],
    ["pastasEmUso", () => pastasEmUso(EU, ["x"])],
    ["tirarObrasDaPasta", () => tirarObrasDaPasta(EU, "x")],
    ["listaPublica", () => listaPublica("tok")],
  ])("%s deixa o erro subir", async (_nome, chamar) => {
    resposta = { data: null, error: new Error("42P01") };
    await expect(chamar()).rejects.toThrow("42P01");
  });
});
