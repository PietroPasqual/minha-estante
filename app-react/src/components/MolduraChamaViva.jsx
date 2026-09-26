import { useRef } from "react";
import { apoio, CHAMA, corDe, labaredas, pintarLabaredas, tingir } from "../lib/molduraViva";
import { useLacoDeMoldura } from "../hooks/useLacoDeMoldura";

// ---------- A Chama viva: fogo desenhado num canvas ----------
// A moldura Chama imita a "Fire" da loja de pontos da Steam: uma faixa
// GROSSA de fogo de desenho animado em volta da foto, em três faixas de
// cor (coral por fora, laranja, amarelo por dentro), de borda arredondada,
// que ondula e engorda em calombos; no alto, línguas curtas sobem para
// fora, e embaixo sobem para dentro do quadro, soltando bolinhas de fogo
// e brasas. As medidas e as cores foram lidas na referência, na mesma
// régua da Sombra, e moram em lib/molduraViva.js (CHAMA), com o motor —
// o mesmo das labaredas da Sombra, sem as lascas afiadas.
//
// O `MolduraArte` só monta este componente na moldura VIVA (o avatar do
// perfil, o de um amigo, a amostra escolhida nas Configurações) e nunca
// para quem pediu menos movimento; nos avatares pequenos fica o SVG
// parado, com o mesmo desenho.

/** Prepara a Chama num canvas e devolve o desenho de um quadro. */
function criarChama(canvas) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  // Três máscaras, uma por faixa de cor — o fogo inteiro (coral), o meio
  // (laranja) e o núcleo (amarelo), cada uma o corpo mais fino (ver
  // CHAMA.mascaras) — e a tela de apoio para as cópias tingidas.
  const tudo = document.createElement("canvas");
  const ux = tudo.getContext("2d");
  const meio = document.createElement("canvas");
  const mx = meio.getContext("2d");
  const nucleo = document.createElement("canvas");
  const nx = nucleo.getContext("2d");
  const tinta = document.createElement("canvas");
  if (!ux || !mx || !nx) return null;
  const quadro = labaredas(CHAMA.receita);
  let cores = { borda: "#000", corpo: "#000", miolo: "#000" };
  let leuCoresEm = -Infinity;

  return ({ t, ms, W, H, k }) => {
    for (const c of [tudo, meio, nucleo, tinta]) apoio(W, H, c);
    // relidas a cada segundo, para acompanhar tema e cor escolhida
    if (ms - leuCoresEm > 1000) {
      cores = {
        borda: corDe(canvas, CHAMA.cores.borda),
        corpo: corDe(canvas, CHAMA.cores.corpo),
        miolo: corDe(canvas, CHAMA.cores.miolo),
      };
      leuCoresEm = ms;
    }
    const X = (u) => (u + 25) * k;
    const Y = (v) => (v + 25) * k;
    const geo = quadro(t);
    for (const c of [ux, mx, nx]) c.clearRect(0, 0, W, H);
    pintarLabaredas(ux, geo, { X, Y, k, linha: CHAMA.linha });
    pintarLabaredas(mx, geo, { X, Y, k, ...CHAMA.mascaras.meio });
    pintarLabaredas(nx, geo, { X, Y, k, ...CHAMA.mascaras.nucleo });

    // ---------- a composição ----------
    // De trás para a frente: um brilho quente curto, o coral por fora (o
    // fogo inteiro, um pouco engrossado), o laranja e o amarelo por
    // dentro. Borrões pequenos: a borda da referência é definida, e
    // borrar mais deixava o fogo com cara de neon.
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.filter = `blur(${2.4 * k}px)`;
    ctx.globalAlpha = 0.15;
    ctx.drawImage(tingir(tinta, tudo, cores.borda, 1.2, k), 0, 0);
    ctx.globalAlpha = 1;
    ctx.filter = `blur(${0.35 * k}px)`;
    ctx.drawImage(tingir(tinta, tudo, cores.borda, 0.5, k), 0, 0);
    ctx.filter = `blur(${0.4 * k}px)`;
    ctx.drawImage(tingir(tinta, meio, cores.corpo, 0, k), 0, 0);
    ctx.filter = `blur(${0.45 * k}px)`;
    ctx.drawImage(tingir(tinta, nucleo, cores.miolo, 0, k), 0, 0);
    ctx.restore();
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
