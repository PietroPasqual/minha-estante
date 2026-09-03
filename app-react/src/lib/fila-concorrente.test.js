import { describe, it, expect, beforeEach, vi } from "vitest";
import { filaAdd, filaEnviar, filaLer, filaLimpar, filaConta } from "./fila";

// ---------- dois envios ao mesmo tempo mandavam tudo duas vezes ----------
// `sincronizar` é chamado ao abrir o app, a cada evento `online` e ao
// sair da conta. Numa rede instável o `online` pisca, e o segundo
// disparo entrava enquanto o primeiro ainda estava no `await`: os dois
// liam a MESMA fila (ela só é regravada no fim) e mandavam tudo de novo.
//
// Medido antes do conserto: uma leitura de 3 capítulos era enviada duas
// vezes — 6 nas estatísticas e na meta da semana, e o mesmo evento
// repetido no feed do amigo.

const parado = () => {
  const enviadas = [];
  const devagar =
    (tipo) =>
    (...args) =>
      new Promise((ok) =>
        setTimeout(() => (enviadas.push({ tipo, args }), ok({ id: "real" })), 25)
      );
  return {
    enviadas,
    fns: {
      criar: async (o) => (enviadas.push({ tipo: "insert", args: [o] }), { ...o, id: "real-1" }),
      atualizar: devagar("update"),
      remover: devagar("delete"),
      leitura: devagar("leitura"),
      atividade: devagar("atividade"),
    },
  };
};

beforeEach(() => {
  filaConta("u1");
  localStorage.clear();
  filaLimpar();
});

describe("a fila é servida por uma ordem só", () => {
  it("a mesma leitura não sai duas vezes", async () => {
    filaAdd({ t: "leitura", id: "o1", delta: 3, quando: "2026-08-09T00:00:00Z" });
    const { enviadas, fns } = parado();
    await Promise.all([filaEnviar(fns), filaEnviar(fns)]);
    expect(enviadas.filter((e) => e.tipo === "leitura")).toHaveLength(1);
  });

  // Mesma razão: `atividades` é insert de linha nova, e o amigo veria o
  // "finalizou" duplicado no feed.
  it("a mesma atividade não sai duas vezes", async () => {
    filaAdd({ t: "atividade", tipo: "finalizou", obra_id: null, quando: "2026-08-09T00:00:00Z" });
    const { enviadas, fns } = parado();
    await Promise.all([filaEnviar(fns), filaEnviar(fns)]);
    expect(enviadas.filter((e) => e.tipo === "atividade")).toHaveLength(1);
  });

  it("três disparos juntos ainda mandam uma vez cada", async () => {
    filaAdd({ t: "leitura", id: "o1", delta: 1, quando: "2026-08-09T00:00:00Z" });
    filaAdd({ t: "leitura", id: "o2", delta: 2, quando: "2026-08-09T00:00:00Z" });
    const { enviadas, fns } = parado();
    await Promise.all([filaEnviar(fns), filaEnviar(fns), filaEnviar(fns)]);
    expect(enviadas.filter((e) => e.tipo === "leitura")).toHaveLength(2);
    expect(filaLer()).toEqual([]);
  });

  // ---------- descartar seria pior ----------
  // Um disparo que chega durante outro NÃO é jogado fora: ele espera e
  // roda em seguida. O que foi enfileirado no meio do envio precisa
  // sair, e o primeiro envio já tinha lido a fila sem ele.
  it("o que entrou durante o envio sai no disparo que esperou", async () => {
    filaAdd({ t: "leitura", id: "o1", delta: 1, quando: "2026-08-09T00:00:00Z" });
    const { enviadas, fns } = parado();

    const primeiro = filaEnviar(fns);
    filaAdd({ t: "leitura", id: "o2", delta: 5, quando: "2026-08-09T00:00:00Z" });
    const segundo = filaEnviar(fns);
    await Promise.all([primeiro, segundo]);

    const ids = enviadas.filter((e) => e.tipo === "leitura").map((e) => e.args[0]);
    expect(ids.sort()).toEqual(["o1", "o2"]);
    expect(filaLer()).toEqual([]);
  });

  // A corrente precisa se soltar: se ficasse presa a uma promessa já
  // resolvida, todo envio futuro herdaria a espera dela.
  it("depois de tudo terminar, um envio novo roda na hora", async () => {
    filaAdd({ t: "leitura", id: "o1", delta: 1, quando: "2026-08-09T00:00:00Z" });
    const { enviadas, fns } = parado();
    await filaEnviar(fns);

    filaAdd({ t: "leitura", id: "o2", delta: 1, quando: "2026-08-09T00:00:00Z" });
    await filaEnviar(fns);
    expect(enviadas.filter((e) => e.tipo === "leitura")).toHaveLength(2);
  });

  // Um envio que explode não pode travar a corrente para sempre.
  //
  // O teste ganhou um relógio quando o backoff entrou (item 1.4): a
  // operação que falha passa a esperar antes da próxima tentativa, então
  // um segundo `filaEnviar` imediato encontra a fila sem nada elegível —
  // e o zero seria do backoff, não da corrente travada. Avançando o
  // relógio, ele volta a medir o que sempre quis medir.
  it("falha em um envio não deixa o seguinte pendurado", async () => {
    filaAdd({ t: "leitura", id: "o1", delta: 1, quando: "2026-08-09T00:00:00Z" });
    const explode = {
      criar: async () => {
        throw new Error("boom");
      },
      atualizar: async () => {},
      remover: async () => {},
      leitura: () => {
        throw new Error("boom");
      },
      atividade: async () => {},
    };
    await filaEnviar(explode); // a op fica guardada, sem derrubar o envio

    const relogio = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 60 * 60_000);
    const { enviadas, fns } = parado();
    const r = await filaEnviar(fns);
    relogio.mockRestore();
    expect(r.enviados).toBe(1);
    expect(enviadas.filter((e) => e.tipo === "leitura")).toHaveLength(1);
  });
});

// ---------- fundir numa operação que já saiu é perder a alteração ----------
// `filaAdd` funde updates repetidos da mesma obra num só (50 cliques no
// + = 1 envio). A fusão altera o objeto NO LUGAR — e se o objeto já
// estiver no ar, o envio em curso já leu a fila sem essa alteração, e
// vai marcar a operação como despachada no fim. O que foi fundido some.
//
// Nenhum teste cobria isso: o mutante que tirava o `parado(x)` da busca
// de fusão passava por todos os outros deste arquivo.
describe("nada se funde numa operação que já está no ar", () => {
  it("o update feito durante o envio não se perde", async () => {
    filaAdd({ t: "update", id: "o1", fields: { chapter: 10 } });
    const { enviadas, fns } = parado();

    const voo = filaEnviar(fns);
    // a pessoa continua usando o app: mexe na MESMA obra
    filaAdd({ t: "update", id: "o1", fields: { chapter: 99 } });
    await voo;

    // o primeiro saiu com o valor que tinha quando foi lido
    expect(enviadas.filter((e) => e.tipo === "update").map((e) => e.args[1])).toEqual([
      { chapter: 10 },
    ]);
    // e o segundo continua guardado, esperando o próximo envio
    expect(filaLer()).toHaveLength(1);
    expect(filaLer()[0].fields).toEqual({ chapter: 99 });

    await filaEnviar(fns);
    expect(enviadas.filter((e) => e.tipo === "update").map((e) => e.args[1])).toEqual([
      { chapter: 10 },
      { chapter: 99 },
    ]);
  });

  // Com o envio parado, a fusão continua valendo — ela existe para os
  // 50 cliques no + virarem um envio só.
  it("mas fora do voo a fusão segue valendo", () => {
    filaAdd({ t: "update", id: "o1", fields: { chapter: 10 } });
    filaAdd({ t: "update", id: "o1", fields: { chapter: 11 } });
    expect(filaLer()).toHaveLength(1);
    expect(filaLer()[0].fields).toEqual({ chapter: 11 });
  });
});

// ---------- o insert no ar é o caso mais delicado ----------
// `filaAdd` funde o update de uma obra ainda não criada DENTRO do insert
// pendente — é assim que a alteração de uma obra offline chega ao banco
// numa gravação só. Com o insert no ar, fundir perde a alteração (o
// envio já leu a fila e vai apagar aquela entrada no fim).
//
// Sem fundir, aparece o outro lado: a operação fica apontando para o id
// temporário, e `remapeados` só existe durante o envio. Por isso o fim
// do envio reescreve os ids temporários que já viraram reais.
describe("obra criada offline e alterada durante o envio", () => {
  it("a alteração sobrevive e sai com o id real", async () => {
    filaAdd({ t: "insert", tmp: "tmp_x", obra: { name: "Nova" } });
    const enviadas = [];
    const fns = {
      criar: (o) =>
        new Promise((ok) =>
          setTimeout(() => (enviadas.push({ tipo: "insert", o }), ok({ ...o, id: "real-1" })), 25)
        ),
      atualizar: async (id, fields) => enviadas.push({ tipo: "update", id, fields }),
      remover: async () => {},
      leitura: async () => {},
      atividade: async () => {},
    };

    const voo = filaEnviar(fns);
    filaAdd({ t: "update", id: "tmp_x", fields: { chapter: 7 } });
    await voo;

    // o insert saiu sem a alteração, que chegou depois de a fila ser lida
    expect(enviadas).toEqual([{ tipo: "insert", o: { name: "Nova" } }]);
    // e o update ficou guardado JÁ com o id real, não com o "tmp_"
    expect(filaLer()).toHaveLength(1);
    expect(filaLer()[0].id).toBe("real-1");

    await filaEnviar(fns);
    expect(enviadas[1]).toEqual({ tipo: "update", id: "real-1", fields: { chapter: 7 } });
    expect(filaLer()).toEqual([]);
  });
});

// ---------- e o conjunto do "no ar" precisa esvaziar ----------
// Uma operação que FALHA continua na fila com o número dela. Se o número
// nunca saísse do conjunto, ela ficaria marcada como "no ar" para
// sempre, e nenhum clique seguinte se fundiria nela: cada + viraria uma
// entrada nova na fila em vez de uma só.
describe("operação que falhou volta a aceitar fusão", () => {
  it("dois updates depois de um envio fracassado viram um", async () => {
    filaAdd({ t: "update", id: "o1", fields: { chapter: 1 } });
    const explode = {
      criar: async () => {},
      atualizar: async () => {
        throw new Error("sem rede");
      },
      remover: async () => {},
      leitura: async () => {},
      atividade: async () => {},
    };
    await filaEnviar(explode);
    expect(filaLer()).toHaveLength(1); // ficou guardada

    filaAdd({ t: "update", id: "o1", fields: { chapter: 2 } });
    expect(filaLer()).toHaveLength(1);
    expect(filaLer()[0].fields).toEqual({ chapter: 2 });
  });
});
