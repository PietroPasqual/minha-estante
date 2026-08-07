import { describe, it, expect } from "vitest";
import { statusTravado, capTravado, avisoDeStatusTravado, reler } from "./releitura";

const obra = (p = {}) => ({
  id: "1",
  name: "Berserk",
  tipo: "manga",
  status: "finalizado",
  chapter: 150,
  last_chapter: 150,
  ...p,
});

describe("a trava do status", () => {
  it("terminou porque acabaram os capítulos: travada", () => {
    expect(statusTravado(obra())).toBe(true);
  });

  it("passou do último (total foi corrigido para baixo): continua travada", () => {
    expect(statusTravado(obra({ chapter: 160, last_chapter: 150 }))).toBe(true);
  });

  // O caso que a trava NÃO pega, e é o ponto: obra sem total conhecido
  // não terminou por acabar capítulo — alguém marcou. Prendê-la deixaria
  // o Reler como única saída, e ele gravaria uma releitura falsa.
  it("finalizada à mão, sem total conhecido: livre", () => {
    expect(statusTravado(obra({ last_chapter: null }))).toBe(false);
    expect(statusTravado(obra({ last_chapter: 0 }))).toBe(false);
    expect(statusTravado(obra({ last_chapter: undefined }))).toBe(false);
  });

  it("finalizada à mão antes do fim: livre", () => {
    expect(statusTravado(obra({ chapter: 5, last_chapter: 150 }))).toBe(false);
  });

  it("total que não é número não trava nada", () => {
    expect(statusTravado(obra({ last_chapter: "muitos" }))).toBe(false);
  });

  it("qualquer status que não seja finalizado é livre", () => {
    for (const status of ["lendo", "comecar", "em_pausa"]) {
      expect(statusTravado(obra({ status })), status).toBe(false);
    }
  });

  it("obra ausente não trava", () => {
    expect(statusTravado(null)).toBe(false);
    expect(statusTravado(undefined)).toBe(false);
  });

  it("sem capítulo lido, mas com total, não alcança o fim", () => {
    expect(statusTravado(obra({ chapter: null }))).toBe(false);
    expect(statusTravado(obra({ chapter: 0 }))).toBe(false);
  });
});

// As duas saídas que o usuário tem, e as duas caem da MESMA comparação.
describe("as duas saídas da trava", () => {
  it("saiu capítulo novo: destrava sozinha", () => {
    const travada = obra();
    expect(statusTravado(travada)).toBe(true);
    // é isto que a conferida de novidades grava quando acha capítulo novo
    expect(statusTravado({ ...travada, last_chapter: 151 })).toBe(false);
  });

  it("um capítulo a mais já basta", () => {
    expect(statusTravado(obra({ chapter: 150, last_chapter: 150.5 }))).toBe(false);
  });

  it("Reler destrava: volta para lendo e zera o capítulo", () => {
    const travada = obra();
    const depois = { ...travada, ...reler(travada) };

    expect(statusTravado(depois)).toBe(false);
    expect(depois.status).toBe("lendo");
    expect(depois.chapter).toBe(0);
  });

  it("Reler de obra que começa no capítulo 5 também destrava", () => {
    const travada = obra({ first_chapter: 5, chapter: 150 });
    expect(statusTravado({ ...travada, ...reler(travada) })).toBe(false);
  });
});

// A trava do capítulo é OUTRA e não mudou: ela olha só o status.
describe("as duas travas não são a mesma", () => {
  it("obra finalizada à mão tem o capítulo travado, mas o status livre", () => {
    const o = obra({ last_chapter: null });
    expect(capTravado(o)).toBe(true);
    expect(statusTravado(o)).toBe(false);
  });

  it("com capítulo novo à vista, o status abre e o capítulo segue travado", () => {
    const o = obra({ last_chapter: 151 });
    expect(statusTravado(o)).toBe(false);
    // continua finalizada: para voltar a marcar capítulo é preciso mudar
    // o status primeiro, que agora é permitido
    expect(capTravado(o)).toBe(true);
  });
});

describe("o aviso", () => {
  it("usa o verbo do tipo, não 'Reler' fixo", () => {
    expect(avisoDeStatusTravado({ tipo: "manga" })).toContain("Reler");
    expect(avisoDeStatusTravado({ tipo: "dorama" })).toContain("Rever");
    expect(avisoDeStatusTravado({ tipo: "dorama" })).not.toContain("Reler");
  });

  it("usa a unidade do tipo", () => {
    expect(avisoDeStatusTravado({ tipo: "manga" })).toContain("cap.");
    expect(avisoDeStatusTravado({ tipo: "anime" })).toContain("ep.");
  });

  it("obra sem tipo não quebra a frase", () => {
    expect(avisoDeStatusTravado({})).toContain("Reler");
    expect(avisoDeStatusTravado(null)).toContain("Reler");
  });
});
