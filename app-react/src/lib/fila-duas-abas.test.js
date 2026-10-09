import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { filaAdd, filaConta, filaEnviar, filaLer } from "./fila";

// ---------- duas abas mandavam a mesma leitura duas vezes ----------
// O bloqueio da fila era `emVoo`, uma promessa de MÓDULO. Ele resolve
// dois envios da mesma aba e não vale nada entre abas: são dois módulos,
// duas memórias, e as duas leem o mesmo localStorage.
//
// `update` aguentava (é idempotente) e `insert` também (o id nasce na
// fila, e o 23505 do reenvio é lido como "já chegou"). Quem sofria era
// `leitura` e `atividade`, que eram INSERTs de linha nova com id sorteado
// pelo BANCO: 3 capítulos viravam 6 na sequência, nas estatísticas e na
// meta da semana, e o feed do amigo ganhava o evento repetido.
//
// A defesa é dupla, de propósito: a trava evita a ida à rede, e a chave
// de idempotência conserta o resultado quando a trava não existe (Safari
// antigo, WebView) ou quando duas abas passam mesmo assim.

const funcoes = () => ({
  criar: vi.fn(async (o) => ({ ...o, id: "real" })),
  atualizar: vi.fn(async () => {}),
  remover: vi.fn(async () => {}),
  leitura: vi.fn(async () => {}),
  atividade: vi.fn(async () => {}),
});

beforeEach(() => {
  localStorage.clear();
  filaConta("u1");
});

afterEach(() => {
  delete globalThis.navigator.locks;
});

describe("a chave de idempotência", () => {
  it("a leitura leva um id estável, gerado ao enfileirar", async () => {
    filaAdd({ t: "leitura", id: "o1", delta: 3, quando: "2026-08-06T22:00:00.000Z" });
    const guardado = filaLer()[0].opId;
    expect(guardado, "a leitura foi para a fila sem chave").toBeTruthy();

    const f = funcoes();
    await filaEnviar(f);
    expect(f.leitura).toHaveBeenCalledWith("o1", 3, "2026-08-06T22:00:00.000Z", guardado);
  });

  it("a atividade também", async () => {
    filaAdd({ t: "atividade", tipo: "finalizou", obra_id: "o1", dados: {} });
    const guardado = filaLer()[0].opId;
    expect(guardado).toBeTruthy();

    const f = funcoes();
    await filaEnviar(f);
    expect(f.atividade).toHaveBeenCalledWith(expect.objectContaining({ id: guardado }));
  });

  // O id NÃO muda entre tentativas: se mudasse, o reenvio criaria linha
  // nova em vez de esbarrar na chave primária — que é o ponto inteiro.
  it("não muda quando a operação volta para a fila", async () => {
    filaAdd({ t: "leitura", id: "o1", delta: 3 });
    const antes = filaLer()[0].opId;

    const f = funcoes();
    f.leitura.mockRejectedValueOnce(new Error("network"));
    await filaEnviar(f);

    expect(filaLer(), "a operação sumiu em vez de esperar").toHaveLength(1);
    expect(filaLer()[0].opId, "a chave mudou entre tentativas").toBe(antes);
  });

  // Este é o caso que a trava não cobre: a outra aba já gravou. O banco
  // recusa por chave duplicada, e isso é SUCESSO — a linha está lá.
  it("chave duplicada conta como enviada, e a operação sai da fila", async () => {
    filaAdd({ t: "leitura", id: "o1", delta: 3 });
    const f = funcoes();
    f.leitura.mockRejectedValue({ code: "23505", message: "duplicate key" });

    const r = await filaEnviar(f);
    expect(r.enviados).toBe(1);
    expect(filaLer(), "a leitura ficou tentando para sempre").toHaveLength(0);
  });

  it("o mesmo para a atividade", async () => {
    filaAdd({ t: "atividade", tipo: "finalizou", obra_id: "o1", dados: {} });
    const f = funcoes();
    f.atividade.mockRejectedValue({ code: "23505", message: "duplicate key" });

    const r = await filaEnviar(f);
    expect(r.enviados).toBe(1);
    expect(filaLer()).toHaveLength(0);
  });

  // Erro que NÃO é duplicata continua sendo erro: a operação espera.
  it("outro erro não é confundido com duplicata", async () => {
    filaAdd({ t: "leitura", id: "o1", delta: 3 });
    const f = funcoes();
    f.leitura.mockRejectedValue({ code: "42501", message: "permission denied" });

    const r = await filaEnviar(f);
    expect(r.enviados).toBe(0);
    expect(filaLer()).toHaveLength(1);
  });

  // `update` e `delete` não ganham chave: eles já são idempotentes por
  // natureza, e um id a mais na fila seria peso sem uso.
  it("update usa identidade do journal; delete continua sem chave", () => {
    filaAdd({ t: "update", id: "o1", fields: { chapter: 2 } });
    filaAdd({ t: "delete", id: "o2" });
    expect(filaLer()[0].opId).toBeTruthy();
    expect(filaLer()[1].opId).toBeUndefined();
  });
});

describe("a trava entre abas", () => {
  it("o envio pede a trava do navegador, com o nome da conta", async () => {
    const request = vi.fn(async (nome, tarefa) => tarefa());
    globalThis.navigator.locks = { request };

    filaAdd({ t: "update", id: "o1", fields: { chapter: 2 } });
    await filaEnviar(funcoes());

    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][0]).toBe("sync:fila:u1");
  });

  // A trava é por CONTA: duas contas no mesmo navegador não têm por que
  // esperar uma pela outra, e as filas nem se encontram.
  it("cada conta tem a sua trava", async () => {
    const request = vi.fn(async (nome, tarefa) => tarefa());
    globalThis.navigator.locks = { request };

    filaConta("u2");
    filaAdd({ t: "update", id: "o1", fields: { chapter: 2 } });
    await filaEnviar(funcoes());

    expect(request.mock.calls[0][0]).toBe("sync:fila:u2");
  });

  // Onde `navigator.locks` não existe, o envio continua acontecendo — a
  // idempotência é que segura o resultado. Sem isto, o app pararia de
  // sincronizar em navegador antigo.
  it("sem Web Locks, o envio acontece do mesmo jeito", async () => {
    expect(globalThis.navigator.locks).toBeUndefined();

    filaAdd({ t: "update", id: "o1", fields: { chapter: 2 } });
    const f = funcoes();
    const r = await filaEnviar(f);

    expect(f.atualizar).toHaveBeenCalledWith("o1", { chapter: 2 });
    expect(r.enviados).toBe(1);
  });

  // Se a trava estiver ocupada pela outra aba, o envio ESPERA — não
  // desiste. Desistir deixaria a fila parada até o próximo gatilho.
  it("espera a trava em vez de desistir", async () => {
    let soltar;
    const presa = new Promise((r) => {
      soltar = r;
    });
    globalThis.navigator.locks = {
      request: async (nome, tarefa) => {
        await presa;
        return tarefa();
      },
    };

    filaAdd({ t: "update", id: "o1", fields: { chapter: 2 } });
    const f = funcoes();
    const envio = filaEnviar(f);

    await Promise.resolve();
    expect(f.atualizar, "não esperou a trava").not.toHaveBeenCalled();

    soltar();
    await envio;
    expect(f.atualizar).toHaveBeenCalled();
  });
});
