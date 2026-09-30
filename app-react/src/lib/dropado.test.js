import { describe, it, expect } from "vitest";
import {
  chegouAoFim,
  statusTravado,
  capTravado,
  carimbarFim,
  completarProgresso,
} from "./releitura";
import { eventosDe, eventoDeCriacao } from "./feed";
import { eventosDoDiario } from "./diario";
import { noAr } from "./publicacao";
import { calcularStats, CONQUISTAS } from "./conquistas";
import { filtrarObras } from "./filtros";

// ---------- o status Dropado, nas regras puras ----------
// "Decidi parar". Vale com ou sem progresso (27/09), não mexe em
// capítulo, não vira evento de feed, e continua visível — o que o
// separa da tag `_arquivada`. Ver STATUS em helpers.js.

const obra = (p = {}) => ({
  id: "o1",
  name: "Berserk",
  tipo: "manga",
  status: "lendo",
  chapter: 10,
  first_chapter: null,
  last_chapter: null,
  tags: [],
  releituras: [],
  finalizacoes: [],
  created_at: "2026-01-01T12:00:00.000Z",
  updated_at: "2026-01-02T12:00:00.000Z",
  ...p,
});

describe("as travas e a finalização não mudam por causa do Dropado", () => {
  it("chegar ao total numa obra dropada finaliza sozinha, como em qualquer outra", () => {
    expect(chegouAoFim(obra({ status: "dropado", chapter: 49, last_chapter: 50 }), 50)).toBe(true);
  });

  it("dropada não trava capítulo nem status", () => {
    const d = obra({ status: "dropado", chapter: 50, last_chapter: 50 });
    expect(capTravado(d)).toBe(false);
    expect(statusTravado(d)).toBe(false);
  });

  it("carimbo e salto só na ida para Finalizado", () => {
    const d = obra({ status: "lendo", chapter: 10, last_chapter: 50 });
    expect(carimbarFim(d, { status: "dropado" })).toEqual({ status: "dropado" });
    expect(completarProgresso(d, { status: "dropado" })).toEqual({ status: "dropado" });
    const fim = completarProgresso(d, carimbarFim(d, { status: "finalizado" }));
    expect(fim.chapter).toBe(50);
    expect(fim.finalizacoes).toHaveLength(1);
  });
});

// D3: dropar não vira evento, e voltar não é "iniciou".
describe("feed", () => {
  it("dropar não gera evento", () => {
    for (const de of ["lendo", "comecar", "em_pausa", "finalizado"])
      expect(eventosDe(obra({ status: de }), { status: "dropado" })).toEqual([]);
  });

  it("Dropado → Lendo é retomar, não iniciar", () => {
    expect(eventosDe(obra({ status: "dropado" }), { status: "lendo" })).toEqual([]);
  });

  it("Fila → Lendo continua sendo iniciar", () => {
    expect(eventosDe(obra({ status: "comecar" }), { status: "lendo" }).map((e) => e.tipo)).toEqual([
      "iniciou",
    ]);
  });

  it("Dropado → Finalizado é terminar, como de qualquer lugar", () => {
    expect(
      eventosDe(obra({ status: "dropado" }), { status: "finalizado" }).map((e) => e.tipo)
    ).toEqual(["finalizou"]);
  });

  it("obra criada já dropada não anuncia nada", () => {
    expect(eventoDeCriacao(obra({ status: "dropado" }))).toEqual([]);
    expect(eventoDeCriacao(obra({ status: "comecar" })).map((e) => e.tipo)).toEqual(["adicionou"]);
  });
});

describe("diário", () => {
  it("a dropada foi começada, e o diário diz isso", () => {
    const eventos = eventosDoDiario([obra({ status: "dropado", chapter: 12 })]);
    expect(eventos.map((e) => e.tipo)).toEqual(["comecou"]);
  });

  // Dropado vale sem progresso, e largar antes do primeiro capítulo não
  // é ter começado: o diário não inventa um "começou a ler".
  it("a dropada no zero não entra como começada", () => {
    expect(eventosDoDiario([obra({ status: "dropado", chapter: 0 })])).toEqual([]);
    expect(eventosDoDiario([obra({ status: "dropado", chapter: 4, first_chapter: 5 })])).toEqual(
      []
    );
  });

  it("a Fila no zero continua fora", () => {
    expect(eventosDoDiario([obra({ status: "comecar", chapter: 0 })])).toEqual([]);
  });
});

describe("no ar", () => {
  it("a dropada continua na lista, mas depois de todas as outras", () => {
    const lista = noAr([
      obra({ id: "d", status: "dropado", updated_at: "2026-09-01T00:00:00Z" }),
      obra({ id: "f", status: "finalizado", updated_at: "2026-01-01T00:00:00Z" }),
      obra({ id: "l", status: "lendo", updated_at: "2026-01-01T00:00:00Z" }),
      obra({ id: "c", status: "comecar", updated_at: "2026-01-01T00:00:00Z" }),
    ]);
    expect(lista.map((o) => o.id)).toEqual(["l", "c", "f", "d"]);
  });
});

describe("conquistas", () => {
  it("dropada não conta como fila, nem como lendo, nem como finalizada", () => {
    const s = calcularStats([obra({ status: "dropado" }), obra({ status: "dropado" })]);
    expect(s.naFila).toBe(0);
    expect(s.lendoAgora).toBe(0);
    expect(s.finalizadas).toBe(0);
    expect(s.totalObras).toBe(2);
  });

  it("a Fila cheia fala da Fila", () => {
    expect(CONQUISTAS.find((c) => c.id === "fila-cheia").desc).toBe("5 obras esperando na Fila");
  });
});

describe("a aba", () => {
  it("Dropados mostra só as dropadas, e Todos mostra todas", () => {
    const obras = [obra({ id: "d", status: "dropado" }), obra({ id: "l", status: "lendo" })];
    expect(filtrarObras(obras, { aba: "dropado" }).map((o) => o.id)).toEqual(["d"]);
    expect(filtrarObras(obras, { aba: "todos" })).toHaveLength(2);
  });
});
