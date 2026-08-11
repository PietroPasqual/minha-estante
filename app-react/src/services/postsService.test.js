import { describe, it, expect, beforeEach, vi } from "vitest";

const upload = vi.fn(async () => ({ error: null }));
const remove = vi.fn(async () => ({ error: null }));
const getPublicUrl = vi.fn(() => ({ data: { publicUrl: "https://x/posts/u1/nova.jpg" } }));

vi.mock("../lib/supabase", () => ({
  sb: { storage: { from: () => ({ upload, remove, getPublicUrl }) } },
}));

import { enviarImagemDoPost } from "./postsService";

const arquivo = (nome = "foto.jpg", p = {}) => ({
  name: nome,
  type: "image/jpeg",
  size: 1000,
  ...p,
});

beforeEach(() => {
  upload.mockClear();
  remove.mockClear();
  upload.mockResolvedValue({ error: null });
});

// ---------- ao contrário do avatar, nada aqui apaga nada ----------
// Cada post é dono da própria imagem para sempre — não existe "a mais
// recente substitui as outras", porque não existe "a foto do post": há
// uma foto POR post, e todos continuam no feed.
describe("envio da imagem de um post", () => {
  it("envia e devolve a URL pública", async () => {
    const url = await enviarImagemDoPost(arquivo(), "u1");
    expect(url).toBe("https://x/posts/u1/nova.jpg");
    expect(remove).not.toHaveBeenCalled();
  });

  it("vai para a pasta do usuário que enviou", async () => {
    let caminho = null;
    upload.mockImplementation(async (c) => {
      caminho = c;
      return { error: null };
    });
    await enviarImagemDoPost(arquivo(), "u9");
    expect(caminho.startsWith("u9/")).toBe(true);
  });

  it("arquivo que não é imagem é recusado antes de tudo", async () => {
    await expect(
      enviarImagemDoPost({ name: "x.pdf", type: "application/pdf", size: 10 }, "u1")
    ).rejects.toThrow(/imagem/i);
    expect(upload).not.toHaveBeenCalled();
  });

  it("imagem grande demais é recusada antes de tudo", async () => {
    await expect(
      enviarImagemDoPost(arquivo("grande.jpg", { size: 6 * 1024 * 1024 }), "u1")
    ).rejects.toThrow(/máx/i);
    expect(upload).not.toHaveBeenCalled();
  });

  it("envio que falha lança erro", async () => {
    upload.mockResolvedValue({ error: { message: "falhou" } });
    await expect(enviarImagemDoPost(arquivo(), "u1")).rejects.toThrow();
  });
});
