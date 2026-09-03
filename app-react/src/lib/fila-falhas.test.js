import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { classeDoErro, filaAdd, filaConta, filaEnviar, filaLer } from "./fila";

// ---------- a falha permanente tentava para sempre, em silêncio ----------
// O envio terminava em `catch (e) { restantes.push(op); }`: a operação
// voltava crua para a fila, sem contagem, sem classificação e sem espera.
//
// Para uma rede que piscou, isso está certo. Para RLS, validação ou chave
// estrangeira, não: são erros que não se resolvem esperando, e a operação
// reaparecia a cada abertura do app, para sempre, apanhando do banco e
// sem ninguém saber que ela existia.
//
// O contrário — descartar — é pior, e o brief deste bloco é explícito:
// nunca apagar sem consentimento. Então ela sai do ciclo de repetição e
// FICA, esperando alguém decidir.

const funcoes = (falha) => ({
  criar: vi.fn(async (o) => ({ ...o, id: "real" })),
  atualizar: vi.fn(async () => {
    if (falha) throw falha;
  }),
  remover: vi.fn(async () => {}),
  leitura: vi.fn(async () => {}),
  atividade: vi.fn(async () => {}),
});

const daquiA = (ms) => vi.spyOn(Date, "now").mockReturnValue(Date.now() + ms);

beforeEach(() => {
  localStorage.clear();
  filaConta("u1");
});

afterEach(() => vi.restoreAllMocks());

describe("cada erro tem a sua classe", () => {
  const casos = [
    [{ message: "Failed to fetch" }, "rede"],
    [{ message: "network error" }, "rede"],
    [{ message: "request timeout" }, "timeout"],
    [{ code: "42501" }, "rls"],
    [{ message: "new row violates row-level security policy" }, "rls"],
    [{ code: "23503" }, "fk"],
    [{ code: "23514" }, "validacao"],
    [{ code: "22P02" }, "validacao"],
    [{ code: "23502" }, "validacao"],
    [{ code: "42703" }, "ausente"],
    [{ code: "42P01" }, "ausente"],
    [{ code: "PGRST202" }, "ausente"],
    [{ message: "explodiu" }, "desconhecido"],
  ];

  it.each(casos)("%o -> %s", (erro, esperado) => {
    expect(classeDoErro(erro)).toBe(esperado);
  });

  it("sem erro nenhum não explode", () => {
    expect(classeDoErro(null)).toBe("desconhecido");
  });
});

describe("a operação que falhou volta contando", () => {
  it("guarda tentativas, classe, o erro e quando foi", async () => {
    filaAdd({ t: "update", id: "o1", fields: { chapter: 2 } });
    await filaEnviar(funcoes({ message: "Failed to fetch" }));

    const [op] = filaLer();
    expect(op.tentativas).toBe(1);
    expect(op.classe).toBe("rede");
    expect(op.ultimoErro).toMatch(/Failed to fetch/);
    expect(op.ultimaTentativa).toBeTruthy();
    expect(op.proximaTentativa).toBeGreaterThan(op.ultimaTentativa);
  });

  // O campo é para diagnóstico, não para depósito: o erro do Supabase
  // carrega `details` e `hint` que podem trazer conteúdo da linha, e isto
  // vai para o localStorage.
  it("o erro guardado é cortado", async () => {
    filaAdd({ t: "update", id: "o1", fields: { chapter: 2 } });
    await filaEnviar(funcoes({ message: "x".repeat(2000) }));
    expect(filaLer()[0].ultimoErro.length).toBeLessThanOrEqual(300);
  });

  it("não tenta de novo antes da hora", async () => {
    filaAdd({ t: "update", id: "o1", fields: { chapter: 2 } });
    await filaEnviar(funcoes({ message: "Failed to fetch" }));

    const f = funcoes();
    const r = await filaEnviar(f);
    expect(f.atualizar, "tentou de novo na mesma hora").not.toHaveBeenCalled();
    expect(r.enviados).toBe(0);
    expect(filaLer(), "a operação sumiu enquanto esperava").toHaveLength(1);
  });

  it("tenta quando a espera passa", async () => {
    filaAdd({ t: "update", id: "o1", fields: { chapter: 2 } });
    await filaEnviar(funcoes({ message: "Failed to fetch" }));

    daquiA(60 * 60_000);
    const f = funcoes();
    const r = await filaEnviar(f);
    expect(f.atualizar).toHaveBeenCalled();
    expect(r.enviados).toBe(1);
  });

  // A espera cresce: uma rede que caiu de vez não faz o app bater na
  // porta a cada trinta segundos pelo resto da tarde.
  it("a espera dobra a cada tentativa", async () => {
    filaAdd({ t: "update", id: "o1", fields: { chapter: 2 } });
    const erro = { message: "Failed to fetch" };

    await filaEnviar(funcoes(erro));
    const primeira = filaLer()[0].proximaTentativa - filaLer()[0].ultimaTentativa;

    daquiA(60 * 60_000);
    await filaEnviar(funcoes(erro));
    const segunda = filaLer()[0].proximaTentativa - filaLer()[0].ultimaTentativa;

    expect(segunda).toBeGreaterThan(primeira);
  });
});

// ---------- e o que não vai se resolver esperando ----------
describe("erro permanente sai do ciclo na primeira vez", () => {
  const permanentes = [
    ["rls", { code: "42501", message: "permission denied" }],
    ["validacao", { code: "23514", message: "check constraint" }],
    ["fk", { code: "23503", message: "foreign key" }],
  ];

  it.each(permanentes)("%s", async (classe, erro) => {
    filaAdd({ t: "update", id: "o1", fields: { chapter: 2 } });
    await filaEnviar(funcoes(erro));

    const [op] = filaLer();
    expect(op.quarentena, "continuou no ciclo normal de repetição").toBe(true);
    expect(op.classe).toBe(classe);
    expect(op.proximaTentativa).toBeNull();
  });

  it("e não é tentada de novo, nem daqui a muito tempo", async () => {
    filaAdd({ t: "update", id: "o1", fields: { chapter: 2 } });
    await filaEnviar(funcoes({ code: "42501" }));

    daquiA(30 * 24 * 60 * 60_000); // um mês
    const f = funcoes();
    const r = await filaEnviar(f);
    expect(f.atualizar).not.toHaveBeenCalled();
    expect(r.enviados).toBe(0);
  });

  // A regra do bloco: nunca descartar.
  it("mas continua guardada", async () => {
    filaAdd({ t: "update", id: "o1", fields: { chapter: 2 } });
    await filaEnviar(funcoes({ code: "42501" }));
    expect(filaLer(), "a alteração foi descartada").toHaveLength(1);
    expect(filaLer()[0].fields).toEqual({ chapter: 2 });
  });

  it("o envio conta quantas estão presas", async () => {
    filaAdd({ t: "update", id: "o1", fields: { chapter: 2 } });
    const r = await filaEnviar(funcoes({ code: "42501" }));
    expect(r.presas).toBe(1);
  });

  // "Coluna que não existe" fica de FORA dos permanentes de propósito:
  // quem não rodou o .sql ainda vai rodar, e aí a operação passa.
  it("coluna ausente continua tentando, espaçada", async () => {
    filaAdd({ t: "update", id: "o1", fields: { chapter: 2 } });
    await filaEnviar(funcoes({ code: "42703", message: "column does not exist" }));

    const [op] = filaLer();
    expect(op.classe).toBe("ausente");
    expect(op.quarentena).toBeUndefined();
    expect(op.proximaTentativa).toBeTruthy();
  });
});

describe("o teto de tentativas", () => {
  it("depois de sete falhas de rede, a operação vai para a quarentena", async () => {
    filaAdd({ t: "update", id: "o1", fields: { chapter: 2 } });
    const erro = { message: "Failed to fetch" };

    for (let i = 0; i < 7; i++) {
      daquiA(i * 60 * 60_000);
      await filaEnviar(funcoes(erro));
    }

    const [op] = filaLer();
    expect(op.tentativas).toBe(7);
    expect(op.quarentena, "continuou tentando para sempre").toBe(true);
    expect(filaLer(), "foi descartada em vez de guardada").toHaveLength(1);
  });

  // Uma operação presa não pode impedir as outras de saírem.
  it("a presa não segura a fila", async () => {
    filaAdd({ t: "update", id: "presa", fields: { chapter: 1 } });
    await filaEnviar(funcoes({ code: "42501" }));

    filaAdd({ t: "update", id: "nova", fields: { chapter: 9 } });
    const f = funcoes();
    const r = await filaEnviar(f);

    expect(f.atualizar).toHaveBeenCalledTimes(1);
    expect(f.atualizar).toHaveBeenCalledWith("nova", { chapter: 9 });
    expect(r.enviados).toBe(1);
    expect(filaLer(), "a presa foi embora junto").toHaveLength(1);
  });
});
