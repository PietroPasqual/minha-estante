import { useRef } from "react";
import { apoio, corDe, labaredas, pintarLabaredas, SOMBRA, tingir } from "../lib/molduraViva";
import { useLacoDeMoldura } from "../hooks/useLacoDeMoldura";

// ---------- A Sombra viva: fogo negro desenhado num canvas ----------
// A moldura Sombra imita a "Shadow Fire" da loja de pontos da Steam
// (Don't Starve Together): uma linha violeta fina com LASCAS negras de
// ponta afiada por cima, que fervem a cada quadro, e fiapos que se soltam
// e sobem. O desenho é o das labaredas (lib/molduraViva.js), o mesmo da
// Chama, e a receita — medidas e cores — mora lá também (SOMBRA), porque
// o SVG parado do MolduraArte desenha o mesmo fogo.
//
// A versão anterior desenhava a linha com centenas de manchas redondas e
// macias, e lia como fumaça (o dono pediu para melhorar "tendo base" na
// Shadow Fire): ampliada cinco vezes, a referência é angulosa, e é a
// ponta afiada que faz a sombra parecer fogo.
//
// O `MolduraArte` só monta este componente na moldura VIVA (o avatar do
// perfil, o de um amigo, a amostra escolhida nas Configurações) e nunca
// para quem pediu menos movimento; nos avatares pequenos fica o SVG
// parado.

/** Prepara a Sombra num canvas e devolve o desenho de um quadro. */
function criarSombra(canvas) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  // Duas máscaras — tudo (a linha, as lascas e os fiapos) e só as lascas
  // — e duas telas de apoio para as cópias tingidas.
  const tudo = document.createElement("canvas");
  const ux = tudo.getContext("2d");
  const lascas = document.createElement("canvas");
  const lx = lascas.getContext("2d");
  const tinta = document.createElement("canvas");
  const tinta2 = document.createElement("canvas");
  if (!ux || !lx) return null;
  const quadro = labaredas(SOMBRA.receita);
  let cores = { violeta: "#000", brilho: "#000", lasca: "#000" };
  let leuCoresEm = -Infinity;

  return ({ t, ms, W, H, k }) => {
    for (const c of [tudo, lascas, tinta, tinta2]) apoio(W, H, c);
    // relidas a cada segundo, para acompanhar a troca de tema
    if (ms - leuCoresEm > 1000) {
      cores = {
        violeta: corDe(canvas, SOMBRA.cores.violeta),
        brilho: corDe(canvas, SOMBRA.cores.brilho),
        lasca: corDe(canvas, SOMBRA.cores.lasca),
      };
      leuCoresEm = ms;
    }
    const X = (u) => (u + 25) * k;
    const Y = (v) => (v + 25) * k;
    const geo = quadro(t);
    ux.clearRect(0, 0, W, H);
    lx.clearRect(0, 0, W, H);
    pintarLabaredas(ux, geo, { X, Y, k, linha: SOMBRA.linha });
    pintarLabaredas(lx, geo, { X, Y, k });

    // ---------- a composição ----------
    // De trás para a frente: o brilho violeta largo (com um pouco da cor
    // da pessoa), a beirada violeta — tudo engrossado —, e as lascas
    // quase pretas por cima. Onde não há lasca, sobra a linha violeta.
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.filter = `blur(${2.4 * k}px)`;
    ctx.globalAlpha = 0.45;
    ctx.drawImage(tingir(tinta, tudo, cores.brilho, 1, k), 0, 0);
    ctx.globalAlpha = 1;
    ctx.filter = `blur(${0.45 * k}px)`;
    ctx.drawImage(tingir(tinta, tudo, cores.violeta, 0.5, k), 0, 0);
    ctx.filter = `blur(${0.45 * k}px)`;
    ctx.drawImage(tingir(tinta2, lascas, cores.lasca, 0, k), 0, 0);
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
