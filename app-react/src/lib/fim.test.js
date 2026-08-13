import { describe, it, expect } from "vitest";
import { carimbarFim, semCarimbo, datasDeFim, linhasDeLeitura } from "./releitura";

const obra = (p = {}) => ({
  id: "1",
  name: "Berserk",
  status: "lendo",
  tipo: "manga",
  created_at: "2025-01-10T12:00:00.000Z",
  ...p,
});

const T = new Date("2026-08-06T02:15:00.000Z");

// ---------- datasDeFim ----------
// A coluna pode não existir (quem não rodou o finalizacoes.sql) e o
// cache local do navegador pode ser de uma versão anterior. Ausência é
// "não sei quando terminou", nunca um erro.
describe("datasDeFim aguenta a coluna que talvez não exista", () => {
  it("obra sem a coluna não é obra sem fim — é obra sem dado", () => {
    expect(datasDeFim(obra())).toEqual([]);
    expect(datasDeFim(null)).toEqual([]);
    expect(datasDeFim({ finalizacoes: null })).toEqual([]);
    expect(datasDeFim({ finalizacoes: "2026-01-01" })).toEqual([]);
  });

  it("entrada que não é texto sai fora, para a tela não mostrar Invalid Date", () => {
    const o = obra({ finalizacoes: ["2026-01-01T00:00:00Z", 42, null, "", "  ", { a: 1 }] });
    expect(datasDeFim(o)).toEqual(["2026-01-01T00:00:00Z"]);
  });
});

// ---------- o carimbo ----------
describe("carimbarFim só carimba quem ATRAVESSA para finalizado", () => {
  it("de lendo para finalizado, carimba", () => {
    const r = carimbarFim(obra(), { status: "finalizado" }, T);
    expect(r.status).toBe("finalizado");
    expect(r.finalizacoes).toEqual(["2026-08-06T02:15:00.000Z"]);
  });

  // Sem esta guarda, marcar dez obras em lote onde quatro já acabaram
  // geraria uma data por clique — e o diário mostraria a mesma obra
  // terminada seis vezes no mesmo dia. (O caso que descobriu isto era
  // do quadro: arrastar um cartão dentro da própria coluna. O quadro
  // saiu; o lote continua fazendo a mesma pergunta.)
  it("quem já estava finalizado não ganha data nova", () => {
    const o = obra({ status: "finalizado", finalizacoes: ["2025-03-01T00:00:00Z"] });
    const r = carimbarFim(o, { status: "finalizado" }, T);
    expect(r.finalizacoes).toBeUndefined();
    expect(r).toEqual({ status: "finalizado" });
  });

  it("mudar para qualquer outro status não mexe em nada", () => {
    for (const s of ["lendo", "comecar", "em_pausa"]) {
      const r = carimbarFim(obra({ status: "finalizado" }), { status: s }, T);
      expect(r).toEqual({ status: s });
    }
  });

  it("campos sem status passam intactos", () => {
    const campos = { chapter: 12 };
    expect(carimbarFim(obra(), campos, T)).toBe(campos);
    expect(carimbarFim(obra(), null, T)).toBe(null);
  });

  // A releitura termina de novo, e o diário precisa das duas pontas.
  it("terminar a 2ª leitura acrescenta, não substitui", () => {
    const o = obra({
      status: "lendo",
      releituras: ["2026-01-05T00:00:00Z"],
      finalizacoes: ["2025-03-01T00:00:00Z"],
    });
    const r = carimbarFim(o, { status: "finalizado" }, T);
    expect(r.finalizacoes).toEqual(["2025-03-01T00:00:00Z", "2026-08-06T02:15:00.000Z"]);
  });

  it("preserva os outros campos da mudança", () => {
    const r = carimbarFim(obra(), { status: "finalizado", chapter: 364 }, T);
    expect(r.chapter).toBe(364);
  });

  // O teto é o do CHECK do banco. Estourá-lo faria o PostgREST recusar a
  // gravação INTEIRA — e a obra nem iria para "Finalizado".
  it("no teto de 100, para de crescer em vez de derrubar a gravação", () => {
    const cheia = Array.from({ length: 100 }, (_, i) => `2020-01-01T00:00:0${i % 10}.000Z`);
    const r = carimbarFim(obra({ finalizacoes: cheia }), { status: "finalizado" }, T);
    expect(r.finalizacoes).toHaveLength(100);
    expect(r.finalizacoes[99]).toBe("2026-08-06T02:15:00.000Z");
  });

  it("data inválida vira agora em vez de gravar Invalid Date", () => {
    const r = carimbarFim(obra(), { status: "finalizado" }, new Date("banana"));
    expect(isNaN(new Date(r.finalizacoes[0]).getTime())).toBe(false);
  });
});

// ---------- o desfazer ----------
// Não é "tira o último": é "volta a ser o que era". Só assim o desfazer
// não deixa rastro quando o carimbo nem chegou a acontecer.
describe("semCarimbo devolve a obra ao estado anterior", () => {
  it("tira exatamente a data que o carimbo pôs", () => {
    const antes = obra({ status: "lendo", finalizacoes: ["2025-03-01T00:00:00Z"] });
    const fim = carimbarFim(antes, { status: "finalizado" }, T);
    const volta = semCarimbo(antes, "lendo");

    expect(fim.finalizacoes).toHaveLength(2);
    expect(volta).toEqual({ status: "lendo", finalizacoes: ["2025-03-01T00:00:00Z"] });
  });

  // O caso que um "pop" cego erraria: a obra já estava finalizada, então
  // não houve carimbo — e o desfazer não pode comer uma data antiga.
  it("sem carimbo para desfazer, a lista fica como estava", () => {
    const antes = obra({ status: "finalizado", finalizacoes: ["2025-03-01T00:00:00Z"] });
    expect(semCarimbo(antes, "lendo").finalizacoes).toEqual(["2025-03-01T00:00:00Z"]);
  });

  it("obra sem a coluna volta com lista vazia, não com undefined", () => {
    expect(semCarimbo(obra(), "lendo")).toEqual({ status: "lendo", finalizacoes: [] });
  });
});

// ---------- o diário ----------
describe("cada leitura fecha com a sua data", () => {
  it("finalizacoes[i] fecha a leitura i+1", () => {
    const o = obra({
      releituras: ["2025-06-01T00:00:00Z", "2026-05-01T00:00:00Z"],
      finalizacoes: ["2025-03-01T00:00:00Z", "2026-04-01T00:00:00Z", "2026-08-01T00:00:00Z"],
    });
    const l = linhasDeLeitura(o);
    // vem da mais recente para a mais antiga
    expect(l.map((x) => x.n)).toEqual([3, 2, 1]);
    expect(l.find((x) => x.n === 1).terminou).toBe("2025-03-01T00:00:00Z");
    expect(l.find((x) => x.n === 2).terminou).toBe("2026-04-01T00:00:00Z");
    expect(l.find((x) => x.n === 3).terminou).toBe("2026-08-01T00:00:00Z");
  });

  // O caso normal de quem está no meio de uma releitura: duas leituras,
  // uma terminada. E o de quem rodou o SQL depois de já ter terminado
  // coisa: as leituras antigas ficam sem par.
  it("leitura ainda em curso, ou anterior ao SQL, fica sem data de fim", () => {
    const o = obra({
      releituras: ["2026-05-01T00:00:00Z"],
      finalizacoes: ["2025-03-01T00:00:00Z"],
    });
    const l = linhasDeLeitura(o);
    expect(l.find((x) => x.n === 1).terminou).toBe("2025-03-01T00:00:00Z");
    expect(l.find((x) => x.n === 2).terminou).toBe(null);
  });

  it("quem nunca rodou o SQL tem todas as linhas sem fim, e nenhuma some", () => {
    const l = linhasDeLeitura(obra({ releituras: ["2026-05-01T00:00:00Z"] }));
    expect(l).toHaveLength(2);
    expect(l.every((x) => x.terminou === null)).toBe(true);
  });
});
