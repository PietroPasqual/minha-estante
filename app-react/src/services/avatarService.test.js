import { describe, it, expect, beforeEach, vi } from "vitest";

const upload = vi.fn(async () => ({ error: null }));
const list = vi.fn(async () => ({ data: [] }));
const remove = vi.fn(async () => ({ error: null }));
const getPublicUrl = vi.fn(() => ({ data: { publicUrl: "https://x/nova.jpg" } }));

vi.mock("../lib/supabase", () => ({
  sb: { storage: { from: () => ({ upload, list, remove, getPublicUrl }) } },
}));

import { descartarAvatar, enviarAvatar, limparAvatarsAntigos } from "./avatarService";

const arquivo = (nome = "foto.jpg") => ({ name: nome, type: "image/jpeg", size: 1000 });

beforeEach(() => {
  upload.mockClear();
  list.mockClear();
  remove.mockClear();
  upload.mockResolvedValue({ error: null });
  list.mockResolvedValue({ data: [] });
  remove.mockResolvedValue({ error: null });
});

// ---------- enviar não pode apagar ----------
// A faxina vivia dentro do envio, ANTES de o perfil aceitar a foto nova.
// Uma gravação de perfil que falhasse deixava o perfil apontando para um
// arquivo recém-apagado: a foto sumia da tela de todo mundo, sem volta.
describe("enviar a foto", () => {
  it("envia e não apaga nada", async () => {
    const r = await enviarAvatar(arquivo(), "u1");
    expect(upload).toHaveBeenCalledTimes(1);
    expect(remove, "o envio apagou a foto anterior antes do perfil aceitar").not.toHaveBeenCalled();
    expect(r.url).toBe("https://x/nova.jpg");
  });

  // Sem o caminho, quem chamou não tem como desfazer o envio.
  it("devolve o caminho do arquivo que subiu", async () => {
    const r = await enviarAvatar(arquivo(), "u1");
    expect(r.caminho).toBe(upload.mock.calls[0][0]);
    expect(r.caminho.startsWith("u1/")).toBe(true);
  });

  it("envio que falha não devolve nada e não apaga", async () => {
    upload.mockResolvedValue({ error: { message: "falhou" } });
    await expect(enviarAvatar(arquivo(), "u1")).rejects.toThrow();
    expect(remove).not.toHaveBeenCalled();
  });

  // `startsWith("image/")` aceitava `image/svg+xml`, que é um documento
  // com script dentro, e formatos que o navegador de outra pessoa pode
  // não desenhar.
  it.each(["image/svg+xml", "image/gif", "application/pdf", "text/html"])(
    "recusa %s antes de enviar",
    async (type) => {
      await expect(enviarAvatar({ name: "x", type, size: 10 }, "u1")).rejects.toThrow(
        /JPG, PNG ou WebP/i
      );
      expect(upload).not.toHaveBeenCalled();
    }
  );

  it.each(["image/jpeg", "image/png", "image/webp"])("aceita %s", async (type) => {
    await expect(enviarAvatar({ name: "x", type, size: 10 }, "u1")).resolves.toBeTruthy();
  });

  it("imagem grande demais é recusada antes de enviar", async () => {
    await expect(
      enviarAvatar({ name: "x.jpg", type: "image/jpeg", size: 9 * 1024 * 1024 }, "u1")
    ).rejects.toThrow(/grande/i);
    expect(upload).not.toHaveBeenCalled();
  });
});

// ---------- a faxina, agora depois da confirmação ----------
describe("limpar as fotos antigas", () => {
  it("apaga as anteriores e mantém a que o perfil está usando", async () => {
    list.mockResolvedValue({
      data: [{ name: "antiga1.jpg" }, { name: "antiga2.png" }, { name: "nova.jpg" }],
    });
    await limparAvatarsAntigos("u1", "u1/nova.jpg");
    expect(remove).toHaveBeenCalledTimes(1);
    const apagados = remove.mock.calls[0][0];
    expect(apagados).toEqual(["u1/antiga1.jpg", "u1/antiga2.png"]);
    expect(apagados.every((c) => c.startsWith("u1/"))).toBe(true);
  });

  it("primeira foto da conta: nada a apagar", async () => {
    list.mockResolvedValue({ data: [{ name: "nova.jpg" }] });
    await limparAvatarsAntigos("u1", "u1/nova.jpg");
    expect(remove).not.toHaveBeenCalled();
  });

  it("só mexe na pasta de quem enviou", async () => {
    list.mockResolvedValue({ data: [{ name: "velha.jpg" }] });
    await limparAvatarsAntigos("u9", "u9/nova.jpg");
    expect(list).toHaveBeenCalledWith("u9");
    expect(remove.mock.calls[0][0]).toEqual(["u9/velha.jpg"]);
  });

  it("falha na faxina não vira erro: a foto nova já está no ar", async () => {
    list.mockRejectedValue(new Error("sem permissão"));
    await expect(limparAvatarsAntigos("u1", "u1/nova.jpg")).resolves.toBeUndefined();
  });
});

// ---------- desfazer o envio ----------
describe("descartar a foto que o perfil recusou", () => {
  it("apaga só o arquivo recém-enviado", async () => {
    await descartarAvatar("u1/nova.jpg");
    expect(remove).toHaveBeenCalledWith(["u1/nova.jpg"]);
  });

  it("sem caminho, não apaga nada", async () => {
    await descartarAvatar(null);
    expect(remove).not.toHaveBeenCalled();
  });

  // Quem chama está no meio de tratar outro erro e vai mostrar aquele.
  it("falha ao descartar não vira erro", async () => {
    remove.mockRejectedValue(new Error("sem permissão"));
    await expect(descartarAvatar("u1/nova.jpg")).resolves.toBeUndefined();
  });
});
