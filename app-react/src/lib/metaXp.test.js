import { describe, it, expect, beforeEach } from "vitest";
import { _reiniciar } from "./armazenamento";
import { xpDaSemana, inicioDaSemana, modoDaMeta, definirModoDaMeta } from "./metaXp";

// ---------- a meta contada em XP ----------
// Quarta-feira, 29/10/2026, 15h (horário local).
const AGORA = new Date(2026, 9, 29, 15, 0, 0);
const obras = [
  { id: "m", tipo: "manga" },
  { id: "f", tipo: "filme" },
  { id: "a", tipo: "anime" },
];
const em = (d, h = 12) => new Date(2026, 9, d, h).toISOString();

beforeEach(() => {
  _reiniciar();
  localStorage.clear();
});

describe("xpDaSemana", () => {
  it("um filme de 120 minutos vale 10 XP, e não 120", () => {
    expect(xpDaSemana([{ obra_id: "f", delta: 120, created_at: em(28) }], obras, AGORA)).toBe(10);
  });

  it("soma por tipo pela régua do nível: 5 cap. + 3 ep. = 11", () => {
    const leituras = [
      { obra_id: "m", delta: 5, created_at: em(27) },
      { obra_id: "a", delta: 3, created_at: em(29) },
    ];
    expect(xpDaSemana(leituras, obras, AGORA)).toBe(11);
  });

  it("só conta desde segunda à 1h, e ignora as devoluções", () => {
    const leituras = [
      { obra_id: "m", delta: 9, created_at: em(26, 0) }, // segunda 0h: semana passada
      { obra_id: "m", delta: 4, created_at: em(26, 2) },
      { obra_id: "m", delta: -2, created_at: em(27) },
    ];
    expect(xpDaSemana(leituras, obras, AGORA)).toBe(4);
    expect(inicioDaSemana(AGORA).getDate()).toBe(26);
  });
});

describe("o modo da meta", () => {
  it("é unidades até a pessoa escolher XP, e fica guardado", () => {
    expect(modoDaMeta()).toBe("unidades");
    definirModoDaMeta("xp");
    expect(modoDaMeta()).toBe("xp");
  });
});
