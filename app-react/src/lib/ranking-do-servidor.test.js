import { describe, expect, it } from "vitest";
import { montarRanking, montarRankingDeResumos } from "./ranking";
import { totalLidoDeTipos } from "./helpers";

// ---------- somar no banco, e não no navegador ----------
// `montarRanking` recebe a ESTANTE INTEIRA de cada pessoa. Isso
// significava baixar toda obra de todo amigo — 30 amigos de 200 obras
// são 6.000 linhas — para produzir 30 números.
//
// O que este arquivo guarda é que os DOIS caminhos dão a mesma resposta:
// se divergirem, o ranking muda de valor conforme o banco tenha ou não a
// função, que é o pior tipo de bug para alguém relatar.

const obra = (chapter, extra = {}) => ({
  chapter,
  status: "lendo",
  tipo: "manga",
  updated_at: new Date().toISOString(),
  ...extra,
});

const NOMES = { amigo1: { nome: "Jão" }, amigo2: { nome: "Duller" } };

describe("a frase de unidades a partir de somas", () => {
  it("mangá vira cap.", () => {
    expect(totalLidoDeTipos({ manga: 494 })).toBe("494 cap.");
  });

  // Série, dorama e anime compartilham "ep." — as somas se juntam.
  it("tipos com a mesma unidade somam juntos", () => {
    expect(totalLidoDeTipos({ serie: 40, anime: 22 })).toBe("62 ep.");
  });

  it("unidades diferentes viram uma frase só, na ordem de TIPOS", () => {
    expect(totalLidoDeTipos({ serie: 62, manga: 494 })).toBe("494 cap. · 62 ep.");
  });

  // Um "0 cap." não informa nada, e a tela o esconde.
  it("zero não aparece", () => {
    expect(totalLidoDeTipos({ manga: 0 })).toBe("");
    expect(totalLidoDeTipos({})).toBe("");
    expect(totalLidoDeTipos(null)).toBe("");
  });

  // Tipo que o app ainda não conhece não pode sumir do total nem
  // estourar: cai na unidade padrão.
  it("tipo desconhecido não some nem quebra", () => {
    expect(totalLidoDeTipos({ tipoNovo: 10 })).toBe("10 cap.");
  });
});

describe("os dois caminhos dão o mesmo ranking", () => {
  const minhas = [obra(100), obra(50, { status: "finalizado" })];
  const estantes = {
    amigo1: [obra(300), obra(200, { status: "finalizado" })],
    amigo2: [obra(10)],
  };
  // O que o `resumo_dos_amigos` devolveria para as mesmas estantes.
  const resumos = {
    amigo1: { obras: 2, caps: 500, finalizadas: 1, ativas: 2, porTipo: { manga: 500 } },
    amigo2: { obras: 1, caps: 10, finalizadas: 0, ativas: 1, porTipo: { manga: 10 } },
  };

  const doNavegador = montarRanking({ ...estantes, eu: minhas }, NOMES, "eu");
  const doServidor = montarRankingDeResumos(resumos, minhas, NOMES, "eu");

  it("mesma ordem e mesmas posições", () => {
    expect(doServidor.map((l) => [l.uid, l.pos])).toEqual(doNavegador.map((l) => [l.uid, l.pos]));
  });

  it.each(["obras", "caps", "finalizadas", "ativas", "lido", "nome", "eu"])(
    "mesmo %s em cada linha",
    (campo) => {
      expect(doServidor.map((l) => l[campo])).toEqual(doNavegador.map((l) => l[campo]));
    }
  );

  it("a sua linha sai da memória, e é marcada como sua", () => {
    const eu = doServidor.find((l) => l.eu);
    expect(eu.uid).toBe("eu");
    expect(eu.nome).toBe("Você");
    expect(eu.caps).toBe(150);
  });
});

// A posição sai do TOTAL, não da ordem na lista. Pelo índice, dois
// empatados recebiam 🥇 e 🥈 — numa tela que existe para comparar, é o
// que não pode errar. A correção não pode se perder no caminho novo.
describe("empate", () => {
  it("dois com o mesmo total ocupam a mesma posição, e o seguinte pula", () => {
    const r = montarRankingDeResumos(
      {
        a: { obras: 1, caps: 100, finalizadas: 0, ativas: 0, porTipo: { manga: 100 } },
        b: { obras: 1, caps: 100, finalizadas: 0, ativas: 0, porTipo: { manga: 100 } },
        c: { obras: 1, caps: 50, finalizadas: 0, ativas: 0, porTipo: { manga: 50 } },
      },
      [],
      {},
      "eu"
    );
    const pos = Object.fromEntries(r.map((l) => [l.uid, l.pos]));
    expect(pos.a).toBe(1);
    expect(pos.b).toBe(1);
    expect(pos.c, "o seguinte devia pular para 3").toBe(3);
  });
});

describe("sem amigos", () => {
  it("sobra só a sua linha", () => {
    const r = montarRankingDeResumos({}, [obra(5)], {}, "eu");
    expect(r).toHaveLength(1);
    expect(r[0].eu).toBe(true);
  });

  it("e sem estante nenhuma não estoura", () => {
    expect(() => montarRankingDeResumos(null, null, {}, "eu")).not.toThrow();
  });
});
