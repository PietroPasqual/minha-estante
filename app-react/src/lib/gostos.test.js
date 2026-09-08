import { describe, it, expect, beforeEach } from "vitest";
import {
  diversificar,
  franquiaDe,
  generosParaVoce,
  gravarPreferencias,
  lerPreferencias,
  tipoParaVoce,
  tiposParaVoce,
  FONTE_DO_TIPO,
  TIPOS_RECOMENDAVEIS,
  sementesParaVoce,
  NOTA_DE_SEMENTE,
  QUANTOS_GENEROS,
} from "./gostos";

// ---------- a frase É a regra ----------
// "Porque você avaliou bem obras de Fantasia" só pode aparecer se foi
// isso que ordenou a lista. Este arquivo é onde as duas coisas nascem
// juntas — e onde uma separação delas cai.

const obra = (n, extra = {}) => ({
  id: `o${n}`,
  name: `Obra ${n}`,
  tipo: "manga",
  tags: [],
  ...extra,
});

describe("generosParaVoce", () => {
  // O mínimo de três obras AVALIADAS por gênero é do lib/estatisticas.js,
  // e o motivo está lá: com uma obra nota 10, o gênero lidera para
  // sempre e a lista fala do acaso, não de gosto.
  const tresDeFantasia = [
    obra(1, { tags: ["Fantasia"], rating: 9 }),
    obra(2, { tags: ["Fantasia"], rating: 8 }),
    obra(3, { tags: ["Fantasia"], rating: 10 }),
  ];

  it("com notas suficientes, a base é a nota — e a frase diz isso", () => {
    const [primeiro] = generosParaVoce(tresDeFantasia, []);
    expect(primeiro.genero).toBe("Fantasia");
    expect(primeiro.base).toBe("notas");
    expect(primeiro.motivo).toBe("Porque você avaliou bem obras de Fantasia");
  });

  // Ter cinco de um gênero não é o mesmo que gostar deles, e a frase
  // muda junto com a regra.
  it("sem nota suficiente, a base é a estante — e a frase é outra", () => {
    const semNota = [obra(1, { tags: ["Terror"] }), obra(2, { tags: ["Terror"] })];
    const [primeiro] = generosParaVoce(semNota, []);
    expect(primeiro.base).toBe("estante");
    expect(primeiro.motivo).toBe("Porque você tem 2 obras de Terror");
  });

  it("uma obra só de um gênero não vira gosto", () => {
    expect(generosParaVoce([obra(1, { tags: ["Terror"] })], [])).toEqual([]);
  });

  it("estante vazia não produz gênero nenhum", () => {
    expect(generosParaVoce([], [])).toEqual([]);
    expect(generosParaVoce(undefined, undefined)).toEqual([]);
  });

  // Quem acabou de escolher à mão está dizendo o que quer AGORA: a
  // estante dela é justamente o que ainda não existe.
  it("o que a pessoa escolheu ganha do que a estante mostra", () => {
    const escolhido = generosParaVoce(tresDeFantasia, ["Romance"]);
    expect(escolhido).toHaveLength(1);
    expect(escolhido[0].genero).toBe("Romance");
    expect(escolhido[0].motivo).toBe("Porque você escolheu Romance");
  });

  // Dois, e não um: com um só a seção inteira é do mesmo gênero, e
  // "diversificar" vira palavra vazia.
  it("no máximo dois gêneros viram consulta", () => {
    const muitos = ["Ação", "Terror", "Romance", "Drama"].flatMap((g, i) => [
      obra(i * 3 + 1, { tags: [g], rating: 9 }),
      obra(i * 3 + 2, { tags: [g], rating: 9 }),
      obra(i * 3 + 3, { tags: [g], rating: 9 }),
    ]);
    expect(generosParaVoce(muitos, [])).toHaveLength(QUANTOS_GENEROS);
  });
});

describe("tipoParaVoce", () => {
  it("é o mais frequente da estante", () => {
    expect(tipoParaVoce([obra(1, { tipo: "anime" }), obra(2, { tipo: "anime" }), obra(3)])).toBe(
      "anime"
    );
  });

  // Série e filme ENTRAM agora: o AniList não os cobre, mas o TMDB sim,
  // e cada tipo pergunta a quem o cobre (ver `FONTE_DO_TIPO`). Antes
  // disso eles ficavam de fora da recomendação inteira.
  it("série e filme também são recomendáveis", () => {
    expect(tipoParaVoce([obra(1, { tipo: "serie" }), obra(2, { tipo: "filme" })])).toBe("serie");
    expect(tipoParaVoce([obra(1, { tipo: "serie" }), obra(2, { tipo: "manga" })])).toBe("manga");
  });

  it("estante vazia não tem tipo", () => {
    expect(tipoParaVoce([])).toBe(null);
  });

  // Sem desempate fixo, a seção troca de tipo entre uma abertura e outra
  // com a mesma estante.
  it("empate resolve sempre igual", () => {
    const empate = [obra(1, { tipo: "anime" }), obra(2, { tipo: "manga" })];
    expect(tipoParaVoce(empate)).toBe(tipoParaVoce([...empate].reverse()));
  });
});

// ---------- e os OUTROS tipos, não só o mais frequente ----------
// Uma estante de mangá e anime não pode recomendar só mangá: é a queixa
// que este arquivo existe para resolver. `tipoParaVoce` continua sendo o
// caso de UM tipo (usado como base dele mesmo, por trás).
describe("tiposParaVoce", () => {
  it("devolve os tipos presentes, do mais frequente ao menos", () => {
    const estante = [
      obra(1, { tipo: "manga" }),
      obra(2, { tipo: "manga" }),
      obra(3, { tipo: "anime" }),
    ];
    expect(tiposParaVoce(estante)).toEqual(["manga", "anime"]);
  });

  it("tipoParaVoce é o primeiro de tiposParaVoce", () => {
    const estante = [obra(1, { tipo: "anime" }), obra(2, { tipo: "anime" }), obra(3)];
    expect(tiposParaVoce(estante)[0]).toBe(tipoParaVoce(estante));
  });

  it("respeita o teto — não os três tipos de uma vez", () => {
    const estante = [
      obra(1, { tipo: "manga" }),
      obra(2, { tipo: "anime" }),
      obra(3, { tipo: "livro" }),
    ];
    expect(tiposParaVoce(estante, 2)).toHaveLength(2);
  });

  it("devolve série e filme como qualquer outro tipo", () => {
    expect(tiposParaVoce([obra(1, { tipo: "serie" }), obra(2, { tipo: "filme" })])).toEqual([
      "serie",
      "filme",
    ]);
  });

  // Cada tipo pergunta a quem o cobre de verdade — é isso que permitiu
  // série, dorama e filme entrarem sem virar anime com rótulo errado.
  it("cada tipo sabe qual fonte responde por ele", () => {
    for (const t of ["manga", "anime", "livro"]) expect(FONTE_DO_TIPO[t]).toBe("anilist");
    for (const t of ["serie", "dorama", "filme"]) expect(FONTE_DO_TIPO[t]).toBe("tmdb");
    // Sem tipo de fora da lista: um tipo sem fonte viraria consulta que
    // nunca acha nada, em silêncio.
    expect(Object.keys(FONTE_DO_TIPO).sort()).toEqual([...TIPOS_RECOMENDAVEIS].sort());
  });

  it("estante vazia não tem tipo nenhum", () => {
    expect(tiposParaVoce([])).toEqual([]);
  });
});

// ---------- a semente: a obra de que você gostou ----------
// "Fantasia" cabe em Berserk e em Sailor Moon. A obra que você deu 9
// não cabe em qualquer coisa — e é por isso que ela é o sinal mais forte
// que este app tem.
describe("sementesParaVoce", () => {
  const comVinculo = (n, extra) => obra(n, { midia_id: `m${n}`, ...extra });

  it("a frase nomeia a obra, e é verificável", () => {
    const [primeira] = sementesParaVoce([comVinculo(1, { name: "Berserk", rating: 9 })]);
    expect(primeira.motivo).toBe("Porque você gostou de Berserk");
    expect(primeira.base).toBe("semente");
    expect(primeira.obra.name).toBe("Berserk");
  });

  it("nota baixa não é semente — «gostei» viraria força de expressão", () => {
    expect(sementesParaVoce([comVinculo(1, { rating: NOTA_DE_SEMENTE - 1 })])).toEqual([]);
    expect(sementesParaVoce([comVinculo(2, { rating: NOTA_DE_SEMENTE })])).toHaveLength(1);
  });

  // Sem vínculo não há id, e sem id não há o que perguntar ao catálogo.
  // Não é falha: é a maior parte da estante de hoje, e o caminho por
  // gênero continua existindo para ela.
  it("obra sem vínculo no catálogo não vira semente", () => {
    expect(sementesParaVoce([obra(1, { rating: 10, midia_id: null })])).toEqual([]);
  });

  it("a nota mais alta vem primeiro", () => {
    const [primeira] = sementesParaVoce([
      comVinculo(1, { name: "Boa", rating: 8 }),
      comVinculo(2, { name: "Melhor", rating: 10 }),
    ]);
    expect(primeira.obra.name).toBe("Melhor");
  });

  // Sem desempate fixo, a seção troca de semente entre uma abertura e
  // outra com a mesma estante.
  it("empate de nota resolve sempre igual", () => {
    const empate = [comVinculo(1, { rating: 9 }), comVinculo(2, { rating: 9 })];
    const ida = sementesParaVoce(empate).map((s) => s.obra.id);
    const volta = sementesParaVoce([...empate].reverse()).map((s) => s.obra.id);
    expect(ida).toEqual(volta);
  });

  // ---------- é isto que faz "Trocar" trocar ----------
  // Girar, e não cortar: com dez obras bem avaliadas, a segunda rodada
  // deve perguntar por OUTRAS duas, e não repetir as mesmas.
  it("a rodada gira as sementes", () => {
    const estante = [1, 2, 3, 4].map((n) => comVinculo(n, { name: `Obra ${n}`, rating: 9 }));
    const primeira = sementesParaVoce(estante, 0).map((s) => s.obra.id);
    const segunda = sementesParaVoce(estante, 1).map((s) => s.obra.id);
    expect(segunda).not.toEqual(primeira);
    // E volta ao começo depois de dar a volta — sem estourar a lista.
    expect(sementesParaVoce(estante, 4).map((s) => s.obra.id)).toEqual(primeira);
  });

  it("estante vazia não tem semente", () => {
    expect(sementesParaVoce([])).toEqual([]);
    expect(sementesParaVoce(undefined)).toEqual([]);
  });
});

// ---------- não recomendar a mesma franquia cinco vezes ----------
describe("diversificar", () => {
  const item = (titulo) => ({ titulo });

  it("intercala as listas em vez de emendá-las", () => {
    const a = [item("Alfa um"), item("Beta dois")];
    const b = [item("Gama três"), item("Delta quatro")];
    expect(diversificar([a, b]).map((i) => i.titulo)).toEqual([
      "Alfa um",
      "Gama três",
      "Beta dois",
      "Delta quatro",
    ]);
  });

  it("corta a franquia repetida", () => {
    const lista = [item("Fate stay night"), item("Fate Zero"), item("Berserk")];
    expect(diversificar([lista]).map((i) => i.titulo)).toEqual(["Fate stay night", "Berserk"]);
  });

  it("respeita o teto", () => {
    const muitos = Array.from({ length: 20 }, (_, i) => item(`Obra${i} qualquer`));
    expect(diversificar([muitos], 5)).toHaveLength(5);
  });

  it("a franquia sai do título normalizado", () => {
    expect(franquiaDe("Fate/stay night")).toBe("fate");
    expect(franquiaDe("  BERSERK ")).toBe("berserk");
    expect(franquiaDe("")).toBe("");
  });
});

// ---------- as preferências são da CONTA ----------
describe("preferências guardadas", () => {
  beforeEach(() => localStorage.clear());

  it("guarda e devolve o que foi dispensado e escolhido", () => {
    gravarPreferencias("u1", { dispensadas: ["a"], generos: ["Terror"] });
    expect(lerPreferencias("u1")).toEqual({ dispensadas: ["a"], generos: ["Terror"] });
  });

  // Trocar de conta no mesmo telefone não pode mostrar o gosto de quem
  // saiu: a chave é a conta.
  it("cada conta tem a sua gaveta", () => {
    gravarPreferencias("u1", { dispensadas: ["a"], generos: ["Terror"] });
    expect(lerPreferencias("u2")).toEqual({ dispensadas: [], generos: [] });

    gravarPreferencias("u2", { dispensadas: ["b"], generos: [] });
    expect(lerPreferencias("u1").dispensadas).toEqual(["a"]);
  });

  it("sem conta, não lê nem grava nada", () => {
    gravarPreferencias(null, { dispensadas: ["a"], generos: [] });
    expect(localStorage.length).toBe(0);
    expect(lerPreferencias(null)).toEqual({ dispensadas: [], generos: [] });
  });

  it("dado estragado no aparelho não derruba a leitura", () => {
    localStorage.setItem("descoberta:u1", "{isto não é json");
    expect(lerPreferencias("u1")).toEqual({ dispensadas: [], generos: [] });

    localStorage.setItem("descoberta:u1", JSON.stringify({ dispensadas: "não é lista" }));
    expect(lerPreferencias("u1")).toEqual({ dispensadas: [], generos: [] });
  });

  // A lista não cresce para sempre num aparelho, e as mais antigas saem
  // primeiro: dispensar é sobre o que está sendo mostrado agora.
  it("a lista de dispensadas tem teto", () => {
    const muitas = Array.from({ length: 250 }, (_, i) => String(i));
    const guardado = gravarPreferencias("u1", { dispensadas: muitas, generos: [] });
    expect(guardado.dispensadas).toHaveLength(200);
    expect(guardado.dispensadas[0]).toBe("50");
  });
});
