import { describe, it, expect, beforeEach, vi } from "vitest";

const upload = vi.fn(async () => ({ error: null }));
const list = vi.fn(async () => ({ data: [] }));
const remove = vi.fn(async () => ({ error: null }));
const getPublicUrl = vi.fn(() => ({ data: { publicUrl: "https://x/nova.jpg" } }));

vi.mock("../lib/supabase", () => ({
  sb: { storage: { from: () => ({ upload, list, remove, getPublicUrl }) } },
}));

import { enviarAvatar } from "./avatarService";

const arquivo = (nome = "foto.jpg") => ({
  name: nome,
  type: "image/jpeg",
  size: 1000,
});

// Trocar a foto criava um arquivo novo e abandonava o anterior no
// Storage. Como só existe uma foto de perfil por pessoa, tudo que não é
// a recém-enviada é lixo — e ela mora numa pasta só dela.
describe("faxina das fotos de perfil antigas", () => {
  beforeEach(() => {
    upload.mockClear();
    list.mockClear();
    remove.mockClear();
    upload.mockResolvedValue({ error: null });
  });

  it("apaga as anteriores e mantém a nova", async () => {
    let enviada = null;
    upload.mockImplementation(async (caminho) => {
      enviada = caminho;
      return { error: null };
    });
    list.mockImplementation(async () => ({
      data: [{ name: "antiga1.jpg" }, { name: "antiga2.png" }, { name: enviada.split("/")[1] }],
    }));

    await enviarAvatar(arquivo(), "u1");

    expect(remove).toHaveBeenCalledTimes(1);
    const apagados = remove.mock.calls[0][0];
    expect(apagados).toEqual(["u1/antiga1.jpg", "u1/antiga2.png"]);
    expect(apagados.every((c) => c.startsWith("u1/"))).toBe(true);
  });

  it("primeira foto da conta: nada a apagar", async () => {
    let enviada = null;
    upload.mockImplementation(async (caminho) => {
      enviada = caminho;
      return { error: null };
    });
    list.mockImplementation(async () => ({ data: [{ name: enviada.split("/")[1] }] }));

    await enviarAvatar(arquivo(), "u1");
    expect(remove).not.toHaveBeenCalled();
  });

  it("só mexe na pasta de quem enviou", async () => {
    list.mockResolvedValue({ data: [{ name: "velha.jpg" }] });
    await enviarAvatar(arquivo(), "u9");
    expect(list).toHaveBeenCalledWith("u9");
    expect(remove.mock.calls[0][0]).toEqual(["u9/velha.jpg"]);
  });

  it("falha na faxina não derruba o envio", async () => {
    list.mockRejectedValue(new Error("sem permissão"));
    const url = await enviarAvatar(arquivo(), "u1");
    expect(url).toBe("https://x/nova.jpg");
  });

  it("envio que falha nem tenta apagar nada", async () => {
    upload.mockResolvedValue({ error: { message: "falhou" } });
    await expect(enviarAvatar(arquivo(), "u1")).rejects.toThrow();
    expect(remove).not.toHaveBeenCalled();
  });

  it("arquivo que não é imagem é recusado antes de tudo", async () => {
    await expect(
      enviarAvatar({ name: "x.pdf", type: "application/pdf", size: 10 }, "u1")
    ).rejects.toThrow(/imagem/i);
    expect(upload).not.toHaveBeenCalled();
  });
});
