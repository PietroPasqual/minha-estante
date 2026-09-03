import { describe, expect, it, vi } from "vitest";
import { executarExclusao, Operacoes } from "./executar";

// ---------- o que acontece quando um passo falha ----------
// A seção 5 do `EXCLUSAO-DE-CONTA.md` decidiu: a função CONTINUA depois
// de uma falha e devolve a lista do que não deu. O que ela não pode
// fazer é apagar o Auth com pendência — porque aí a pessoa não entra
// mais para tentar de novo, e o que sobrou vira órfão para sempre.

const UID = "aaaaaaaa-1111-2222-3333-444444444444";

const opsQueDaoCerto = (): Operacoes => ({
  anularCapas: vi.fn(async () => {}),
  listarArquivos: vi.fn(async () => ["um.png"]),
  apagarArquivos: vi.fn(async () => {}),
  anonimizarDenuncias: vi.fn(async () => {}),
  apagarUsuario: vi.fn(async () => {}),
});

describe("o caminho feliz", () => {
  it("faz tudo e não deixa nada para trás", async () => {
    const r = await executarExclusao(opsQueDaoCerto(), UID);
    expect(r.faltou).toEqual([]);
    expect(r.apagado).toEqual(["capas_anuladas", "storage", "denuncias_anonimizadas", "auth"]);
  });

  it("anula as capas ANTES de apagar os arquivos", async () => {
    const ordem: string[] = [];
    const ops = opsQueDaoCerto();
    ops.anularCapas = vi.fn(async () => void ordem.push("capas"));
    ops.apagarArquivos = vi.fn(async () => void ordem.push("arquivos"));

    await executarExclusao(ops, UID);

    // Ao contrário, uma falha no meio deixaria obra apontando para
    // arquivo que já não existe — quebrado E sem conserto automático.
    expect(ordem[0]).toBe("capas");
    expect(ordem).toContain("arquivos");
  });

  it("varre os dois baldes, cada um na pasta da pessoa", async () => {
    const ops = opsQueDaoCerto();
    await executarExclusao(ops, UID);
    expect(ops.listarArquivos).toHaveBeenCalledWith("avatars", `${UID}/`);
    expect(ops.listarArquivos).toHaveBeenCalledWith("capas", `${UID}/`);
  });

  it("pasta vazia não vira chamada de apagar", async () => {
    const ops = opsQueDaoCerto();
    ops.listarArquivos = vi.fn(async () => []);
    const r = await executarExclusao(ops, UID);
    expect(ops.apagarArquivos).not.toHaveBeenCalled();
    expect(r.faltou, "listagem vazia virou falha").toEqual([]);
  });
});

describe("uma falha não leva as outras junto", () => {
  it("capas falhando NÃO impede o resto de rodar", async () => {
    const ops = opsQueDaoCerto();
    ops.anularCapas = vi.fn(async () => {
      throw new Error("banco fora");
    });

    const r = await executarExclusao(ops, UID);

    expect(ops.listarArquivos, "parou no primeiro erro").toHaveBeenCalled();
    expect(ops.anonimizarDenuncias).toHaveBeenCalled();
    expect(r.faltou).toContain("capas_anuladas");
  });

  it("um balde falhando não leva o outro", async () => {
    const ops = opsQueDaoCerto();
    ops.listarArquivos = vi.fn(async (balde: string) => {
      if (balde === "avatars") throw new Error("balde fora");
      return ["capa.png"];
    });

    const r = await executarExclusao(ops, UID);

    expect(ops.apagarArquivos).toHaveBeenCalledWith("capas", ["capa.png"]);
    expect(r.faltou).toContain("storage");
  });
});

describe("o Auth só morre quando o essencial deu certo", () => {
  it("capas falhando: o usuário do Auth NÃO é apagado", async () => {
    const ops = opsQueDaoCerto();
    ops.anularCapas = vi.fn(async () => {
      throw new Error("banco fora");
    });

    const r = await executarExclusao(ops, UID);

    expect(ops.apagarUsuario, "apagou o Auth com pendência").not.toHaveBeenCalled();
    expect(r.faltou).toContain("auth");
    expect(r.apagado).not.toContain("auth");
  });

  // O caso REAL de hoje: o `alter table` do `denunciante_id` não foi
  // rodado, então este passo estoura com violação de not-null.
  it("denúncias falhando (o alter table pendente): o Auth NÃO é apagado", async () => {
    const ops = opsQueDaoCerto();
    ops.anonimizarDenuncias = vi.fn(async () => {
      throw new Error('null value in column "denunciante_id" violates not-null constraint');
    });

    const r = await executarExclusao(ops, UID);

    expect(ops.apagarUsuario).not.toHaveBeenCalled();
    expect(r.faltou).toEqual(expect.arrayContaining(["denuncias_anonimizadas", "auth"]));
  });

  // Arquivo órfão é o único resto tolerável: ninguém o alcança depois que
  // a obra some. Travar a exclusão por causa dele deixaria a pessoa presa
  // a uma conta que ela pediu para apagar.
  it("mas o Storage falhando NÃO trava a exclusão", async () => {
    const ops = opsQueDaoCerto();
    ops.listarArquivos = vi.fn(async () => {
      throw new Error("storage fora");
    });

    const r = await executarExclusao(ops, UID);

    expect(ops.apagarUsuario, "o storage travou a exclusão").toHaveBeenCalledWith(UID);
    expect(r.apagado).toContain("auth");
    expect(r.faltou).toEqual(["storage"]);
  });

  it("o próprio Auth falhando também é relatado", async () => {
    const ops = opsQueDaoCerto();
    ops.apagarUsuario = vi.fn(async () => {
      throw new Error("admin fora");
    });

    const r = await executarExclusao(ops, UID);
    expect(r.faltou).toEqual(["auth"]);
  });
});

describe("o relatório não repete", () => {
  it("os dois baldes falhando dizem `storage` uma vez só", async () => {
    const ops = opsQueDaoCerto();
    ops.listarArquivos = vi.fn(async () => {
      throw new Error("fora");
    });
    const r = await executarExclusao(ops, UID);
    expect(r.faltou.filter((p) => p === "storage")).toHaveLength(1);
  });
});
