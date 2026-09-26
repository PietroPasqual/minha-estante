import { useRef } from "react";
import { campoDeFogo, grade, pintarNiveis, rgbDe, SOMBRA } from "../lib/molduraViva";
import { useLacoDeMoldura } from "../hooks/useLacoDeMoldura";

// ---------- A Sombra viva: fogo de sombra desenhado num canvas ----------
// A moldura Sombra imita a "Shadow Fire" da loja de pontos da Steam: uma
// linha violeta fina em volta da foto, com massas de fogo preto por cima,
// de beirada violeta, as lambidas apontando para cima e um brilho violeta
// em volta. O desenho é o campo de calor de lib/molduraViva.js (ver lá),
// com a receita SOMBRA.
//
// O `MolduraArte` só monta este componente na moldura VIVA (o avatar do
// perfil, o de um amigo, a amostra escolhida nas Configurações) e nunca
// para quem pediu menos movimento; nos avatares pequenos fica o SVG
// parado, com o mesmo desenho.

/** Prepara a Sombra num canvas e devolve o desenho de um quadro. */
function criarSombra(canvas) {
  const ctx = canvas.getContext("2d");
  const tela = document.createElement("canvas");
  const tx = tela.getContext("2d");
  const brilho = document.createElement("canvas");
  const bx = brilho.getContext("2d");
  if (!ctx || !tx || !bx) return null;
  const pixel = document.createElement("canvas");
  pixel.width = pixel.height = 1;
  const calor = campoDeFogo(SOMBRA.campo);
  let niveis = null;
  let corDoBrilho = "#000";
  let leuCoresEm = -Infinity;
  let img = null;

  return ({ t, ms, W, H, k }) => {
    // relidas a cada segundo, para acompanhar tema e cor escolhida
    if (ms - leuCoresEm > 1000) {
      niveis = SOMBRA.niveis.map(({ limite, cor }) => ({ limite, cor: rgbDe(canvas, cor, pixel) }));
      corDoBrilho = `rgb(${rgbDe(canvas, SOMBRA.brilho, pixel).join(" ")})`;
      leuCoresEm = ms;
    }
    // pintada numa tela de até 300 px e esticada (ver a Chama)
    const esc = Math.min(1, 300 / W);
    const lado = Math.max(1, Math.round(W * esc));
    if (tela.width !== lado || !img) {
      tela.width = tela.height = brilho.width = brilho.height = lado;
      img = tx.createImageData(lado, lado);
    }
    calor.avancar(t);
    // a grade um pouco mais rala que a da Chama: a Sombra anda a 30 quadros
    // por segundo, e a fumaça borrada não mostra a diferença
    pintarNiveis(img, grade(calor, t, 1.25), k * esc, niveis, 0.07);
    tx.putImageData(img, 0, 0);
    // o brilho: a mesma forma, toda violeta, borrada por baixo
    bx.globalCompositeOperation = "source-over";
    bx.clearRect(0, 0, lado, lado);
    bx.drawImage(tela, 0, 0);
    bx.globalCompositeOperation = "source-in";
    bx.fillStyle = corDoBrilho;
    bx.fillRect(0, 0, lado, lado);

    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.filter = `blur(${2.6 * k}px)`;
    ctx.globalAlpha = 0.75;
    ctx.drawImage(brilho, 0, 0, W, H);
    // a fumaça: a beirada do fogo de sombra é macia
    ctx.filter = `blur(${0.55 * k}px)`;
    ctx.globalAlpha = 1;
    ctx.drawImage(tela, 0, 0, W, H);
    ctx.restore();
  };
}

export default function MolduraSombraViva() {
  const ref = useRef(null);
  useLacoDeMoldura(ref, criarSombra);
  return (
    <canvas
      ref={ref}
      className="moldura-arte moldura-viva"
      data-moldura="sombra"
      aria-hidden="true"
      // o canvas não estica sozinho com `inset` (ele tem tamanho próprio),
      // então a medida de 150% da foto vai escrita
      style={{ width: "150%", height: "150%" }}
    />
  );
}
