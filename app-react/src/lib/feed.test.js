import { describe, it, expect } from "vitest";
import { agruparFeed, cursorDe, temMais, fraseDoFeed, AGRUPAVEIS } from "./feed";
import { tipoDe } from "./helpers";

let n = 0;
// `obras` vem junto porque é assim que a consulta devolve: o join com
// obras é frouxo, e a chave só some (vira null) quando a RLS esconde a
// obra. Uma fábrica sem ela testaria uma forma que o banco nunca manda.
const ev = (p = {}) => ({
  id: `e${++n}`,
  user_id: "u1",
  tipo: "adicionou",
  obra_id: "o1",
  obras: { id: "o1", name: "Obra", tipo: "manga", cover_url: null },
  dados: {},
  created_at: "2026-08-06T15:00:00.000Z",
  ...p,
});

// As datas dos testes usam meio-dia UTC de propósito, salvo quando o
// teste é justamente sobre a virada do dia: às 12h UTC nenhum fuso
// plausível cai em outro dia, então o agrupamento não depende de onde a
// máquina que roda os testes está.
const meioDia = (dia) => `${dia}T12:00:00.000Z`;

describe("evento único", () => {
  it("vira uma linha com o evento dentro", () => {
    const [l] = agruparFeed([ev({ tipo: "finalizou" })]);
    expect(l.n).toBe(1);
    expect(l.tipo).toBe("finalizou");
    // sempre lista, mesmo com um só: a tela não precisa de dois caminhos
    expect(l.eventos).toHaveLength(1);
  });

  it("lista vazia, nula e com buraco não quebram", () => {
    expect(agruparFeed([])).toEqual([]);
    expect(agruparFeed(null)).toEqual([]);
    expect(agruparFeed([null, undefined, { id: "x" }])).toEqual([]);
  });
});

// ---------- muitos eventos da MESMA obra ----------
// O caso que a regra clássica descreve. Aqui ele quase não existe,
// porque não geramos evento por capítulo — mas favoritar e desfavoritar
// a mesma obra várias vezes num dia é real.
describe("muitos eventos da mesma obra", () => {
  it("viram uma linha só quando o tipo é de acumular", () => {
    const linhas = agruparFeed([
      ev({ tipo: "favoritou", obra_id: "o1" }),
      ev({ tipo: "favoritou", obra_id: "o1" }),
      ev({ tipo: "favoritou", obra_id: "o1" }),
    ]);
    expect(linhas).toHaveLength(1);
    expect(linhas[0].n).toBe(3);
  });

  // Terminar uma obra é o evento mais raro e mais comentável do app.
  // "Finalizou 3 obras hoje" esconde justamente o que interessa: quais.
  it("mas finalizar nunca se agrupa, nem da mesma obra", () => {
    const linhas = agruparFeed([
      ev({ tipo: "finalizou", obra_id: "o1" }),
      ev({ tipo: "finalizou", obra_id: "o1" }),
    ]);
    expect(linhas).toHaveLength(2);
  });

  it("os tipos que se agrupam são só dois, e é decisão consciente", () => {
    expect([...AGRUPAVEIS].sort()).toEqual(["adicionou", "favoritou"]);
    for (const tipo of ["iniciou", "finalizou", "avaliou", "releu", "resenhou", "listou"]) {
      expect(agruparFeed([ev({ tipo }), ev({ tipo })])).toHaveLength(2);
    }
  });
});

// ---------- muitos eventos de obras DIFERENTES ----------
// O volume real deste app: importar uma lista, ou passar a tarde
// cadastrando o que já se lia.
describe("muitos eventos de obras diferentes", () => {
  it("doze 'adicionou' do mesmo dia viram uma linha de doze", () => {
    const linhas = agruparFeed(
      Array.from({ length: 12 }, (_, i) => ev({ tipo: "adicionou", obra_id: `o${i}` }))
    );
    expect(linhas).toHaveLength(1);
    expect(linhas[0].n).toBe(12);
    // os doze continuam acessíveis: a tela pode listar os nomes
    expect(new Set(linhas[0].eventos.map((e) => e.obra_id)).size).toBe(12);
  });

  it("de pessoas diferentes nunca se juntam", () => {
    const linhas = agruparFeed([
      ev({ user_id: "u1", tipo: "adicionou" }),
      ev({ user_id: "u2", tipo: "adicionou" }),
      ev({ user_id: "u1", tipo: "adicionou" }),
    ]);
    expect(linhas).toHaveLength(3);
  });

  // Juntar salteado teria de tirar um evento do lugar dele na ordem, e
  // a linha do tempo deixaria de ser uma linha do tempo.
  it("só se junta o que está encostado", () => {
    const linhas = agruparFeed([
      ev({ tipo: "adicionou" }),
      ev({ tipo: "finalizou" }),
      ev({ tipo: "adicionou" }),
    ]);
    expect(linhas.map((l) => `${l.tipo}:${l.n}`)).toEqual([
      "adicionou:1",
      "finalizou:1",
      "adicionou:1",
    ]);
  });

  it("a ordem que veio do banco é preservada", () => {
    const linhas = agruparFeed([
      ev({ tipo: "finalizou", created_at: meioDia("2026-08-06") }),
      ev({ tipo: "adicionou", created_at: meioDia("2026-08-05") }),
      ev({ tipo: "iniciou", created_at: meioDia("2026-08-04") }),
    ]);
    expect(linhas.map((l) => l.tipo)).toEqual(["finalizou", "adicionou", "iniciou"]);
  });
});

// ---------- a virada do dia, no fuso de quem lê ----------
describe("dias diferentes não se juntam", () => {
  it("mesmo tipo, mesma pessoa, dias diferentes: duas linhas", () => {
    const linhas = agruparFeed([
      ev({ tipo: "adicionou", created_at: meioDia("2026-08-06") }),
      ev({ tipo: "adicionou", created_at: meioDia("2026-08-05") }),
    ]);
    expect(linhas).toHaveLength(2);
    expect(linhas[0].dia).toBe("2026-08-06");
    expect(linhas[1].dia).toBe("2026-08-05");
  });

  // O motivo de nunca usar `toISOString().slice(0,10)`: às 22h de terça
  // no Brasil (UTC-3) o relógio de UTC já marca quarta. Duas leituras da
  // mesma noite cairiam em dias diferentes e o feed partiria a noite de
  // alguém em dois. Este teste fixa o fuso para não depender de onde a
  // máquina está — ver lib/datas.js.
  it("a virada usa o relógio de quem lê, não o de UTC", () => {
    const tz = process.env.TZ;
    process.env.TZ = "America/Sao_Paulo";
    try {
      // 22h e 23h de 6/ago no Brasil = 01h e 02h de 7/ago em UTC
      const linhas = agruparFeed([
        ev({ tipo: "adicionou", created_at: "2026-08-07T02:00:00.000Z" }),
        ev({ tipo: "adicionou", created_at: "2026-08-07T01:00:00.000Z" }),
      ]);
      // pelo relógio de UTC seriam o mesmo dia (7), e pelo de quem lê
      // também são o mesmo dia (6) — o que não pode é o agrupamento
      // depender de qual dos dois
      expect(linhas).toHaveLength(1);
      expect(linhas[0].dia).toBe(new Date("2026-08-07T02:00:00.000Z").getFullYear() + "-08-06");
    } finally {
      process.env.TZ = tz;
    }
  });
});

// ---------- o cursor ----------
describe("o cursor sai do último EVENTO, não da última linha", () => {
  // A linha agrupada representa vários. Usar o primeiro deles mandaria o
  // banco devolver de novo os outros do mesmo grupo.
  it("aponta para o evento mais antigo da página", () => {
    const pagina = [
      ev({ id: "a", created_at: meioDia("2026-08-06") }),
      ev({ id: "b", created_at: meioDia("2026-08-06") }),
      ev({ id: "c", created_at: meioDia("2026-08-05") }),
    ];
    expect(cursorDe(pagina)).toEqual({ id: "c", created_at: meioDia("2026-08-05") });
  });

  it("página vazia não tem cursor", () => {
    expect(cursorDe([])).toBe(null);
    expect(cursorDe(null)).toBe(null);
  });

  it("evento sem id ou sem data não vira cursor quebrado", () => {
    expect(cursorDe([{ created_at: meioDia("2026-08-06") }])).toBe(null);
    expect(cursorDe([{ id: "x" }])).toBe(null);
  });
});

describe("saber se há mais página", () => {
  // Conta EVENTOS e não linhas: vinte eventos que viraram três linhas
  // ainda são uma página cheia, e parar aí deixaria o feed curto.
  it("página cheia de eventos pede mais, mesmo virando poucas linhas", () => {
    const pagina = Array.from({ length: 20 }, () => ev({ tipo: "adicionou" }));
    expect(agruparFeed(pagina)).toHaveLength(1);
    expect(temMais(pagina, 20)).toBe(true);
  });

  it("página incompleta é o fim", () => {
    expect(temMais([ev(), ev()], 20)).toBe(false);
    expect(temMais([], 20)).toBe(false);
    expect(temMais(null, 20)).toBe(false);
  });
});

// ---------- a frase ----------
describe("o que cada linha diz", () => {
  const linha = (tipo, p = {}) => ({
    tipo,
    n: p.n || 1,
    eventos: [{ dados: p.dados || {} }],
  });
  const manga = tipoDe({ tipo: "manga" });
  const anime = tipoDe({ tipo: "anime" });

  it("iniciou fala a língua do tipo", () => {
    expect(fraseDoFeed(linha("iniciou"), manga)).toEqual({ acao: "começou a ler", comObra: true });
    expect(fraseDoFeed(linha("iniciou"), anime)).toEqual({ acao: "começou a ver", comObra: true });
  });

  it("finalizou serve para os seis tipos", () => {
    expect(fraseDoFeed(linha("finalizou"), anime).acao).toBe("terminou");
  });

  // A nota é o assunto da linha; sem ela sobraria "avaliou", que não
  // conta nada que o feed já não tenha contado.
  it("avaliou traz a nota", () => {
    expect(fraseDoFeed(linha("avaliou", { dados: { nota: 9 } }), manga).acao).toBe("deu 9 para");
  });

  it("releu conta a vez, na palavra do tipo", () => {
    expect(fraseDoFeed(linha("releu", { dados: { n: 3 } }), manga).acao).toBe(
      "começou a 3ª leitura de"
    );
    expect(fraseDoFeed(linha("releu", { dados: { n: 2 } }), anime).acao).toBe(
      "começou a 2ª vez de"
    );
  });

  // `dados` pode vir vazio de uma versão antiga do app ou de uma linha
  // que a fila mandou sem ele. Melhor "2ª" do que "undefinedª".
  it("releu sem número não vira 'undefinedª'", () => {
    expect(fraseDoFeed(linha("releu"), manga).acao).toBe("começou a 2ª leitura de");
  });

  // "adicionou 12 obras Berserk" não é frase.
  it("a linha agrupada se basta, sem nome de obra depois", () => {
    expect(fraseDoFeed(linha("adicionou", { n: 12 }), manga)).toEqual({
      acao: "adicionou 12 obras",
      comObra: false,
    });
    expect(fraseDoFeed(linha("favoritou", { n: 3 }), manga)).toEqual({
      acao: "favoritou 3 obras",
      comObra: false,
    });
  });

  // resenhou é a linha certa; conquistou é o único tipo que o banco
  // aceita e esta versão do app ainda não conhece — uma linha sem graça
  // é melhor do que uma linha em branco no meio do feed.
  it("resenhou tem frase própria", () => {
    expect(fraseDoFeed(linha("resenhou"), manga).acao).toBe("resenhou");
  });

  it("tipo que o app ainda não conhece não vira linha vazia", () => {
    expect(fraseDoFeed(linha("conquistou"), manga).acao).toBeTruthy();
  });

  // Post livre: sem verbo e sem obra — o texto do post É a frase, não
  // uma legenda em cima dela. `acao` vazia é o sinal para a tela pular
  // a linha "Fulano ___".
  it("postou não tem verbo nem obra: o texto é a frase", () => {
    expect(fraseDoFeed(linha("postou"), manga)).toEqual({ acao: "", comObra: false });
  });

  it("sem o tipo da obra, cai em mangá — o default da coluna", () => {
    expect(fraseDoFeed(linha("iniciou"), null).acao).toBe("começou a ler");
  });
});
