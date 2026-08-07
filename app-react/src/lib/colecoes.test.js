import { describe, it, expect } from "vitest";
import {
  VISIBILIDADES_COLECAO,
  VISIBILIDADE_COLECAO_PADRAO,
  colecoesDe,
  visibilidadeDeColecao,
  colecaoPublicada,
  tokenDaColecao,
  podePublicarColecao,
  colecoesOrfas,
  acaoDaColecao,
} from "./colecoes";
import { TAG_ARQUIVO } from "./arquivo";

const obra = (id, serie = null, tags = []) => ({ id, name: "Obra " + id, serie, tags });
const arquivada = (id, serie) => obra(id, serie, [TAG_ARQUIVO]);
const linha = (nome, visibilidade = "link", share_id = "tok-" + nome) => ({
  nome,
  visibilidade,
  share_id,
});

// Duas obras da mesma coleção: o mínimo que forma uma pasta.
const DUAS = [obra("1", "Berserk"), obra("2", "Berserk")];

describe("quais coleções existem", () => {
  it("duas ou mais da mesma serie formam uma coleção", () => {
    const r = colecoesDe(DUAS);
    expect(r).toHaveLength(1);
    expect(r[0].nome).toBe("Berserk");
    expect(r[0].membros).toHaveLength(2);
  });

  it("obra sozinha na serie não forma coleção", () => {
    expect(colecoesDe([obra("1", "Berserk"), obra("2")])).toEqual([]);
  });

  it("obra sem serie nenhuma não entra", () => {
    expect(colecoesDe([obra("1"), obra("2")])).toEqual([]);
  });

  // O limiar é de obras ATIVAS: com a arquivada contando, o app
  // ofereceria publicar uma coleção cujo link não mostra nada.
  it("arquivada não conta para o mínimo de duas", () => {
    expect(colecoesDe([obra("1", "Berserk"), arquivada("2", "Berserk")])).toEqual([]);
  });

  it("coleção só de arquivadas não existe", () => {
    expect(colecoesDe([arquivada("1", "Berserk"), arquivada("2", "Berserk")])).toEqual([]);
  });

  it("a arquivada some da coleção que continua existindo", () => {
    const r = colecoesDe([obra("1", "B"), obra("2", "B"), arquivada("3", "B")]);
    expect(r).toHaveLength(1);
    expect(r[0].membros.map((m) => m.id)).toEqual(["1", "2"]);
  });

  it("coleções diferentes não se misturam", () => {
    const r = colecoesDe([obra("1", "A"), obra("2", "A"), obra("3", "B"), obra("4", "B")]);
    expect(r.map((c) => c.nome)).toEqual(["A", "B"]);
  });

  // Se o agrupamento distingue caixa e este arquivo não distinguisse,
  // publicar uma publicaria a outra.
  it("nomes que só diferem na caixa são coleções separadas", () => {
    const r = colecoesDe([
      obra("1", "Berserk"),
      obra("2", "Berserk"),
      obra("3", "berserk"),
      obra("4", "berserk"),
    ]);
    expect(r.map((c) => c.nome)).toEqual(["Berserk", "berserk"]);
  });

  it("lista vazia ou ausente não quebra", () => {
    expect(colecoesDe([])).toEqual([]);
    expect(colecoesDe(null)).toEqual([]);
  });
});

describe("a visibilidade que veio do banco", () => {
  it("lê o valor da linha", () => {
    expect(visibilidadeDeColecao([linha("Berserk", "link")], "Berserk")).toBe("link");
    expect(visibilidadeDeColecao([linha("Berserk", "privada")], "Berserk")).toBe("privada");
  });

  it("sem linha é privada", () => {
    expect(visibilidadeDeColecao([], "Berserk")).toBe(VISIBILIDADE_COLECAO_PADRAO);
    expect(VISIBILIDADE_COLECAO_PADRAO).toBe("privada");
  });

  // Quem não rodou o SQL, ou está offline, recebe `linhas` nulo. Nada
  // pode ficar publicado por causa disso.
  it("linhas ausentes ou lixo caem em privada", () => {
    expect(visibilidadeDeColecao(null, "Berserk")).toBe("privada");
    expect(visibilidadeDeColecao(undefined, "Berserk")).toBe("privada");
    expect(visibilidadeDeColecao([null, undefined], "Berserk")).toBe("privada");
    expect(visibilidadeDeColecao([linha("Berserk", "publico")], "Berserk")).toBe("privada");
    expect(visibilidadeDeColecao([linha("Berserk", "amigos")], "Berserk")).toBe("privada");
  });

  it("a linha de outra coleção não vale por esta", () => {
    expect(visibilidadeDeColecao([linha("Miura", "link")], "Berserk")).toBe("privada");
  });

  it("o nome é comparado exato, sem trim nem caixa", () => {
    const linhas = [linha("Berserk", "link")];
    expect(colecaoPublicada(linhas, "berserk")).toBe(false);
    expect(colecaoPublicada(linhas, "Berserk ")).toBe(false);
    expect(colecaoPublicada(linhas, "Berserk")).toBe(true);
  });

  it("só dois estados são aceitos", () => {
    expect(VISIBILIDADES_COLECAO).toEqual(["privada", "link"]);
  });
});

describe("o token do link", () => {
  it("sai para a coleção publicada", () => {
    expect(tokenDaColecao([linha("Berserk", "link", "abc")], "Berserk")).toBe("abc");
  });

  // Entregar o token de uma privada é entregar um endereço que o
  // servidor recusa — e alguém copia e manda mesmo assim.
  it("não sai para a coleção privada, mesmo com token na linha", () => {
    expect(tokenDaColecao([linha("Berserk", "privada", "abc")], "Berserk")).toBe(null);
  });

  it("sem linha não há token", () => {
    expect(tokenDaColecao([], "Berserk")).toBe(null);
    expect(tokenDaColecao(null, "Berserk")).toBe(null);
  });

  it("linha publicada sem token devolve nulo em vez de undefined", () => {
    expect(tokenDaColecao([{ nome: "B", visibilidade: "link" }], "B")).toBe(null);
  });
});

describe("dá para publicar?", () => {
  it("coleção de duas ativas, sim", () => {
    expect(podePublicarColecao(DUAS, "Berserk")).toBe(true);
  });

  it("obra sozinha, não", () => {
    expect(podePublicarColecao([obra("1", "Berserk")], "Berserk")).toBe(false);
  });

  it("nome que não é coleção nenhuma, não", () => {
    expect(podePublicarColecao(DUAS, "Miura")).toBe(false);
  });

  it("coleção só de arquivadas, não", () => {
    expect(podePublicarColecao([arquivada("1", "B"), arquivada("2", "B")], "B")).toBe(false);
  });
});

describe("coleções publicadas que não existem mais", () => {
  it("a pasta renomeada deixa a linha velha órfã", () => {
    const depois = [obra("1", "Berserk (Miura)"), obra("2", "Berserk (Miura)")];
    expect(colecoesOrfas(depois, [linha("Berserk")])).toEqual(["Berserk"]);
  });

  it("encolher para uma obra deixa órfã", () => {
    expect(colecoesOrfas([obra("1", "Berserk")], [linha("Berserk")])).toEqual(["Berserk"]);
  });

  it("arquivar até sobrar uma deixa órfã", () => {
    const obras = [obra("1", "Berserk"), arquivada("2", "Berserk")];
    expect(colecoesOrfas(obras, [linha("Berserk")])).toEqual(["Berserk"]);
  });

  it("coleção viva não é órfã", () => {
    expect(colecoesOrfas(DUAS, [linha("Berserk")])).toEqual([]);
  });

  // Só o que está publicado interessa: uma linha privada apontando para
  // nome que não existe não prende ninguém em estado nenhum.
  it("linha privada sem coleção não conta como órfã", () => {
    expect(colecoesOrfas([], [linha("Berserk", "privada")])).toEqual([]);
  });

  it("sem linhas não há órfãs", () => {
    expect(colecoesOrfas(DUAS, [])).toEqual([]);
    expect(colecoesOrfas(DUAS, null)).toEqual([]);
  });

  it("acha mais de uma", () => {
    const linhas = [linha("A"), linha("B"), linha("C", "privada")];
    expect(colecoesOrfas([], linhas)).toEqual(["A", "B"]);
  });
});

describe("o que o controle oferece", () => {
  it("coleção publicável e privada oferece publicar", () => {
    expect(acaoDaColecao(DUAS, [], "Berserk")).toEqual({
      acao: "publicar",
      rotulo: "Publicar",
      titulo: "Criar um link só de leitura desta lista",
    });
  });

  it("coleção publicada oferece despublicar", () => {
    const r = acaoDaColecao(DUAS, [linha("Berserk")], "Berserk");
    expect(r.acao).toBe("despublicar");
    expect(r.rotulo).toBe("Publicada");
  });

  // Sem isto, encolher uma coleção publicada a deixaria publicada para
  // sempre: some a pasta, some o controle, e não há onde desligar.
  it("coleção publicada que encolheu continua oferecendo despublicar", () => {
    const r = acaoDaColecao([obra("1", "Berserk")], [linha("Berserk")], "Berserk");
    expect(r).not.toBe(null);
    expect(r.acao).toBe("despublicar");
  });

  it("coleção que não dá para publicar e não está publicada não oferece nada", () => {
    expect(acaoDaColecao([obra("1", "Berserk")], [], "Berserk")).toBe(null);
    expect(acaoDaColecao([], [], "Berserk")).toBe(null);
  });

  it("linhas ausentes não impedem publicar o que é publicável", () => {
    expect(acaoDaColecao(DUAS, null, "Berserk").acao).toBe("publicar");
  });
});
