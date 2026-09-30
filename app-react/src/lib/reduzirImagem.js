// ---------- a foto da câmera é grande demais para o corte ----------
// O modal de corte desenha a foto escolhida inteira num `<img>`, e sai
// dele uma imagem de 480×480 (AvatarCropModal.jsx). Uma foto de celular
// tem 12, 50, 108 megapixels: decodificada, são de 48 MB a mais de
// 400 MB de memória, presos enquanto a pessoa ajusta o corte e até o
// envio terminar. Num Android com pouca memória, é o suficiente para o
// Chrome derrubar a aba — e em 24/09/2026 a aba caiu logo depois do
// envio, três vezes seguidas (ver lib/avatarPendente.js).
//
// Reduzida a 1600 px no lado maior, a foto continua sobrando para o
// recorte (o círculo final tem 480 px, e o zoom vai até 3×), e ocupa
// menos de 10 MB decodificada.
//
// ---------- e quando não dá, fica como estava ----------
// Navegador sem `createImageBitmap`, formato que ele não decodifica,
// canvas que falha: devolve o arquivo original, e o corte funciona como
// sempre funcionou. Reduzir é economia, não requisito.
//
// A orientação do EXIF entra na redução: o `createImageBitmap` aplica a
// da imagem por padrão (`imageOrientation: "from-image"`), e a foto
// reduzida já sai de pé — sem EXIF nenhum para alguém ler de novo.

export const LADO_MAXIMO = 1600;

/**
 * @param {Blob} arquivo
 * @param {{
 *   lado?: number,
 *   criarBitmap?: (b: Blob) => Promise<{ width: number, height: number, close?: () => void }>,
 *   criarCanvas?: (w: number, h: number) => { getContext: (t: string) => any, toBlob: (cb: (b: Blob|null) => void, tipo: string, q: number) => void },
 * }} [opcoes]
 * @returns {Promise<Blob>} a foto reduzida, ou o próprio arquivo
 */
export async function reduzirParaCorte(arquivo, opcoes = {}) {
  const {
    lado = LADO_MAXIMO,
    criarBitmap = globalThis.createImageBitmap,
    criarCanvas = (w, h) => {
      const c = globalThis.document.createElement("canvas");
      c.width = w;
      c.height = h;
      return c;
    },
  } = opcoes;
  if (typeof criarBitmap !== "function") return arquivo;

  let bitmap = null;
  try {
    bitmap = await criarBitmap(arquivo);
    const { width, height } = bitmap;
    const maior = Math.max(width, height);
    if (!(maior > lado)) return arquivo;

    const escala = lado / maior;
    const w = Math.max(1, Math.round(width * escala));
    const h = Math.max(1, Math.round(height * escala));
    const canvas = criarCanvas(w, h);
    const ctx = canvas.getContext("2d");
    if (!ctx) return arquivo;
    ctx.drawImage(bitmap, 0, 0, w, h);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    return blob || arquivo;
  } catch {
    return arquivo;
  } finally {
    // O bitmap grande é justamente o que se quer soltar logo.
    try {
      bitmap?.close?.();
    } catch {
      /* já solto */
    }
  }
}
