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
  opcoesDaColecao,
  colecaoNoLink,
  colecaoNoPerfil,
  ROTULOS_COLECAO,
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

  it("três estados, e nenhum se chama `publica`", () => {
    expect(VISIBILIDADES_COLECAO).toEqual(["privada", "link", "perfil"]);
  });

  // Todo estado tem de ter rótulo, senão a tela desenha um chip em
  // branco — e um estado de privacidade sem nome é pior que nenhum.
  it("todo estado tem rótulo e explicação", () => {
    expect(ROTULOS_COLECAO.map(([v]) => v)).toEqual(VISIBILIDADES_COLECAO);
    for (const [, rotulo, dica] of ROTULOS_COLECAO) {
      expect(rotulo.length).toBeGreaterThan(0);
      expect(dica.length).toBeGreaterThan(0);
    }
  });
});

// ---------- as duas portas não se confundem ----------
// `link` serve quem não tem conta e tem token; `perfil` serve quem tem
// conta e já pode ver a estante. Trocar uma pela outra é publicar para
// um público diferente do que a pessoa escolheu.
describe("estar no link e estar no perfil são coisas diferentes", () => {
  it("cada estado responde só à sua pergunta", () => {
    const noLink = [linha("Berserk", "link")];
    const noPerfil = [linha("Berserk", "perfil")];

    expect(colecaoNoLink(noLink, "Berserk")).toBe(true);
    expect(colecaoNoPerfil(noLink, "Berserk")).toBe(false);

    expect(colecaoNoPerfil(noPerfil, "Berserk")).toBe(true);
    expect(colecaoNoLink(noPerfil, "Berserk")).toBe(false);
  });

  it("`publicada` quer dizer `não privada`, e vale para os dois", () => {
    expect(colecaoPublicada([linha("B", "link")], "B")).toBe(true);
    expect(colecaoPublicada([linha("B", "perfil")], "B")).toBe(true);
    expect(colecaoPublicada([linha("B", "privada")], "B")).toBe(false);
  });
});

describe("o token do link", () => {
  it("sai para a coleção que está no link", () => {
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

  // A `colecao_publica` no banco exige `visibilidade = 'link'`. Uma
  // lista no perfil com token na linha faria a tela desenhar um
  // endereço que o servidor recusa — e alguém o mandaria assim mesmo.
  it("lista no perfil NÃO tem link, mesmo com token na linha", () => {
    expect(tokenDaColecao([linha("Berserk", "perfil", "abc")], "Berserk")).toBe(null);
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

  // O estado novo prende tanto quanto o antigo: some a pasta, some o
  // controle, e a lista fica anunciada no perfil sem onde desligar.
  it("lista órfã no perfil também é órfã", () => {
    expect(colecoesOrfas([], [linha("Berserk", "perfil")])).toEqual(["Berserk"]);
  });
});

describe("o que o controle oferece", () => {
  // Deixou de ser um interruptor: com três estados exclusivos, "o
  // contrário do atual" não existe mais.
  it("coleção publicável e privada oferece os três, marcando privada", () => {
    const r = opcoesDaColecao(DUAS, [], "Berserk");
    expect(r.atual).toBe("privada");
    expect(r.opcoes.map(([v]) => v)).toEqual(["privada", "link", "perfil"]);
  });

  it("marca o estado que está valendo", () => {
    expect(opcoesDaColecao(DUAS, [linha("Berserk", "link")], "Berserk").atual).toBe("link");
    expect(opcoesDaColecao(DUAS, [linha("Berserk", "perfil")], "Berserk").atual).toBe("perfil");
  });

  // Sem isto, encolher uma coleção publicada a deixaria publicada para
  // sempre: some a pasta, some o controle, e não há onde desligar.
  it("coleção publicada que encolheu continua oferecendo o controle", () => {
    const r = opcoesDaColecao([obra("1", "Berserk")], [linha("Berserk")], "Berserk");
    expect(r).not.toBe(null);
    expect(r.atual).toBe("link");
  });

  it("e vale igual para a que está no perfil", () => {
    const r = opcoesDaColecao([obra("1", "B")], [linha("B", "perfil")], "B");
    expect(r).not.toBe(null);
    expect(r.atual).toBe("perfil");
  });

  it("coleção que não dá para publicar e não está publicada não oferece nada", () => {
    expect(opcoesDaColecao([obra("1", "Berserk")], [], "Berserk")).toBe(null);
    expect(opcoesDaColecao([], [], "Berserk")).toBe(null);
  });

  it("linhas ausentes não impedem publicar o que é publicável", () => {
    expect(opcoesDaColecao(DUAS, null, "Berserk").atual).toBe("privada");
  });
});
