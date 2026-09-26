import { useRef } from "react";
import { campoDeFogo, CHAMA, grade, pintarNiveis, rgbDe } from "../lib/molduraViva";
import { useLacoDeMoldura } from "../hooks/useLacoDeMoldura";

// ---------- A Chama viva: fogo desenhado num canvas ----------
// A moldura Chama imita a "Fire" da loja de pontos da Steam: uma faixa
// grossa de fogo de desenho animado em volta da foto, em três faixas de
// cor (coral por fora, laranja, amarelo no mais quente), com as lambidas
// apontando para cima e gotas que se soltam e sobem. O desenho é o campo
// de calor de lib/molduraViva.js (ver lá), com a receita CHAMA.
//
// O `MolduraArte` só monta este componente na moldura VIVA (o avatar do
// perfil, o de um amigo, a amostra escolhida nas Configurações) e nunca
// para quem pediu menos movimento; nos avatares pequenos fica o SVG
// parado, com o mesmo desenho.

/** Prepara a Chama num canvas e devolve o desenho de um quadro. */
function criarChama(canvas) {
  const ctx = canvas.getContext("2d");
  const tela = document.createElement("canvas");
  const tx = tela.getContext("2d");
  if (!ctx || !tx) return null;
  const pixel = document.createElement("canvas");
  pixel.width = pixel.height = 1;
  const calor = campoDeFogo(CHAMA.campo);
  let niveis = null;
  let leuCoresEm = -Infinity;
  let img = null;
  let pose = -1;
  let larguraAntes = 0;

  return ({ t, ms, W, H, k }) => {
    // A "Fire" é animação de desenho: 5 poses de 110 ms que se repetem, o
    // fogo "fervendo" aos saltos, e não deslizando. Aqui o fogo também
    // anda aos saltos de 110 ms — entre um e outro, o quadro fica — e
    // cada salto mistura um passo do tempo com uma de cinco poses.
    const agora = Math.floor(t / CHAMA.salto);
    if (agora === pose && W === larguraAntes) return;
    pose = agora;
    larguraAntes = W;
    const tempo = agora * CHAMA.salto + (agora % 5) * 0.9;
    // relidas a cada segundo, para acompanhar tema e cor escolhida
    if (ms - leuCoresEm > 1000) {
      niveis = CHAMA.niveis.map(({ limite, cor }) => ({ limite, cor: rgbDe(canvas, cor, pixel) }));
      leuCoresEm = ms;
    }
    // O fogo é pintado numa tela de até 300 px e esticado: o calor vem de
    // uma grade de uma unidade, e pintar mais pixels só custaria tempo.
    const esc = Math.min(1, 300 / W);
    const lado = Math.max(1, Math.round(W * esc));
    if (tela.width !== lado || !img) {
      tela.width = tela.height = lado;
      img = tx.createImageData(lado, lado);
    }
    calor.avancar(agora * CHAMA.salto);
    pintarNiveis(img, grade(calor, tempo, 1), k * esc, niveis, 0.07);
    tx.putImageData(img, 0, 0);
    // a beirada macia da referência, que é quase um brilho
    ctx.clearRect(0, 0, W, H);
    ctx.filter = `blur(${0.45 * k}px)`;
    ctx.drawImage(tela, 0, 0, W, H);
    ctx.filter = "none";
  };
}

export default function MolduraChamaViva() {
  const ref = useRef(null);
  useLacoDeMoldura(ref, criarChama);
  return (
    <canvas
      ref={ref}
      className="moldura-arte moldura-viva"
      data-moldura="chama"
      aria-hidden="true"
      // o canvas não estica sozinho com `inset` (ele tem tamanho próprio),
      // então a medida de 150% da foto vai escrita
      style={{ width: "150%", height: "150%" }}
    />
  );
}
