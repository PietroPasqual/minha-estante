import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { filaAdd, filaConta, filaLer } from "./fila";
import { _reiniciar } from "./armazenamento";

// ---------- "salvo offline" era dito sem conferir ----------
// `escrever` (armazenamento.js) sempre respondeu se a gravação
// PERSISTIU: ele mantém um espelho em memória para a sessão seguir
// normal, e devolve `false` quando o localStorage recusou.
//
// A fila jogava essa resposta fora. Com a cota estourada ou o
// armazenamento bloqueado, a operação existia só na memória da aba: a
// tela dizia "salvo offline", a pessoa fechava, e a alteração ia junto.

const cheio = () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation((chave) => {
    // a sonda do `armazenamento` precisa passar, senão ele desiste do
    // localStorage inteiro e cai para a memória por outro caminho
    if (String(chave).includes("sonda")) return;
    throw new DOMException("QuotaExceededError");
  });
};

beforeEach(() => {
  localStorage.clear();
  _reiniciar();
  filaConta("u1");
});

afterEach(() => {
  vi.restoreAllMocks();
  _reiniciar();
});

describe("a fila responde se a gravação ficou", () => {
  it("verdadeiro quando persistiu", () => {
    expect(filaAdd({ t: "update", id: "o1", fields: { chapter: 2 } })).toBe(true);
    expect(localStorage.getItem("sync:fila:u1")).toBeTruthy();
  });

  it("falso quando o armazenamento recusou", () => {
    cheio();
    expect(
      filaAdd({ t: "update", id: "o1", fields: { chapter: 2 } }),
      "disse que guardou sem ter guardado"
    ).toBe(false);
  });

  // A sessão continua funcionando — é para isso que existe o espelho de
  // memória. O que se perde é a memória entre uma visita e outra, e é
  // exatamente isso que a pessoa precisa saber.
  it("mas a operação continua valendo na sessão", () => {
    cheio();
    filaAdd({ t: "update", id: "o1", fields: { chapter: 2 } });
    expect(filaLer(), "a alteração sumiu da sessão também").toHaveLength(1);
  });

  it("a fusão de updates também responde", () => {
    filaAdd({ t: "update", id: "o1", fields: { chapter: 2 } });
    cheio();
    expect(filaAdd({ t: "update", id: "o1", fields: { chapter: 3 } })).toBe(false);
  });
});

// ---------- a promessa que o armazenamento fazia e não cumpria ----------
// O cabeçalho do `armazenamento.js` diz que, quando a gravação falha, "a
// sessão inteira se comporta normalmente" pelo espelho de memória. Isso
// só valia para o depósito BLOQUEADO. Com a cota estourada — o caso
// comum — o depósito existe, o `setItem` falha e o `getItem` seguinte
// devolvia `null`: o valor estava no Map e ninguém o lia.
//
// O efeito era pior do que "perde ao fechar a aba": a operação sumia na
// leitura seguinte, ainda na mesma sessão. Estes testes cobram a
// promessa.
describe("com a cota estourada, a sessão ainda funciona", () => {
  it("a fila continua legível depois de várias operações", () => {
    cheio();
    filaAdd({ t: "update", id: "o1", fields: { chapter: 2 } });
    filaAdd({ t: "update", id: "o2", fields: { chapter: 5 } });
    expect(filaLer()).toHaveLength(2);
  });

  // O que está gravado DE VERDADE continua mandando: o espelho não pode
  // sobrepor um valor real, senão duas abas passariam a discordar.
  it("o espelho não sobrepõe o que está gravado", () => {
    filaAdd({ t: "update", id: "gravada", fields: { chapter: 1 } });
    expect(filaLer()[0].id).toBe("gravada");

    localStorage.setItem(
      "sync:fila:u1",
      JSON.stringify([{ t: "update", id: "de-outra-aba", fields: {}, n: 9, userId: "u1" }])
    );
    expect(filaLer()[0].id, "o espelho venceu o que estava gravado").toBe("de-outra-aba");
  });
});
