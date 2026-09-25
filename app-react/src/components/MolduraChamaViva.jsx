import { useRef } from "react";
import { apoio, CHAMA, corDe, labaredas, pintarLabaredas, tingir } from "../lib/molduraViva";
import { useLacoDeMoldura } from "../hooks/useLacoDeMoldura";

// ---------- A Chama viva: fogo desenhado num canvas ----------
// A Chama é o mesmo fogo da Sombra — as labaredas da "Shadow Fire" da
// Steam, que o dono deu de base para as duas —, nas cores de fogo: uma
// linha acesa em volta da foto, LASCAS de ponta afiada que atravessam a
// linha e sobem, fiapos que se soltam e brasas. Cada lasca tem a beirada
// coral, o corpo laranja e o miolo amarelo (a mesma lasca, estreita).
// O desenho mora em lib/molduraViva.js, e a receita também (CHAMA),
// porque o SVG parado do MolduraArte desenha o mesmo fogo.
//
// A versão anterior imitava a "Fire" da Steam com manchas redondas e
// macias: uma faixa laranja grossa e borrada, sem ponta nenhuma, que nem
// se parecia com a Chama parada. As lascas pontudas são o que faz fogo
// ler como fogo.
//
// O `MolduraArte` só monta este componente na moldura VIVA (o avatar do
// perfil, o de um amigo, a amostra escolhida nas Configurações) e nunca
// para quem pediu menos movimento; nos avatares pequenos fica o SVG
// parado.

/** Prepara a Chama num canvas e devolve o desenho de um quadro. */
function criarChama(canvas) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  // Duas máscaras — o fogo inteiro e o miolo (as lascas estreitas e a
  // linha fina) — e uma tela de apoio para as cópias tingidas.
  const tudo = document.createElement("canvas");
  const ux = tudo.getContext("2d");
  const miolo = document.createElement("canvas");
  const mx = miolo.getContext("2d");
  const tinta = document.createElement("canvas");
  if (!ux || !mx) return null;
  const quadro = labaredas(CHAMA.receita);
  let cores = { borda: "#000", corpo: "#000", miolo: "#000" };
  let leuCoresEm = -Infinity;

  return ({ t, ms, W, H, k }) => {
    for (const c of [tudo, miolo, tinta]) apoio(W, H, c);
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
    ux.clearRect(0, 0, W, H);
    mx.clearRect(0, 0, W, H);
    pintarLabaredas(ux, geo, { X, Y, k, linha: CHAMA.linha });
    pintarLabaredas(mx, geo, { X, Y, k, linha: CHAMA.linha * 0.4, estreitas: true, brasas: false });

    // ---------- a composição ----------
    // De trás para a frente: um brilho quente curto, a beirada coral (o
    // fogo inteiro, um pouco engrossado), o corpo laranja e o miolo
    // amarelo. Borrões pequenos: a borda da referência é definida, e
    // borrar mais deixava o fogo com cara de neon.
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.filter = `blur(${2.6 * k}px)`;
    ctx.globalAlpha = 0.4;
    ctx.drawImage(tingir(tinta, tudo, cores.borda, 1, k), 0, 0);
    ctx.globalAlpha = 1;
    ctx.filter = `blur(${0.35 * k}px)`;
    ctx.drawImage(tingir(tinta, tudo, cores.borda, 0.45, k), 0, 0);
    ctx.drawImage(tingir(tinta, tudo, cores.corpo, 0, k), 0, 0);
    ctx.filter = `blur(${0.4 * k}px)`;
    ctx.drawImage(tingir(tinta, miolo, cores.miolo, 0, k), 0, 0);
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
