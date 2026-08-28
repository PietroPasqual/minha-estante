import { beforeEach, describe, expect, it, vi } from "vitest";
import { filaAdd, filaConta, filaEnviar, filaLer, filaLimpar, filaTamanho } from "./fila";

// ---------- a fila é de uma CONTA, não do aparelho ----------
// Ela era uma chave só (`sync:fila`), sem dono, e só `sairComSeguranca`
// a esvaziava. Sessão expirada, token que não renova e login de outra
// aba passam por `setUser`, que não a tocava — então o que a conta A
// escreveu sem rede era enviado pela conta B, com as credenciais de B.
// Como `obras.user_id` tem `default auth.uid()`, a obra de A nascia
// dentro da estante de B.
//
// Estes testes são sobre isso, e não sobre a forma da chave: o que
// importa não é ela se chamar `sync:fila:<id>`, é a operação de uma
// conta não sair pela outra.

const A = "conta-a";
const B = "conta-b";

const funcoes = () => ({
  criar: vi.fn(async (o) => ({ ...o, id: "real-" + (o.id || "x") })),
  atualizar: vi.fn(async () => {}),
  remover: vi.fn(async () => {}),
  leitura: vi.fn(async () => {}),
  atividade: vi.fn(async () => {}),
});

beforeEach(() => {
  localStorage.clear();
  filaConta(null);
});

describe("cada conta tem a sua gaveta", () => {
  it("o que a conta A enfileirou não aparece para a conta B", () => {
    filaConta(A);
    filaAdd({ t: "update", id: "o1", fields: { chapter: 5 } });
    expect(filaTamanho()).toBe(1);

    filaConta(B);
    expect(filaLer(), "a fila de A vazou para B").toEqual([]);
    expect(filaTamanho()).toBe(0);
  });

  it("e continua lá quando A volta", () => {
    filaConta(A);
    filaAdd({ t: "update", id: "o1", fields: { chapter: 5 } });
    filaConta(B);
    filaAdd({ t: "update", id: "o2", fields: { chapter: 9 } });

    filaConta(A);
    const f = filaLer();
    expect(f, "a alteração de A sumiu quando B usou o aparelho").toHaveLength(1);
    expect(f[0].id).toBe("o1");
  });

  it("cada operação carrega o dono", () => {
    filaConta(A);
    filaAdd({ t: "update", id: "o1", fields: { chapter: 5 } });
    expect(filaLer()[0].userId).toBe(A);
  });

  // A trava mais importante do arquivo: é ela que descreve o defeito.
  it("a conta B não envia o que a conta A escreveu", async () => {
    filaConta(A);
    filaAdd({ t: "update", id: "o1", fields: { chapter: 5 } });

    filaConta(B);
    const fns = funcoes();
    const r = await filaEnviar(fns);

    expect(fns.atualizar, "B enviou a alteração de A").not.toHaveBeenCalled();
    expect(r.enviados).toBe(0);
  });

  it("sair de uma conta não apaga a fila da outra", () => {
    filaConta(A);
    filaAdd({ t: "update", id: "o1", fields: { chapter: 5 } });
    filaConta(B);
    filaAdd({ t: "update", id: "o2", fields: { chapter: 9 } });

    filaLimpar(); // B saiu com segurança
    expect(filaTamanho()).toBe(0);

    filaConta(A);
    expect(filaTamanho(), "a saída de B levou a fila de A junto").toBe(1);
  });
});

// ---------- sem conta não se enfileira ----------
// Guardar uma operação sem dono a deixaria na gaveta de quem entrasse
// depois — o defeito de novo. Então a fila recusa, devolvendo `false`, e
// quem tem tela para avisar a pessoa é o `enfileirar` do syncSlice.
describe("sem conta ativa", () => {
  it("ler devolve vazio em vez de a fila de alguém", () => {
    expect(filaLer()).toEqual([]);
    expect(filaTamanho()).toBe(0);
  });

  // Recusa devolvendo `false`, e não lançando: `publicarNoFeed`
  // enfileira de dentro de um `.catch()` com contrato de "nunca trava
  // nada", e uma exceção ali vira rejeição solta — que não avisa
  // ninguém e ainda pode derrubar o que veio depois. Quem tem tela para
  // avisar é o `enfileirar` do syncSlice.
  it("enfileirar recusa, e não guarda nada", () => {
    expect(filaAdd({ t: "update", id: "o1", fields: {} })).toBe(false);
    expect(filaLer()).toEqual([]);
  });

  it("enviar não faz nada", async () => {
    const fns = funcoes();
    const r = await filaEnviar(fns);
    expect(r.enviados).toBe(0);
    expect(fns.atualizar).not.toHaveBeenCalled();
  });
});

// ---------- a operação na gaveta errada fica de quarentena ----------
// Com a chave por conta isto não deveria acontecer. "Não deveria" não é
// garantia: se um dia uma chave for lida com o id errado, é este filtro
// que impede a operação de subir assinada por quem não a fez. E ela não
// pode ser descartada — é alteração de gente.
describe("operação de outro dono na gaveta", () => {
  const plantar = (dono, ops) =>
    localStorage.setItem(`sync:fila:${dono}`, JSON.stringify(ops));

  it("não é enviada", async () => {
    plantar(B, [{ t: "update", id: "o1", fields: { chapter: 5 }, n: 1, userId: A }]);
    filaConta(B);
    const fns = funcoes();
    const r = await filaEnviar(fns);
    expect(fns.atualizar).not.toHaveBeenCalled();
    expect(r.emQuarentena).toBe(1);
  });

  it("nem apagada", async () => {
    plantar(B, [{ t: "update", id: "o1", fields: { chapter: 5 }, n: 1, userId: A }]);
    filaConta(B);
    await filaEnviar(funcoes());
    expect(filaLer(), "a operação de A foi descartada").toHaveLength(1);
  });

  it("e não impede as da própria conta de saírem", async () => {
    plantar(B, [
      { t: "update", id: "alheia", fields: { chapter: 5 }, n: 1, userId: A },
      { t: "update", id: "minha", fields: { chapter: 7 }, n: 2, userId: B },
    ]);
    filaConta(B);
    const fns = funcoes();
    const r = await filaEnviar(fns);
    expect(fns.atualizar).toHaveBeenCalledTimes(1);
    expect(fns.atualizar).toHaveBeenCalledWith("minha", { chapter: 7 });
    expect(r.enviados).toBe(1);
    expect(filaLer(), "a de quarentena tinha de continuar").toHaveLength(1);
  });
});

// ---------- a fila que já estava no aparelho ----------
// Quem atualizar o app com escritas pendentes tem elas na chave antiga,
// sem dono. Apagá-las perderia alteração de gente.
describe("migração da fila antiga", () => {
  it("é adotada pela primeira conta que abre, com o dono carimbado", () => {
    localStorage.setItem(
      "sync:fila",
      JSON.stringify([{ t: "update", id: "o1", fields: { chapter: 5 }, n: 1 }])
    );
    filaConta(A);
    const f = filaLer();
    expect(f).toHaveLength(1);
    expect(f[0].userId).toBe(A);
  });

  it("a chave antiga some depois, e não é adotada duas vezes", () => {
    localStorage.setItem(
      "sync:fila",
      JSON.stringify([{ t: "update", id: "o1", fields: { chapter: 5 }, n: 1 }])
    );
    filaConta(A);
    filaLer();
    expect(localStorage.getItem("sync:fila")).toBeNull();

    filaConta(B);
    expect(filaLer(), "a fila antiga foi adotada de novo por outra conta").toEqual([]);
  });

  it("não atropela o que a conta já tinha", () => {
    filaConta(A);
    filaAdd({ t: "update", id: "minha", fields: { chapter: 1 } });
    localStorage.setItem(
      "sync:fila",
      JSON.stringify([{ t: "update", id: "antiga", fields: { chapter: 5 }, n: 1 }])
    );
    const f = filaLer();
    expect(f).toHaveLength(2);
    expect(f.map((o) => o.id).sort()).toEqual(["antiga", "minha"]);
  });

  it("chave antiga vazia não deixa lixo", () => {
    localStorage.setItem("sync:fila", "[]");
    filaConta(A);
    expect(filaLer()).toEqual([]);
    expect(localStorage.getItem("sync:fila")).toBeNull();
  });
});
