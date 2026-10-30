import { describe, it, expect } from "vitest";
import {
  MOLDURAS,
  IDS_DAS_MOLDURAS,
  molduraPorId,
  molduraLiberada,
  moldurasDisponiveis,
  moldurasNaGrade,
  molduraEmUso,
  progressoDaMoldura,
  requisitoEmTexto,
  CONQUISTAS_EXIGIDAS,
  TODAS_AS_CONQUISTAS,
} from "./molduras";

// Uma leitura por dia, `dias` dias seguidos, terminando ontem. O
// `melhorStreak` anda por dia de calendário local.
const seguidos = (dias) => {
  const saida = [];
  for (let i = 1; i <= dias; i++) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    saida.push({ created_at: d.toISOString(), delta: 1 });
  }
  return saida;
};

describe("o catálogo é coerente consigo mesmo", () => {
  it("nenhum id repetido", () => {
    expect(IDS_DAS_MOLDURAS.length).toBe(new Set(IDS_DAS_MOLDURAS).size);
  });

  it("os ids são minúsculos, sem acento e sem espaço", () => {
    expect(IDS_DAS_MOLDURAS.filter((id) => !/^[a-z0-9-]+$/.test(id))).toEqual([]);
  });

  // ---------- um requisito quebrado tranca a moldura para sempre ----------
  // E em silêncio: `conquistaPorId` devolve `null`, o `molduraLiberada`
  // responde `false`, e ninguém nunca ganha aquela moldura. É o tipo de
  // defeito que só aparece quando alguém pergunta "por que essa nunca
  // libera?" — meses depois.
  it("toda conquista exigida existe", () => {
    const fantasmas = CONQUISTAS_EXIGIDAS.filter((id) => !TODAS_AS_CONQUISTAS.includes(id));
    expect(fantasmas, "moldura pedindo conquista que não existe").toEqual([]);
  });

  it("toda moldura tem um requisito de um tipo só", () => {
    for (const m of MOLDURAS) {
      const { conquista, streak, cortesia } = m.requisito;
      const tipos = [conquista, streak, cortesia].filter(Boolean).length;
      expect(tipos, `${m.id} tem dois requisitos ou nenhum`).toBe(1);
    }
  });

  it("id desconhecido devolve nulo", () => {
    expect(molduraPorId("dourada-lendaria")).toBeNull();
    expect(molduraPorId(null)).toBeNull();
  });
});

describe("liberar por conquista", () => {
  it("a Anel abre com a primeira obra", () => {
    expect(moldurasDisponiveis({ totalObras: 1 }, [])).toContain("anel");
  });

  it("e não abre com estante vazia", () => {
    expect(moldurasDisponiveis({ totalObras: 0 }, [])).not.toContain("anel");
  });

  // Sem stats, NADA libera. O padrão de quem ainda não foi medido é
  // "nada desbloqueado", nunca "tudo liberado" — o mesmo lado de errar
  // que o `idsDesbloqueados`.
  it("sem stats não libera nada por conquista", () => {
    const disponiveis = moldurasDisponiveis(null, []);
    for (const m of MOLDURAS) {
      if (m.requisito.conquista) expect(disponiveis).not.toContain(m.id);
    }
  });
});

// ---------- a Soneca e o Inverno só vêm de presente ----------
// São as molduras da Kuromi e da Beatrice, que o dono quer só para si
// (ver lib/molduras.js): nenhuma conquista nem sequência as libera, e
// elas nem aparecem na grade de quem não as ganhou.
describe.each(["soneca", "inverno"])("a moldura de presente %s", (id) => {
  const tudo = {
    totalObras: 999,
    diasEstante: 9999,
    coruja: true,
    fezBackup: true,
  };

  it("não abre com conquista nem sequência nenhuma", () => {
    expect(moldurasDisponiveis(tudo, seguidos(120))).not.toContain(id);
  });

  it("abre com a cortesia", () => {
    expect(moldurasDisponiveis(null, [], [id])).toContain(id);
  });

  it("some da grade de quem não a tem, e só ela e a outra de presente", () => {
    const sem = moldurasNaGrade([]).map((m) => m.id);
    expect(sem).not.toContain(id);
    expect(sem).toHaveLength(MOLDURAS.length - 2);
    const com = moldurasNaGrade([id]).map((m) => m.id);
    expect(com).toContain(id);
    expect(com).toHaveLength(MOLDURAS.length - 1);
  });

  it("não tem barra de quanto falta, e diz que é presente", () => {
    const m = MOLDURAS.find((m) => m.id === id);
    expect(progressoDaMoldura(m, tudo, [])).toBeNull();
    expect(requisitoEmTexto(m)).toBe("Só de presente");
  });

  it("escolhida sem a cortesia não é desenhada no avatar do dono", () => {
    expect(molduraEmUso(id, tudo, seguidos(120))).toBeNull();
    expect(molduraEmUso(id, tudo, [], [id])).toBe(id);
  });
});

describe("liberar por sequência", () => {
  // ---------- a MELHOR sequência, e não a atual ----------
  // A atual quebra quando a pessoa passa um dia sem ler. Uma moldura que
  // sumisse por isso seria punição por tirar folga — o contrário do que
  // ela celebra.
  it("sete dias seguidos abrem a Tracejada", () => {
    expect(moldurasDisponiveis({}, seguidos(7))).toContain("tracejada");
  });

  it("seis não abrem", () => {
    expect(moldurasDisponiveis({}, seguidos(6))).not.toContain("tracejada");
  });

  it("a sequência quebrada hoje NÃO derruba a moldura", () => {
    // Sete dias seguidos que terminaram há muito tempo: a sequência
    // atual é zero, o recorde continua sete.
    const antigos = [];
    for (let i = 40; i < 47; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      antigos.push({ created_at: d.toISOString(), delta: 1 });
    }
    expect(moldurasDisponiveis({}, antigos)).toContain("tracejada");
  });

  it("sem leituras não libera sequência nenhuma", () => {
    const disponiveis = moldurasDisponiveis({}, []);
    for (const m of MOLDURAS) {
      if (m.requisito.streak) expect(disponiveis).not.toContain(m.id);
    }
  });
});

// ---------- o banco guarda a escolha; o direito é recalculado ----------
// Mesma regra do `tituloEmUso`. Apagar obras derruba "Colecionador" e
// com ele a Grade — e a escolha continua gravada, para voltar
// sozinha se a obra voltar.
describe("uma moldura não sobrevive ao que a justificava", () => {
  it("escolhida e liberada: desenha", () => {
    expect(molduraEmUso("anel", { totalObras: 1 }, [])).toBe("anel");
  });

  it("escolhida e NÃO liberada: cai no padrão", () => {
    expect(molduraEmUso("anel", { totalObras: 0 }, [])).toBeNull();
  });

  it("id que não existe: cai no padrão, e não estoura", () => {
    expect(molduraEmUso("dourada-lendaria", { totalObras: 99 }, [])).toBeNull();
  });

  it("sem escolha: nulo", () => {
    expect(molduraEmUso(null, { totalObras: 99 }, [])).toBeNull();
  });
});

describe("o que falta para liberar", () => {
  it("por sequência, conta os dias", () => {
    const p = progressoDaMoldura(
      MOLDURAS.find((m) => m.id === "tracejada"),
      {},
      seguidos(3)
    );
    expect(p).toEqual({ atual: 3, alvo: 7, pct: 43 });
  });

  // Passar do alvo não mostra "9/7": o número é o que falta, não o
  // placar.
  it("não passa do alvo", () => {
    const p = progressoDaMoldura(
      MOLDURAS.find((m) => m.id === "tracejada"),
      {},
      seguidos(9)
    );
    expect(p.atual).toBe(7);
    expect(p.pct).toBe(100);
  });

  it("por conquista, usa o progresso dela", () => {
    const p = progressoDaMoldura(
      MOLDURAS.find((m) => m.id === "pontilhada"),
      { totalObras: 4 },
      []
    );
    expect(p).toEqual({ atual: 4, alvo: 10, pct: 40 });
  });

  it("a frase do requisito sai da própria conquista", () => {
    expect(requisitoEmTexto(MOLDURAS.find((m) => m.id === "anel"))).toBe(
      "Primeira página: Adicione sua primeira obra"
    );
    expect(requisitoEmTexto(MOLDURAS.find((m) => m.id === "chama"))).toBe(
      "100 dias seguidos de leitura"
    );
  });
});

describe("a ordem do catálogo é do mais fácil ao mais difícil", () => {
  // Quem abre a grade vê primeiro o que consegue. Uma grade que começa
  // pelo impossível parece um muro.
  it("a primeira é a mais barata", () => {
    expect(MOLDURAS[0].id).toBe("anel");
  });

  it("quem tem pouco vê as primeiras liberadas, e não as últimas", () => {
    const disponiveis = moldurasDisponiveis({ totalObras: 1 }, []);
    const posicoes = disponiveis.map((id) => IDS_DAS_MOLDURAS.indexOf(id));
    expect(Math.max(...posicoes)).toBeLessThan(MOLDURAS.length - 1);
  });
});

describe("molduraLiberada, caso a caso", () => {
  it.each(MOLDURAS.map((m) => [m.id, m]))(
    "%s fica trancada com estante vazia e sem leituras",
    (_id, m) => {
      expect(molduraLiberada(m, { totalObras: 0, totalCaps: 0 }, [])).toBe(false);
    }
  );
});

// ---------- a cortesia do painel (supabase/molduras-cedidas.sql) ----------
describe("a moldura cedida vale como liberada", () => {
  const sombra = molduraPorId("sombra");
  const chama = molduraPorId("chama");

  it("sem conquista nem sequência, a cedida abre", () => {
    expect(molduraLiberada(sombra, {}, [])).toBe(false);
    expect(molduraLiberada(sombra, {}, [], ["sombra"])).toBe(true);
    expect(molduraLiberada(chama, {}, [], ["chama"])).toBe(true);
  });

  it("ceder uma não abre as outras", () => {
    expect(molduraLiberada(chama, {}, [], ["sombra"])).toBe(false);
  });

  it("sem a lista (ou com lixo no lugar), vale a regra de antes", () => {
    for (const cedidas of [undefined, null, "sombra", {}]) {
      expect(molduraLiberada(sombra, {}, [], cedidas)).toBe(false);
    }
  });

  it("as dez cedidas: todas disponíveis, e a guardada é desenhada", () => {
    expect(moldurasDisponiveis({}, [], IDS_DAS_MOLDURAS)).toEqual(IDS_DAS_MOLDURAS);
    expect(molduraEmUso("sombra", {}, [])).toBeNull();
    expect(molduraEmUso("sombra", {}, [], ["sombra"])).toBe("sombra");
  });

  it("um id cedido que não existe no catálogo não vira moldura", () => {
    expect(molduraEmUso("dourada-lendaria", {}, [], ["dourada-lendaria"])).toBeNull();
    expect(moldurasDisponiveis({}, [], ["dourada-lendaria"])).toEqual([]);
  });
});
