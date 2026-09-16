import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { maiorMaratona, obrasDoDia, totalPorDia } from "./maratona";

// ---------- a mesma conta, em dois lugares ----------
// A oficial é a `estatisticas_publicas` do banco; esta é a que responde
// enquanto a função não existe. O `maratona.js` explica por que as duas
// existem — aqui o que se guarda é que elas BATEM.
//
// A fixture é escrita em hora LOCAL de propósito: `diaLocal()` usa o
// relógio de quem abre o app, então construir a data com `new Date(ano,
// mes, dia, hora)` é o que torna o teste independente do fuso da máquina
// que o roda. Escrevendo "2026-01-04T12:00:00Z" o teste passaria no CI
// em UTC e falharia no relógio de quem mora em Tóquio.
const em = (ano, mes, dia, hora) => new Date(ano, mes - 1, dia, hora).toISOString();

// ---------- por que ESTES números ----------
// 04/01 e 05/01 somam 12 os dois. O desempate é a regra fácil de
// escrever diferente dos dois lados, e é ela que este par prova: fica
// com o dia MAIS RECENTE (`order by total desc, dia desc` no SQL).
const FIXTURE = [
  { obra_id: "a", delta: 5, created_at: em(2026, 1, 4, 12) },
  { obra_id: "b", delta: 7, created_at: em(2026, 1, 4, 18) },
  { obra_id: "a", delta: 12, created_at: em(2026, 1, 5, 12) },
  { obra_id: "a", delta: 3, created_at: em(2026, 1, 6, 12) },
];

describe("a fixture é a mesma dos dois lados", () => {
  // Não é o teste da conta: é o teste de que o gêmeo do banco não ficou
  // para trás. Alguém que mude a regra do desempate no SQL e esqueça o
  // JS (ou o contrário) esbarra aqui.
  const provas = readFileSync(
    resolve(process.cwd(), "..", "supabase", "instalacao", "provas.sql"),
    "utf8"
  );
  const bloco = provas.slice(provas.indexOf("-- ---------- 13)"));

  it("o provas.sql usa os mesmos deltas e dias", () => {
    for (const pedaco of [
      "5, '2026-01-04T12:00:00Z'",
      "7, '2026-01-04T18:00:00Z'",
      "12, '2026-01-05T12:00:00Z'",
      "3, '2026-01-06T12:00:00Z'",
    ]) {
      expect(bloco, `a fixture do banco mudou e a do app não: ${pedaco}`).toContain(pedaco);
    }
  });

  it("o provas.sql espera os mesmos números", () => {
    expect(bloco).toContain("<> 12 then");
    expect(bloco).toContain("<> '2026-01-05' then");
  });
});

describe("totalPorDia", () => {
  it("soma o delta, e não conta linhas", () => {
    const por = totalPorDia(FIXTURE);
    expect(por.get("2026-01-04")).toBe(12);
    expect(por.get("2026-01-05")).toBe(12);
    expect(por.get("2026-01-06")).toBe(3);
  });

  it("linha sem delta legível não entra", () => {
    const por = totalPorDia([{ delta: "x", created_at: em(2026, 1, 4, 12) }]);
    expect(por.get("2026-01-04")).toBe(undefined);
  });
});

describe("maiorMaratona", () => {
  it("o empate fica com o dia mais recente", () => {
    expect(maiorMaratona(FIXTURE)).toEqual({ total: 12, dia: "2026-01-05" });
  });

  it("sem empate, o maior total vence", () => {
    const leituras = [
      { delta: 40, created_at: em(2026, 1, 4, 12) },
      { delta: 3, created_at: em(2026, 1, 9, 12) },
    ];
    expect(maiorMaratona(leituras)).toEqual({ total: 40, dia: "2026-01-04" });
  });

  // O mesmo formato que a RPC devolve para quem nunca marcou capítulo:
  // `maior_maratona = 0` e `maior_maratona_dia = null`. Duas formas de
  // vazio dariam dois caminhos na tela.
  it("sem leitura nenhuma devolve zero e dia nulo", () => {
    expect(maiorMaratona([])).toEqual({ total: 0, dia: null });
    expect(maiorMaratona(null)).toEqual({ total: 0, dia: null });
  });

  // O `having sum(delta) > 0` do SQL. Em tese não acontece (a tabela tem
  // `delta > 0`), mas a constraint é `NOT VALID` e nunca foi conferida
  // contra o que já estava lá.
  it("dia que soma zero ou menos não vira maratona", () => {
    const leituras = [
      { delta: -5, created_at: em(2026, 1, 4, 12) },
      { delta: 5, created_at: em(2026, 1, 4, 18) },
      { delta: 2, created_at: em(2026, 1, 5, 12) },
    ];
    expect(maiorMaratona(leituras)).toEqual({ total: 2, dia: "2026-01-05" });
  });
});

describe("obrasDoDia", () => {
  const obras = [
    { id: "a", name: "Berserk" },
    { id: "b", name: "Vinland Saga" },
  ];

  it("da que mais rendeu para a que menos", () => {
    const itens = obrasDoDia(FIXTURE, obras, "2026-01-04");
    expect(itens.map((x) => [x.obra.name, x.total])).toEqual([
      ["Vinland Saga", 7],
      ["Berserk", 5],
    ]);
  });

  it("só o dia pedido", () => {
    expect(obrasDoDia(FIXTURE, obras, "2026-01-06").map((x) => x.obra.name)).toEqual(["Berserk"]);
  });

  // A leitura aconteceu, e o total do dia continua contando com ela — é
  // a mesma escolha do SQL, que soma sem fazer join com `obras`. O que
  // não dá é desenhar uma capa que não existe mais.
  it("obra apagada sai da lista sem mexer no total", () => {
    const leituras = [
      { obra_id: "sumiu", delta: 9, created_at: em(2026, 1, 4, 12) },
      { obra_id: "a", delta: 1, created_at: em(2026, 1, 4, 13) },
    ];
    expect(maiorMaratona(leituras).total).toBe(10);
    expect(obrasDoDia(leituras, obras, "2026-01-04").map((x) => x.obra.name)).toEqual(["Berserk"]);
  });

  // Leitura antiga, de antes de a coluna entrar na consulta (ver
  // `leiturasRecentes`): não dá para saber de que obra foi.
  it("leitura sem obra_id não vira linha", () => {
    const leituras = [{ delta: 9, created_at: em(2026, 1, 4, 12) }];
    expect(obrasDoDia(leituras, obras, "2026-01-04")).toEqual([]);
  });

  it("sem dia não há lista", () => {
    expect(obrasDoDia(FIXTURE, obras, null)).toEqual([]);
  });
});
