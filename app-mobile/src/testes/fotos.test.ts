import { TAMANHO_MAXIMO } from "@/nucleo/imagem";
import {
  enviarCapaDaObra,
  tirarFoto,
  trocarFoto,
  type ClienteDeFotos,
} from "@/recursos/perfil/fotos";

const IMG = { uri: "file:///f.jpg", tipo: "image/jpeg", tamanho: 1000 };

function cliente(sobre: Partial<ClienteDeFotos> = {}) {
  const c = {
    lerBytes: jest.fn(async () => new ArrayBuffer(10)),
    enviar: jest.fn(async () => ({ error: null })),
    urlPublica: jest.fn((b: string, p: string) => `https://x/${b}/${p}`),
    listar: jest.fn(async () => ["velho.jpg", "novo"]),
    remover: jest.fn(async () => ({})),
    gravar: jest.fn(async () => ({ error: null, data: { user_id: "u" } })),
    ...sobre,
  };
  return c as unknown as { [K in keyof ClienteDeFotos]: jest.Mock } & ClienteDeFotos;
}

describe("trocarFoto", () => {
  it("envia, grava a URL e SÓ DEPOIS apaga as antigas", async () => {
    const ordem: string[] = [];
    const c = cliente({
      enviar: jest.fn(async () => (ordem.push("enviar"), { error: null })),
      gravar: jest.fn(async () => (ordem.push("gravar"), { error: null, data: {} })),
      remover: jest.fn(async () => (ordem.push("remover"), {})),
    });
    const r = await trocarFoto(c, "avatar_url", "u", IMG);
    expect(r.estado).toBe("ok");
    expect(ordem).toEqual(["enviar", "gravar", "remover"]);
    const apagados = c.remover.mock.calls[0]?.[1] as string[];
    expect(apagados).toEqual(["u/velho.jpg", "u/novo"]);
  });

  it("o perfil recusa: o arquivo novo sai e a antiga NÃO é tocada", async () => {
    const c = cliente({ gravar: jest.fn(async () => ({ error: { code: "23514" }, data: null })) });
    const r = await trocarFoto(c, "banner_url", "u", IMG);
    expect(r).toMatchObject({ estado: "erro" });
    expect(c.remover).toHaveBeenCalledTimes(1);
    expect((c.remover.mock.calls[0]?.[1] as string[])[0]).toMatch(/^u\/\d+-\w+\.jpg$/);
    expect(c.listar).not.toHaveBeenCalled();
  });

  it("tipo ruim e imagem grande são barrados antes da rede", async () => {
    const c = cliente();
    expect(await trocarFoto(c, "avatar_url", "u", { ...IMG, tipo: "image/svg+xml" })).toMatchObject(
      {
        estado: "erro",
      }
    );
    expect(
      await trocarFoto(c, "avatar_url", "u", { ...IMG, tamanho: TAMANHO_MAXIMO + 1 })
    ).toMatchObject({ estado: "erro" });
    expect(c.lerBytes).not.toHaveBeenCalled();
  });

  it("o tamanho dos bytes vale mais que o informado pelo seletor", async () => {
    const c = cliente({ lerBytes: jest.fn(async () => new ArrayBuffer(TAMANHO_MAXIMO + 1)) });
    const r = await trocarFoto(c, "avatar_url", "u", { ...IMG, tamanho: null });
    expect(r).toEqual({ estado: "erro", mensagem: "Imagem muito grande (máx. 5 MB)." });
    expect(c.enviar).not.toHaveBeenCalled();
  });

  it("falha de leitura, de envio ou de rede vira frase, sem lançar", async () => {
    expect(
      await trocarFoto(
        cliente({ lerBytes: jest.fn(async () => Promise.reject(new Error("x"))) }),
        "avatar_url",
        "u",
        IMG
      )
    ).toMatchObject({ estado: "erro" });
    expect(
      await trocarFoto(
        cliente({ enviar: jest.fn(async () => ({ error: new Error("x") })) }),
        "avatar_url",
        "u",
        IMG
      )
    ).toMatchObject({ estado: "erro" });
    const semRede = cliente({ gravar: jest.fn(async () => Promise.reject(new TypeError("rede"))) });
    expect(await trocarFoto(semRede, "avatar_url", "u", IMG)).toMatchObject({ estado: "erro" });
  });

  it("a faxina falhar não derruba a troca", async () => {
    const c = cliente({ listar: jest.fn(async () => Promise.reject(new Error("x"))) });
    expect((await trocarFoto(c, "avatar_url", "u", IMG)).estado).toBe("ok");
  });
});

describe("tirarFoto", () => {
  it("o perfil deixa de apontar primeiro; depois a pasta esvazia", async () => {
    const c = cliente({ listar: jest.fn(async () => ["a.jpg", "b.jpg"]) });
    expect(await tirarFoto(c, "avatar_url", "u")).toEqual({ estado: "ok", url: null });
    expect(c.gravar).toHaveBeenCalledWith("u", "avatar_url", null);
    expect(c.remover).toHaveBeenCalledWith("avatars", ["u/a.jpg", "u/b.jpg"]);
  });
  it("se o perfil recusa, nada é apagado", async () => {
    const c = cliente({ gravar: jest.fn(async () => ({ error: { code: "x" }, data: null })) });
    expect((await tirarFoto(c, "banner_url", "u")).estado).toBe("erro");
    expect(c.remover).not.toHaveBeenCalled();
  });
});

describe("enviarCapaDaObra", () => {
  it("sobe para o balde das capas e NÃO apaga nada (outras estantes apontam para ela)", async () => {
    const c = cliente();
    const r = await enviarCapaDaObra(c, "u", { ...IMG, tipo: "image/gif" });
    expect(r).toMatchObject({ estado: "ok", url: expect.stringContaining("/capas/u/") });
    expect(c.enviar.mock.calls[0]?.[0]).toBe("capas");
    expect(c.remover).not.toHaveBeenCalled();
    expect(c.gravar).not.toHaveBeenCalled();
  });
});
