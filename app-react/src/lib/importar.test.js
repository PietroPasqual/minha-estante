import { describe, it, expect } from "vitest";
import {
  statusDe,
  chaveDeStatus,
  chaveDeObra,
  chavesDaEntrada,
  obraDeEntrada,
  prepararImportacao,
  resumoDaImportacao,
} from "./importar";
import { TAG_ARQUIVO } from "./arquivo";

const entrada = (extra = {}) => ({
  fonte: "anilist",
  idExterno: "30002",
  titulo: "Berserk",
  titulos: ["Berserk"],
  tipo: "manga",
  statusExterno: "CURRENT",
  progresso: 100,
  total: 374,
  nota: 0,
  pub: null,
  capa: null,
  notas: "",
  ...extra,
});

describe("o status de lá vira o status daqui", () => {
  it("as palavras do AniList", () => {
    expect(statusDe("CURRENT").status).toBe("lendo");
    expect(statusDe("PLANNING").status).toBe("comecar");
    expect(statusDe("COMPLETED").status).toBe("finalizado");
    expect(statusDe("PAUSED").status).toBe("em_pausa");
  });

  // A mesma tabela atende as duas fontes: é isso que faz uma terceira
  // custar um arquivo novo e nenhum antigo.
  it("as palavras do MyAnimeList, que são outras", () => {
    expect(statusDe("Watching").status).toBe("lendo");
    expect(statusDe("Reading").status).toBe("lendo");
    expect(statusDe("On-Hold").status).toBe("em_pausa");
    expect(statusDe("Plan to Read").status).toBe("comecar");
    expect(statusDe("Plan to Watch").status).toBe("comecar");
    expect(statusDe("Completed").status).toBe("finalizado");
  });

  it("relendo é ler", () => {
    expect(statusDe("REPEATING").status).toBe("lendo");
  });

  // D4: desistir ganhou status próprio, DENTRO da estante. Antes era
  // `em_pausa` + a tag `_arquivada`, porque não havia outro lugar.
  it("largada entra como Dropado, sem arquivar", () => {
    expect(statusDe("DROPPED")).toEqual({ status: "dropado" });
    expect(statusDe("Dropped")).toEqual({ status: "dropado" });
    const o = obraDeEntrada(entrada({ statusExterno: "Dropped", progresso: 12 }));
    expect(o.status).toBe("dropado");
    expect(o.tags).not.toContain(TAG_ARQUIVO);
    expect(o.chapter).toBe(12);
  });

  // A regra "Dropado exige progresso" guarda as portas onde a PESSOA
  // escolhe. Aqui quem afirma é a lista de fora: mandar para a Fila
  // faria a Roleta sortear o que ela largou, e pular perderia a obra.
  it("largada sem progresso continua Dropado, e o capítulo não é inventado", () => {
    const o = obraDeEntrada(entrada({ statusExterno: "DROPPED", progresso: 0 }));
    expect(o.status).toBe("dropado");
    expect(o.chapter).toBe(0);
  });

  it("nenhum status de fora arquiva mais nada", () => {
    for (const s of ["CURRENT", "PLANNING", "COMPLETED", "PAUSED", "DROPPED", "???"])
      expect(obraDeEntrada(entrada({ statusExterno: s })).tags).not.toContain(TAG_ARQUIVO);
  });

  // Em "lendo" ela entraria na conferida diária de capítulos: cinquenta
  // obras abandonadas viram cinquenta requisições por dia.
  it("largada NÃO fica em lendo", () => {
    expect(statusDe("DROPPED").status).not.toBe("lendo");
  });

  it("obra que não foi largada não ganha tag nenhuma", () => {
    expect(obraDeEntrada(entrada()).tags).toEqual([]);
  });

  // Perder obra em silêncio é pior que classificá-la na prateleira mais
  // neutra: a fila não afirma nada de errado.
  it("status desconhecido cai na fila, não some", () => {
    expect(statusDe("INVENTADO").status).toBe("comecar");
    expect(statusDe("").status).toBe("comecar");
    expect(statusDe(null).status).toBe("comecar");
  });

  it("a chave ignora caixa, espaço e hífen", () => {
    expect(chaveDeStatus("on-hold")).toBe("ONHOLD");
    expect(chaveDeStatus("Plan to Watch")).toBe("PLANTOWATCH");
    expect(chaveDeStatus(" current ")).toBe("CURRENT");
  });
});

describe("a entrada vira uma obra", () => {
  it("os campos básicos", () => {
    expect(obraDeEntrada(entrada())).toMatchObject({
      name: "Berserk",
      tipo: "manga",
      chapter: 100,
      status: "lendo",
      last_chapter: 374,
    });
  });

  // O MAL exporta `my_watched_episodes` em 0 para série marcada como
  // completa sem contar episódio. Sem esta regra a obra chegaria
  // "finalizada no capítulo 0" — e a trava de status nem prenderia, por
  // não ter chegado ao fim de nada.
  it("terminou lá, chega aqui no fim", () => {
    const o = obraDeEntrada(entrada({ statusExterno: "Completed", progresso: 0, total: 24 }));
    expect(o.status).toBe("finalizado");
    expect(o.chapter).toBe(24);
  });

  it("finalizada sem total conhecido não inventa número", () => {
    const o = obraDeEntrada(entrada({ statusExterno: "COMPLETED", progresso: 0, total: 0 }));
    expect(o.chapter).toBe(0);
    expect(o.last_chapter).toBe(null);
  });

  // Acontece de verdade: a lista de fora está no 112 e o catálogo dela
  // ainda diz 76. Quem manda é o progresso — ele é o que a pessoa sabe.
  it("progresso maior que o total empurra o total", () => {
    const o = obraDeEntrada(entrada({ progresso: 112, total: 76 }));
    expect(o.chapter).toBe(112);
    expect(o.last_chapter).toBe(112);
  });

  it("sem total, o campo fica nulo e não zero", () => {
    expect(obraDeEntrada(entrada({ total: 0 })).last_chapter).toBe(null);
  });

  it("progresso estragado vira zero, não NaN no banco", () => {
    expect(obraDeEntrada(entrada({ progresso: null })).chapter).toBe(0);
    expect(obraDeEntrada(entrada({ progresso: "muitos" })).chapter).toBe(0);
    expect(obraDeEntrada(entrada({ progresso: -3 })).chapter).toBe(0);
  });

  // A coluna aceita 0 a 10 (CHECK em obras). Nota zero no MAL quer dizer
  // "não avaliei", e gravar 0 seria dizer que a pessoa detestou.
  it("a nota entra na escala das estrelas; zero é ausência", () => {
    expect(obraDeEntrada(entrada({ nota: 9.5 })).rating).toBe(9.5);
    expect("rating" in obraDeEntrada(entrada({ nota: 0 }))).toBe(false);
    expect("rating" in obraDeEntrada(entrada({ nota: null }))).toBe(false);
  });

  it("nota acima da escala é aparada, não recusada pelo banco", () => {
    expect(obraDeEntrada(entrada({ nota: 100 })).rating).toBe(10);
  });

  // Campo opcional ausente NÃO pode virar chave nula: `cover_url: null`
  // apagaria a capa numa futura fusão, e `pub_status: null` bate no
  // `not null` da coluna.
  it("o que a fonte não sabe simplesmente não vai", () => {
    const o = obraDeEntrada(entrada());
    expect("cover_url" in o).toBe(false);
    expect("pub_status" in o).toBe(false);
    expect("notes" in o).toBe(false);
  });

  it("o que a fonte sabe vai", () => {
    const o = obraDeEntrada(entrada({ capa: "c.jpg", pub: "finalizada", notas: " reler " }));
    expect(o.cover_url).toBe("c.jpg");
    expect(o.pub_status).toBe("finalizada");
    expect(o.notes).toBe("reler");
  });

  // Só colunas do esquema original. `releituras` e `finalizacoes` são
  // opcionais, e uma delas faltando faz o PostgREST recusar a linha
  // inteira — a obra nem chegaria.
  it("não manda coluna opcional nenhuma", () => {
    const o = obraDeEntrada(entrada({ statusExterno: "REPEATING" }));
    expect("releituras" in o).toBe(false);
    expect("finalizacoes" in o).toBe(false);
    expect("midia_id" in o).toBe(false);
  });

  it("entrada sem título não vira obra", () => {
    expect(obraDeEntrada(entrada({ titulo: "" }))).toBe(null);
    expect(obraDeEntrada(null)).toBe(null);
  });
});

// ---------- o gênero da fonte vira tag ----------
// O dono relatou que a importação não trazia tag nenhuma. Eram duas
// pontas: o anilist.js nunca PEDIA `genres` (ver o teste de lá), e aqui
// não havia para onde o gênero ir. Este bloco guarda esta ponta.
describe("o gênero que a fonte manda vira tag", () => {
  it("chega traduzido, e não em inglês", () => {
    const o = obraDeEntrada(entrada({ generos: ["Action", "Slice of Life"] }));
    expect(o.tags).toEqual(["Ação", "Cotidiano"]);
  });

  // O que o lib/generos.js não conhece passa como veio: um gênero em
  // inglês é melhor que gênero nenhum.
  it("o que o mapa não conhece passa assim mesmo", () => {
    expect(obraDeEntrada(entrada({ generos: ["Mecha", "Gourmet"] })).tags).toEqual([
      "Mecha",
      "Gourmet",
    ]);
  });

  // Dois gêneros que traduzem para a mesma palavra ("Mahou Shoujo" e
  // "Magical Girls") não podem virar duas tags iguais.
  it("não repete a mesma tag duas vezes", () => {
    expect(obraDeEntrada(entrada({ generos: ["Mahou Shoujo", "Magical Girls"] })).tags).toEqual([
      "Garotas mágicas",
    ]);
  });

  // A largada não é mais arquivada (D4), então o que sobra desta regra
  // é o gênero entrar nela como em qualquer outra — e sem arrastar a
  // tag de arquivo de volta.
  it("a largada recebe o gênero, e só ele", () => {
    const o = obraDeEntrada(entrada({ statusExterno: "DROPPED", generos: ["Horror"] }));
    expect(o.tags).toEqual(["Terror"]);
  });

  // A fonte que não manda gênero (o export do MAL não tem o campo) segue
  // exatamente como antes — sem tags e sem `undefined` na coluna.
  it("fonte sem gênero continua sem tag nenhuma", () => {
    expect(obraDeEntrada(entrada()).tags).toEqual([]);
    expect(obraDeEntrada(entrada({ generos: null })).tags).toEqual([]);
    expect(obraDeEntrada(entrada({ generos: [] })).tags).toEqual([]);
  });
});

describe("o que já está na estante", () => {
  const estante = [{ id: "1", name: "Berserk" }];

  // Quem escreve "drama" à mão não ganha um "Drama" do lado a cada obra
  // importada: o gênero entra na grafia que a estante já usa (lib/tags.js).
  it("o gênero importado entra na grafia que a estante já usa", () => {
    const r = prepararImportacao(
      [entrada({ titulo: "Monster", titulos: ["Monster"], generos: ["Drama", "Mystery"] })],
      [{ id: "1", name: "Berserk", tags: ["drama"] }]
    );
    expect(r.novas[0].obra.tags).toEqual(["drama", "Mistério"]);
  });

  it("acha a repetida mesmo escrita de outro jeito", () => {
    const r = prepararImportacao([entrada({ titulo: "  berserk!  " })], estante);
    expect(r.novas).toHaveLength(0);
    expect(r.duplicadas).toHaveLength(1);
    expect(r.duplicadas[0].existente.id).toBe("1");
  });

  // Quem cadastrou "Kimetsu no Yaiba" à mão não quer receber um
  // "Demon Slayer" duplicado.
  it("compara também os títulos alternativos", () => {
    const e = entrada({ titulo: "Demon Slayer", titulos: ["Demon Slayer", "Kimetsu no Yaiba"] });
    const r = prepararImportacao([e], [{ id: "9", name: "Kimetsu no Yaiba" }]);
    expect(r.duplicadas).toHaveLength(1);
    expect(r.novas).toHaveLength(0);
  });

  it("obra que não está na estante é nova", () => {
    const r = prepararImportacao([entrada({ titulo: "Vinland Saga", titulos: [] })], estante);
    expect(r.novas).toHaveLength(1);
    expect(r.novas[0].obra.name).toBe("Vinland Saga");
  });

  // Na hora da conferência a primeira ainda não estava na estante: sem a
  // memória do que já passou, a segunda entraria.
  it("a lista repetida dentro dela mesma não duplica", () => {
    const r = prepararImportacao([entrada(), entrada()], []);
    expect(r.novas).toHaveLength(1);
    expect(r.duplicadas).toHaveLength(1);
  });

  it("entrada sem título vai para as inválidas, e não derruba o resto", () => {
    const r = prepararImportacao([entrada({ titulo: "" }), entrada()], []);
    expect(r.invalidas).toHaveLength(1);
    expect(r.novas).toHaveLength(1);
  });

  it("estante vazia ou lista vazia não quebram", () => {
    expect(prepararImportacao([], [])).toEqual({ novas: [], duplicadas: [], invalidas: [] });
    expect(prepararImportacao(null, null).novas).toEqual([]);
  });

  it("a obra pronta vem junto da prévia, sem precisar montar de novo", () => {
    const r = prepararImportacao([entrada({ statusExterno: "Completed", total: 374 })], []);
    expect(r.novas[0].obra.status).toBe("finalizado");
    expect(r.novas[0].obra.chapter).toBe(374);
  });

  it("obra da estante sem nome não estraga o mapa", () => {
    const r = prepararImportacao([entrada()], [{ id: "x" }, { id: "y", name: "" }]);
    expect(r.novas).toHaveLength(1);
  });
});

describe("a frase do fim", () => {
  it("conta as três coisas", () => {
    expect(resumoDaImportacao({ criadas: 12, falhas: 2, duplicadas: 3 })).toBe(
      "12 obras importadas · 3 já estavam · 2 falharam."
    );
  });

  it("o que é zero não vira frase", () => {
    expect(resumoDaImportacao({ criadas: 5 })).toBe("5 obras importadas.");
  });

  it("uma só não sai no plural", () => {
    expect(resumoDaImportacao({ criadas: 1, falhas: 1, duplicadas: 1 })).toBe(
      "1 obra importada · 1 já estava · 1 falhou."
    );
  });

  it("nada importado ainda diz alguma coisa", () => {
    expect(resumoDaImportacao()).toBe("0 obras importadas.");
  });
});

describe("a chave de comparação", () => {
  it("é a mesma do resto do app, não um toLowerCase solto", () => {
    expect(chaveDeObra("Re:Zero")).toBe(chaveDeObra("re zero"));
    expect(chaveDeObra("  Solo  Leveling!  ")).toBe(chaveDeObra("solo leveling"));
  });

  it("nome que não sobra nada não vira chave", () => {
    expect(chaveDeObra("")).toBe("");
    expect(chaveDeObra(null)).toBe("");
  });

  it("as chaves da entrada não repetem quando os títulos coincidem", () => {
    expect(
      chavesDaEntrada(entrada({ titulo: "Berserk", titulos: ["berserk", "Berserk"] }))
    ).toEqual(["berserk"]);
  });
});
