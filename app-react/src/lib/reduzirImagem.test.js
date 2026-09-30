import { describe, it, expect, vi } from "vitest";
import { reduzirParaCorte, LADO_MAXIMO } from "./reduzirImagem";

const arquivo = new Blob(["x"], { type: "image/jpeg" });

const bitmapDe = (width, height) => ({ width, height, close: vi.fn() });

const canvasFalso = () => {
  const desenhos = [];
  const criado = {};
  const criarCanvas = (w, h) => {
    Object.assign(criado, { w, h });
    return {
      getContext: () => ({ drawImage: (...a) => desenhos.push(a) }),
      toBlob: (cb, tipo, q) => cb(new Blob(["reduzida"], { type: tipo, q })),
    };
  };
  return { criarCanvas, desenhos, criado };
};

describe("a foto entra no corte reduzida", () => {
  it("a foto grande da câmera sai com o lado maior em 1600 px, na mesma proporção", async () => {
    const bmp = bitmapDe(4000, 3000);
    const { criarCanvas, criado, desenhos } = canvasFalso();
    const r = await reduzirParaCorte(arquivo, { criarBitmap: async () => bmp, criarCanvas });
    expect(r).not.toBe(arquivo);
    expect(r.type).toBe("image/jpeg");
    expect(criado).toEqual({ w: LADO_MAXIMO, h: 1200 });
    expect(desenhos[0].slice(1)).toEqual([0, 0, LADO_MAXIMO, 1200]);
    // o bitmap grande é solto logo
    expect(bmp.close).toHaveBeenCalled();
  });

  it("de pé, o lado maior é a altura", async () => {
    const { criarCanvas, criado } = canvasFalso();
    await reduzirParaCorte(arquivo, { criarBitmap: async () => bitmapDe(3000, 4000), criarCanvas });
    expect(criado).toEqual({ w: 1200, h: LADO_MAXIMO });
  });

  it("a foto que já é pequena passa como está", async () => {
    const bmp = bitmapDe(1200, 900);
    const criarCanvas = vi.fn();
    const r = await reduzirParaCorte(arquivo, { criarBitmap: async () => bmp, criarCanvas });
    expect(r).toBe(arquivo);
    expect(criarCanvas).not.toHaveBeenCalled();
    expect(bmp.close).toHaveBeenCalled();
  });

  it("navegador sem createImageBitmap: o arquivo original, como sempre foi", async () => {
    const r = await reduzirParaCorte(arquivo, { criarBitmap: undefined });
    expect(r).toBe(arquivo);
  });

  it("formato que o navegador não decodifica: o arquivo original", async () => {
    const r = await reduzirParaCorte(arquivo, {
      criarBitmap: async () => {
        throw new Error("InvalidStateError");
      },
    });
    expect(r).toBe(arquivo);
  });

  it("canvas que não exporta: o arquivo original", async () => {
    const bmp = bitmapDe(4000, 3000);
    const r = await reduzirParaCorte(arquivo, {
      criarBitmap: async () => bmp,
      criarCanvas: () => ({ getContext: () => ({ drawImage() {} }), toBlob: (cb) => cb(null) }),
    });
    expect(r).toBe(arquivo);
    expect(bmp.close).toHaveBeenCalled();
  });
});
