import { describe, it, expect } from "vitest";
import { semanaAtual, HORA_DA_VIRADA } from "./meta";

// ---------- a semana vira 1h de segunda, não à meia-noite ----------
// Pedido do dono, e o motivo é o horário de quem lê: virando à
// meia-noite, quem está lendo na madrugada de domingo para segunda vê a
// barra voltar a zero NA CARA, no meio da leitura.
//
// Os horários abaixo são LOCAIS de propósito — `new Date(2026, 7, 10)` é
// meia-noite no relógio de quem roda, não em UTC. É o mesmo cuidado que
// o lib/datas.js registra: a versão antiga achava a segunda em horário
// local e formatava em UTC, e a semana trocava às 21h.
describe("a virada da semana", () => {
  const seg = (h, m = 0) => semanaAtual(new Date(2026, 7, 10, h, m)); // 10/08/2026 é segunda
  const dom = (h, m = 0) => semanaAtual(new Date(2026, 7, 9, h, m)); // domingo

  it("domingo à noite ainda é a semana que está acabando", () => {
    expect(dom(23, 59)).toBe("2026-08-03");
  });

  it("00:30 de segunda TAMBÉM é — é o que a meia-noite quebrava", () => {
    expect(seg(0, 30)).toBe("2026-08-03");
  });

  it("00:59 é o último minuto da semana velha", () => {
    expect(seg(0, 59)).toBe("2026-08-03");
  });

  it("01:00 em ponto vira a semana", () => {
    expect(seg(1, 0)).toBe("2026-08-10");
  });

  it("o resto da segunda segue na semana nova", () => {
    expect(seg(9)).toBe("2026-08-10");
    expect(seg(23, 59)).toBe("2026-08-10");
  });

  // Meio da semana não pode depender da hora: só a virada é sensível.
  it("no meio da semana a hora não muda nada", () => {
    const qua = (h) => semanaAtual(new Date(2026, 7, 12, h));
    expect(qua(0)).toBe("2026-08-10");
    expect(qua(13)).toBe("2026-08-10");
    expect(qua(23)).toBe("2026-08-10");
  });

  // A hora é uma constante nomeada porque o banco NÃO recalcula nada: a
  // `semana` gravada é a que o app manda. Se um dia isso mudar, muda
  // aqui e em lugar nenhum mais.
  it("a hora da virada é uma só, e é 1", () => {
    expect(HORA_DA_VIRADA).toBe(1);
  });
});
