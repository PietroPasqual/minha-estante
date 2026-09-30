import { describe, it, expect } from "vitest";
import {
  IDS_ACEITOS,
  IDS_DOS_MODULOS,
  MODULOS,
  OCULTOS,
  definirOrdem,
  definirVisibilidade,
  estaOculto,
  modulosParaEditar,
  modulosVisiveis,
} from "../modulos";

// ---------- a divisa dos escondidos ----------
// `ordem_modulos` é um `text[]` só, e ele responde duas perguntas: em que
// ordem os blocos aparecem, e quais a pessoa desligou. O que separa as
// duas respostas é o marcador `ocultos` — tudo depois dele está
// desligado.
//
// O caso que dá nome ao desenho é o último daqui: módulo AUSENTE não
// está escondido. Ausente é "sem opinião", e é o estado de todo módulo
// que nascer depois de alguém salvar a ordem.

describe("a lista", () => {
  it("cada módulo pertence a uma das duas famílias", () => {
    const fora = MODULOS.filter((m) => m.familia !== "identidade" && m.familia !== "acervo");
    expect(fora).toEqual([]);
  });

  it("nenhum id repetido", () => {
    expect(new Set(IDS_DOS_MODULOS).size).toBe(IDS_DOS_MODULOS.length);
  });

  it("todo módulo tem rótulo", () => {
    expect(MODULOS.filter((m) => !m.rotulo)).toEqual([]);
  });

  it("o que o banco aceita é a lista mais a divisa", () => {
    expect(IDS_ACEITOS).toEqual([...IDS_DOS_MODULOS, OCULTOS]);
  });
});

describe("estaOculto", () => {
  it("sem ordem nenhuma, nada está escondido", () => {
    expect(estaOculto(null, "lendo-agora")).toBe(false);
    expect(estaOculto(undefined, "lendo-agora")).toBe(false);
    expect(estaOculto([], "lendo-agora")).toBe(false);
  });

  it("ordem sem a divisa não esconde nada", () => {
    expect(estaOculto(["diario", "lendo-agora"], "lendo-agora")).toBe(false);
  });

  it("depois da divisa está escondido", () => {
    expect(estaOculto(["diario", OCULTOS, "lendo-agora"], "lendo-agora")).toBe(true);
  });

  it("antes da divisa continua aparecendo", () => {
    expect(estaOculto(["lendo-agora", OCULTOS, "diario"], "lendo-agora")).toBe(false);
  });

  // O caso que justifica o desenho inteiro: um módulo que nasce depois
  // de a ordem ser salva não está na lista, e ele TEM de aparecer.
  it("módulo ausente não está escondido", () => {
    expect(estaOculto(["diario", OCULTOS, "favoritos"], "obra-da-vez")).toBe(false);
  });
});

describe("definirVisibilidade", () => {
  it("esconder a partir do nada cria a divisa", () => {
    expect(definirVisibilidade(null, "lendo-agora", false)).toEqual([OCULTOS, "lendo-agora"]);
  });

  it("esconder o segundo reaproveita a divisa", () => {
    const ordem = definirVisibilidade([OCULTOS, "diario"], "lendo-agora", false);
    expect(ordem).toEqual([OCULTOS, "diario", "lendo-agora"]);
    expect(ordem.filter((x) => x === OCULTOS)).toHaveLength(1);
  });

  // Sem isto o id ficaria duas vezes no array, e o banco recusaria a
  // gravação inteira pelo `array_texto_sem_repetido`.
  it("esconder quem estava visível tira da parte de cima", () => {
    const ordem = definirVisibilidade(["lendo-agora", "diario"], "lendo-agora", false);
    expect(ordem).toEqual(["diario", OCULTOS, "lendo-agora"]);
  });

  it("mostrar de volta devolve ao padrão, e a divisa sozinha sai", () => {
    expect(definirVisibilidade([OCULTOS, "lendo-agora"], "lendo-agora", true)).toBe(null);
  });

  it("mostrar um dos dois escondidos mantém o outro", () => {
    const ordem = definirVisibilidade([OCULTOS, "diario", "lendo-agora"], "diario", true);
    expect(ordem).toEqual([OCULTOS, "lendo-agora"]);
  });

  // Ligar o que já está ligado não pode desfazer a ordem que a pessoa
  // escolheu — e o id da parte de cima é ordem, não visibilidade.
  it("mostrar quem já aparece não mexe em nada", () => {
    const ordem = ["lendo-agora", "diario"];
    expect(definirVisibilidade(ordem, "lendo-agora", true)).toEqual(ordem);
  });

  it("o ciclo esconder → mostrar volta ao começo", () => {
    const inicial = ["diario", "favoritos"];
    const escondido = definirVisibilidade(inicial, "lendo-agora", false);
    expect(definirVisibilidade(escondido, "lendo-agora", true)).toEqual(inicial);
  });

  it("nada para guardar vira null, e não um array vazio", () => {
    expect(definirVisibilidade([], "lendo-agora", true)).toBe(null);
  });
});

// ---------- Etapa 8: a ordem ----------
// `modulosVisiveis` é o que as duas telas do perfil chamam para saber o
// que desenhar e em que sequência. Três regras, e a terceira é a que
// quase nasceu errada.

const IDENTIDADE = MODULOS.filter((m) => m.familia === "identidade").map((m) => m.id);
const ACERVO = MODULOS.filter((m) => m.familia === "acervo").map((m) => m.id);

describe("modulosVisiveis: quem nunca mexeu em nada", () => {
  it("recebe o catálogo inteiro, na ordem do catálogo", () => {
    expect(modulosVisiveis(null)).toEqual(IDS_DOS_MODULOS);
    expect(modulosVisiveis([])).toEqual(IDS_DOS_MODULOS);
    expect(modulosVisiveis(undefined)).toEqual(IDS_DOS_MODULOS);
  });

  it("e por família, a fatia daquela família", () => {
    expect(modulosVisiveis(null, "identidade")).toEqual(IDENTIDADE);
    expect(modulosVisiveis(null, "acervo")).toEqual(ACERVO);
  });
});

describe("modulosVisiveis: a ordem escolhida", () => {
  it("respeita a ordem salva", () => {
    const ordem = ["titulo", "streak", "destaques"];
    expect(modulosVisiveis(ordem, "identidade").slice(0, 3)).toEqual(ordem);
  });

  it("o que a pessoa não posicionou vem depois, na ordem do catálogo", () => {
    const r = modulosVisiveis(["titulo"], "identidade");
    expect(r[0]).toBe("titulo");
    expect(r.slice(1)).toEqual(IDENTIDADE.filter((id) => id !== "titulo"));
  });

  // Regra 1: o id vem de um banco à frente do app, ou de alguém
  // escrevendo direto na API. Desenhar nada é a única resposta; derrubar
  // a tela não é.
  it("id desconhecido é ignorado, e não quebra nada", () => {
    const r = modulosVisiveis(["titulo", "modulo-do-futuro", "streak"], "identidade");
    expect(r.slice(0, 2)).toEqual(["titulo", "streak"]);
    expect(r).not.toContain("modulo-do-futuro");
    expect(r.length).toBe(IDENTIDADE.length);
  });

  // Regra 2: a separação entre as famílias é a única hierarquia que a
  // tela tem, e um id salvo no grupo errado não pode atravessá-la.
  it("id da outra família não entra", () => {
    const r = modulosVisiveis(["diario", "titulo"], "identidade");
    expect(r).not.toContain("diario");
    expect(r[0]).toBe("titulo");
  });

  it("id repetido só desenha uma vez", () => {
    const r = modulosVisiveis(["titulo", "titulo", "streak"], "identidade");
    expect(r.filter((x) => x === "titulo").length).toBe(1);
    expect(r.length).toBe(IDENTIDADE.length);
  });
});

describe("modulosVisiveis: o escondido não aparece", () => {
  it("o que está depois do marcador some", () => {
    const r = modulosVisiveis(["titulo", OCULTOS, "streak"], "identidade");
    expect(r).not.toContain("streak");
    expect(r[0]).toBe("titulo");
  });

  // ---------- a regra que quase nasceu errada ----------
  // Depois do marcador tudo está escondido. Acrescentar um módulo NOVO
  // "no fim do array" o faria nascer desligado justamente para quem mais
  // mexeu na personalização — o oposto do que a Etapa 8 promete. Ele
  // entra no fim dos VISÍVEIS, que é antes do marcador.
  it("módulo novo entra ANTES do marcador, e não depois", () => {
    // Quem salvou a ordem quando só existia "titulo", e escondeu o
    // "streak": todo o resto é módulo que ela nunca viu.
    const r = modulosVisiveis(["titulo", OCULTOS, "streak"], "identidade");
    const esperado = IDENTIDADE.filter((id) => id !== "titulo" && id !== "streak");
    expect(r).toEqual(["titulo", ...esperado]);
  });

  it("esconder tudo devolve lista vazia, e não o catálogo", () => {
    const r = modulosVisiveis([OCULTOS, ...IDENTIDADE], "identidade");
    expect(r).toEqual([]);
  });
});

describe("modulosParaEditar", () => {
  it("traz todos, com os escondidos no fim e marcados", () => {
    const linhas = modulosParaEditar(["titulo", OCULTOS, "streak"], "identidade");
    expect(linhas.length).toBe(IDENTIDADE.length);
    expect(linhas[0]).toEqual({
      id: "titulo",
      rotulo: "Título",
      visivel: true,
      podeEsconder: true,
    });
    expect(linhas[linhas.length - 1]).toEqual({
      id: "streak",
      rotulo: "Sequência",
      visivel: false,
      podeEsconder: true,
    });
  });

  it("o rótulo sai do catálogo, e não do id", () => {
    const linhas = modulosParaEditar(null, "acervo");
    expect(linhas.find((l) => l.id === "stats-anime").rotulo).toBe("Anime, séries & filmes");
  });
});

describe("definirOrdem", () => {
  it("grava a ordem nova desta família", () => {
    const nova = definirOrdem(null, ["titulo", "streak"], [], "identidade");
    expect(nova.slice(0, 2)).toEqual(["titulo", "streak"]);
  });

  // ---------- a outra metade do perfil não pode ser apagada ----------
  // O modal edita uma família de cada vez e `ordem_modulos` é uma coluna
  // só. Salvar apenas o que está na tela apagaria a ordem da outra
  // metade sem erro nenhum, que é o pior jeito de falhar.
  it("preserva a ordem da OUTRA família", () => {
    const antes = ["diario", "favoritos", "titulo"];
    const nova = definirOrdem(antes, ["streak", "titulo"], [], "identidade");
    expect(nova.filter((id) => ACERVO.includes(id))).toEqual(["diario", "favoritos"]);
    expect(nova.filter((id) => IDENTIDADE.includes(id))).toEqual(["streak", "titulo"]);
  });

  it("preserva os escondidos, dos dois lados", () => {
    const antes = ["titulo", OCULTOS, "streak", "diario"];
    const nova = definirOrdem(antes, ["titulo", "no-ar"], ["streak"], "identidade");
    const divisa = nova.indexOf(OCULTOS);
    expect(divisa).toBeGreaterThan(-1);
    expect(nova.slice(divisa + 1).sort()).toEqual(["diario", "streak"]);
  });

  it("um módulo que voltou a ser visível sai do pedaço escondido", () => {
    const antes = ["titulo", OCULTOS, "streak"];
    const nova = definirOrdem(antes, ["titulo", "streak"], [], "identidade");
    expect(nova).not.toContain(OCULTOS);
    expect(nova).toEqual(["titulo", "streak"]);
  });

  // ---------- o caso que a primeira versão errava em silêncio ----------
  // Ela recebia só os visíveis e deduzia o resto. Esconder um bloco que
  // nunca tinha sido posicionado não gravava NADA: ele saía dos
  // visíveis, ninguém o punha nos escondidos, e ele voltava a aparecer
  // no desenho seguinte.
  it("esconder um bloco que nunca esteve na lista salva realmente o esconde", () => {
    const nova = definirOrdem(null, ["titulo"], ["streak"], "identidade");
    const divisa = nova.indexOf(OCULTOS);
    expect(divisa).toBeGreaterThan(-1);
    expect(nova.slice(divisa + 1)).toContain("streak");
    expect(modulosVisiveis(nova, "identidade")).not.toContain("streak");
  });

  it("nada para guardar vira null", () => {
    expect(definirOrdem(null, [], [], "identidade")).toBe(null);
  });

  // O que se grava tem de poder ser lido de volta igual — senão a ordem
  // "gruda" errada no segundo desenho.
  it("o que sai de definirOrdem volta igual por modulosVisiveis", () => {
    const escolhida = ["no-ar", "titulo", "streak"];
    const gravada = definirOrdem(null, escolhida, [], "identidade");
    expect(modulosVisiveis(gravada, "identidade").slice(0, 3)).toEqual(escolhida);
  });
});
