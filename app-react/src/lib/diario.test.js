import { describe, it, expect } from "vitest";
import {
  eventosDoDiario,
  diarioPorMes,
  fraseDoEvento,
  resumoDoMes,
  nomeDoMes,
  tituloDoDiario,
} from "./diario";

const obra = (p = {}) => ({
  id: "1",
  name: "Berserk",
  tipo: "manga",
  status: "lendo",
  chapter: 10,
  created_at: "2025-01-10T12:00:00.000Z",
  ...p,
});

const tipos = (evs) => evs.map((e) => e.tipo);

describe("os eventos que o diário conhece", () => {
  it("uma obra em leitura tem só o começo", () => {
    const e = eventosDoDiario([obra()]);
    expect(tipos(e)).toEqual(["comecou"]);
    expect(e[0].quando).toBe("2025-01-10T12:00:00.000Z");
    expect(e[0].exato).toBe(true);
  });

  it("relida e terminada duas vezes tem os cinco eventos", () => {
    const e = eventosDoDiario([
      obra({
        releituras: ["2026-01-05T00:00:00.000Z"],
        finalizacoes: ["2025-03-01T00:00:00.000Z", "2026-04-01T00:00:00.000Z"],
      }),
    ]);
    expect(e).toHaveLength(4);
    // do mais recente para o mais antigo
    expect(e.map((x) => x.quando)).toEqual([
      "2026-04-01T00:00:00.000Z",
      "2026-01-05T00:00:00.000Z",
      "2025-03-01T00:00:00.000Z",
      "2025-01-10T12:00:00.000Z",
    ]);
    expect(tipos(e)).toEqual(["terminou", "recomecou", "terminou", "comecou"]);
  });

  // Os dois SQL são opcionais. Sem eles o diário fica MENOR, não vazio —
  // e nada é inventado para preencher.
  it("sem as colunas opcionais, sobram os começos", () => {
    const e = eventosDoDiario([obra({ id: "a" }), obra({ id: "b", name: "Frieren" })]);
    expect(tipos(e)).toEqual(["comecou", "comecou"]);
  });

  // ---------- a obra que nunca foi aberta ----------
  // Toda obra tem `created_at`, inclusive a da lista de "quero ler um
  // dia". Sem a guarda, adicionar quarenta numa tarde encheria o diário
  // de quarenta começos que não aconteceram.
  it("obra em 'começar' e intocada fica de fora", () => {
    expect(eventosDoDiario([obra({ status: "comecar", chapter: 0 })])).toEqual([]);
  });

  it("mas basta um sinal de leitura para ela entrar", () => {
    expect(tipos(eventosDoDiario([obra({ status: "comecar", chapter: 3 })]))).toEqual(["comecou"]);
    expect(
      tipos(eventosDoDiario([obra({ status: "comecar", chapter: 0, releituras: ["2026-01-01"] })]))
    ).toContain("comecou");
    expect(
      tipos(
        eventosDoDiario([obra({ status: "comecar", chapter: 0, finalizacoes: ["2026-01-01"] })])
      )
    ).toContain("comecou");
  });

  // Uma obra que começa no capítulo 5 está intocada em 4, não em 0.
  it("respeita o capítulo inicial da obra", () => {
    expect(eventosDoDiario([obra({ status: "comecar", first_chapter: 5, chapter: 4 })])).toEqual(
      []
    );
    expect(
      tipos(eventosDoDiario([obra({ status: "comecar", first_chapter: 5, chapter: 5 })]))
    ).toEqual(["comecou"]);
  });

  it("os outros status entram mesmo com capítulo zero", () => {
    for (const status of ["lendo", "em_pausa", "finalizado"]) {
      expect(tipos(eventosDoDiario([obra({ status, chapter: 0 })]))).toEqual(["comecou"]);
    }
  });

  // O começo pode ser um TETO e não a data exata — ver `inicioDaPrimeira`.
  // O diário mostra assim mesmo, marcado, porque sumir com a linha
  // esconderia mais do que a imprecisão.
  it("começo derivado de data anterior ao registro vem marcado", () => {
    const e = eventosDoDiario([
      obra({ created_at: "2026-08-01T00:00:00.000Z", releituras: ["2025-06-01T00:00:00.000Z"] }),
    ]);
    const comeco = e.find((x) => x.tipo === "comecou");
    expect(comeco.exato).toBe(false);
    expect(comeco.quando).toBe("2025-06-01T00:00:00.000Z");
  });

  it("data podre não vira linha com Invalid Date", () => {
    const e = eventosDoDiario([obra({ created_at: "banana", finalizacoes: ["também não"] })]);
    expect(e).toEqual([]);
  });

  it("aguenta lista vazia, nula e buraco", () => {
    expect(eventosDoDiario(null)).toEqual([]);
    expect(eventosDoDiario([])).toEqual([]);
    expect(eventosDoDiario([null, undefined])).toEqual([]);
  });

  // ---------- empate de relógio dentro de uma obra ----------
  // Quando `inicioDaPrimeira` devolve um TETO, o começo da 1ª leitura
  // fica com o mesmo instante da releitura que o produziu. Sem
  // desempate a lista saía com "começou a ler" acima de "começou a 2ª
  // leitura" — a 1ª aparecendo como mais recente que a 2ª.
  it("no empate, a ordem dos fatos da obra vence o relógio", () => {
    const e = eventosDoDiario([
      obra({ created_at: "2026-08-01T00:00:00.000Z", releituras: ["2025-06-01T00:00:00.000Z"] }),
    ]);
    expect(tipos(e)).toEqual(["recomecou", "comecou"]);
    expect(e[0].quando).toBe(e[1].quando);
  });

  it("e vale para a cadeia inteira: começou, terminou, recomeçou, terminou", () => {
    const mesmo = "2026-01-01T00:00:00.000Z";
    const e = eventosDoDiario([
      obra({
        created_at: mesmo,
        releituras: [mesmo],
        finalizacoes: [mesmo, mesmo],
      }),
    ]);
    expect(e.map((x) => `${x.tipo}${x.n}`)).toEqual([
      "terminou2",
      "recomecou2",
      "terminou1",
      "comecou1",
    ]);
  });

  // Uma importação em lote põe várias obras no mesmo instante. Sem
  // desempate, a ordem entre elas muda de um carregamento para o outro.
  it("empate de instante desempata pelo nome, sempre igual", () => {
    const mesmo = "2026-03-01T00:00:00.000Z";
    const estante = [
      obra({ id: "1", name: "Vagabond", created_at: mesmo }),
      obra({ id: "2", name: "Berserk", created_at: mesmo }),
      obra({ id: "3", name: "Monster", created_at: mesmo }),
    ];
    const nomes = () => eventosDoDiario(estante).map((e) => e.obra.name);
    expect(nomes()).toEqual(["Berserk", "Monster", "Vagabond"]);
    expect(nomes()).toEqual(nomes());
  });
});

describe("agrupado por mês", () => {
  const estante = [
    obra({ id: "1", name: "Berserk", created_at: "2026-08-02T12:00:00.000Z" }),
    obra({ id: "2", name: "Frieren", created_at: "2026-08-20T12:00:00.000Z" }),
    obra({ id: "3", name: "Monster", created_at: "2026-06-05T12:00:00.000Z" }),
    obra({ id: "4", name: "Vagabond", created_at: "2025-12-31T12:00:00.000Z" }),
  ];

  it("um grupo por mês, do mais recente para o mais antigo", () => {
    const m = diarioPorMes(estante);
    expect(m.map((x) => x.mes)).toEqual(["2026-08", "2026-06", "2025-12"]);
    expect(m[0].eventos).toHaveLength(2);
    expect(m[0].label).toBe("agosto de 2026");
  });

  // Meses SEM evento não entram — ao contrário do gráfico de colunas,
  // que precisa do buraco. Aqui o buraco não diz nada: um mês em que
  // você não começou nem terminou nada não é um mês em que você não
  // leu, porque continuar lendo não gera evento.
  it("mês sem evento não vira grupo vazio", () => {
    expect(diarioPorMes(estante).map((x) => x.mes)).not.toContain("2026-07");
  });

  it("o limite corta em meses inteiros, não no meio de um", () => {
    const m = diarioPorMes(estante, 2);
    expect(m).toHaveLength(2);
    expect(m[0].eventos).toHaveLength(2);
    expect(m[1].mes).toBe("2026-06");
  });

  it("limite zero ou ausente traz tudo", () => {
    expect(diarioPorMes(estante, 0)).toHaveLength(3);
    expect(diarioPorMes(estante)).toHaveLength(3);
  });

  it("estante vazia não vira mês nenhum", () => {
    expect(diarioPorMes([])).toEqual([]);
  });
});

// ---------- a língua do tipo ----------
// "terminou a 2ª leitura" num dorama está errado do mesmo jeito que
// "Reler" estaria. É a mesma tabela do resto do app.
describe("cada tipo fala a sua língua", () => {
  const ev = (tipo, n, obraTipo) => ({ tipo, n, obra: obra({ tipo: obraTipo }) });

  it("mangá e livro leem; o resto vê", () => {
    expect(fraseDoEvento(ev("comecou", 1, "manga"))).toBe("começou a ler");
    expect(fraseDoEvento(ev("comecou", 1, "livro"))).toBe("começou a ler");
    for (const t of ["anime", "serie", "dorama", "filme"]) {
      expect(fraseDoEvento(ev("comecou", 1, t))).toBe("começou a ver");
    }
  });

  // O "de" no fim é parte da frase: a tela só encosta o nome da obra
  // depois dela. Sem ele saía "terminou a 2ª leitura Berserk".
  it("o recomeço conta a vez, na palavra do tipo, e liga com 'de'", () => {
    expect(fraseDoEvento(ev("recomecou", 2, "manga"))).toBe("começou a 2ª leitura de");
    expect(fraseDoEvento(ev("recomecou", 3, "anime"))).toBe("começou a 3ª vez de");
  });

  // Numerar o primeiro término deixaria "1ª" em toda obra terminada —
  // ruído, e o que interessa é justamente o que destoa.
  it("o primeiro término não leva número; os outros sim", () => {
    expect(fraseDoEvento(ev("terminou", 1, "manga"))).toBe("terminou");
    expect(fraseDoEvento(ev("terminou", 2, "manga"))).toBe("terminou a 2ª leitura de");
    expect(fraseDoEvento(ev("terminou", 2, "dorama"))).toBe("terminou a 2ª vez de");
  });

  it("obra sem tipo cai em mangá, que é o default da coluna", () => {
    expect(fraseDoEvento({ tipo: "comecou", n: 1, obra: { name: "X" } })).toBe("começou a ler");
  });
});

describe("o resumo do mês", () => {
  const ev = (tipo) => ({ tipo });

  it("junta começos e términos numa linha", () => {
    expect(resumoDoMes([ev("comecou"), ev("comecou"), ev("terminou")])).toBe(
      "2 começos · 1 terminada"
    );
  });

  it("recomeço conta como começo", () => {
    expect(resumoDoMes([ev("comecou"), ev("recomecou")])).toBe("2 começos");
  });

  it("o singular é singular", () => {
    expect(resumoDoMes([ev("comecou")])).toBe("1 começo");
    expect(resumoDoMes([ev("terminou")])).toBe("1 terminada");
    expect(resumoDoMes([ev("terminou"), ev("terminou")])).toBe("2 terminadas");
  });

  it("mês sem nada não vira texto solto", () => {
    expect(resumoDoMes([])).toBe("");
    expect(resumoDoMes(null)).toBe("");
  });
});

describe("nomeDoMes", () => {
  it("mês por extenso com o ano", () => {
    expect(nomeDoMes("2026-01")).toBe("janeiro de 2026");
    expect(nomeDoMes("2026-03")).toBe("março de 2026");
    expect(nomeDoMes("2025-12")).toBe("dezembro de 2025");
  });

  it("chave estranha volta como veio em vez de virar undefined", () => {
    expect(nomeDoMes("2026-13")).toBe("2026-13");
    expect(nomeDoMes("")).toBe("");
  });
});

// ---------- O título ----------
// Era "O que você andou lendo", fixo no JSX. Num diário que lista anime,
// série e dorama o cabeçalho contradizia as próprias linhas abaixo, que
// já diziam "começou a VER".
describe("o título do diário", () => {
  const ev = (tipo) => ({ tipo: "comecou", n: 1, obra: { id: tipo, tipo }, quando: "2026-01-01" });

  it("só coisa de ler: lendo", () => {
    expect(tituloDoDiario([ev("manga"), ev("livro")])).toBe("O que você andou lendo");
  });

  it("só coisa de ver: vendo", () => {
    expect(tituloDoDiario([ev("anime"), ev("serie"), ev("filme"), ev("dorama")])).toBe(
      "O que você andou vendo"
    );
  });

  // O caso do autor: o diário dele tem mangá e anime no mesmo mês.
  it("os dois: lendo e vendo", () => {
    expect(tituloDoDiario([ev("manga"), ev("anime")])).toBe("O que você andou lendo e vendo");
  });

  // Sem obra nenhuma não há o que afirmar, e "lendo" é a palavra que o
  // app já usava.
  it("diário vazio não quebra e não inventa", () => {
    expect(tituloDoDiario([])).toBe("O que você andou lendo");
    expect(tituloDoDiario(null)).toBe("O que você andou lendo");
  });

  it("obra sem tipo cai em mangá, como o resto do app", () => {
    expect(tituloDoDiario([{ tipo: "comecou", obra: {} }])).toBe("O que você andou lendo");
  });
});
