import { useRef } from "react";
import { apoio, contornoVivo, corDe, PASSO, picoDeCanto, ruido, tingir } from "../lib/molduraViva";
import { useLacoDeMoldura } from "../hooks/useLacoDeMoldura";

// ---------- A Chama viva: fogo desenhado num canvas ----------
// A moldura Chama imita a "Fire" da loja de pontos da Steam (app
// 1929290). Estudada quadro a quadro (5 desenhos a ~9 por segundo), ela é
// uma faixa GROSSA e macia de fogo em volta da foto: laranja por fora,
// amarelo por dentro, borda levemente esfumada, formas arredondadas de
// desenho animado — sem pontas afiadas —, que ondula e engorda em
// calombos. Do topo e dos cantos sobem línguas que balançam, e soltam-se
// brasinhas.
//
// A versão SVG anterior era o oposto (fina, cheia de pontinhas, amarelo
// em manchas). Esta usa o mesmo motor da Sombra (lib/molduraViva.js):
// manchas ao longo da borda recalculadas por ruído a cada quadro, mais
// partículas. O `MolduraArte` só a monta na moldura VIVA (o avatar do
// perfil, o de um amigo, a amostra escolhida nas Configurações) e nunca
// para quem pediu menos movimento; nos avatares pequenos continua o SVG
// parado.

// Canto quase reto, como o da referência.
const RAIO = 3;
const FOLGA = 0.6;
const contorno = (s, folga) => contornoVivo(s, folga, RAIO);

// Os cantos esquentam — mais os de baixo, onde o fogo da referência junta.
const CANTOS = [
  [0.375, 1, 0.035],
  [0.625, 1.1, 0.04],
  [0.875, 0.8, 0.03],
  [0.125, 0.6, 0.025],
];

// ---------- as cores: medidas na referência, e ainda assim do app ----------
// Três tons, como na "Fire": a borda coral, o corpo laranja e o miolo
// amarelo-quente. São cores RELATIVAS, sem nada escrito à mão: a borda é
// o acento da pessoa com claridade e croma fixos (e o matiz um pouco
// girado para o laranja); o corpo é a mistura dela com o ouro; o miolo é
// o `--gold`. Com o vermelho padrão, os três caem nos tons medidos nos
// pixels da referência — (250,106,49), (255,133,48) e (255,192,38). A
// primeira versão usava croma no limite da tela: a borda saía vermelha e
// o amarelo, de marca-texto. Quem escolheu azul ganha fogo azul com miolo
// amarelo. O croma acompanha o do acento (`min(c * 3, ...)`): no Preto e
// no Branco, que são quase cinza, o fogo sai dourado (ver COR_FOGO no
// MolduraArte).
const COR = {
  borda: "oklch(from var(--acento-moldura, var(--acento)) 0.69 min(c * 3, 0.19) calc(h + 10))",
  corpo:
    "color-mix(in oklch, oklch(from var(--acento-moldura, var(--acento)) 0.7 min(c * 3, 0.19) calc(h + 10)) 70%, oklch(from var(--gold) 0.84 0.16 h))",
  miolo:
    "color-mix(in oklch, oklch(from var(--gold) 0.88 0.17 calc(h + 5)) 92%, oklch(from var(--acento-moldura, var(--acento)) 0.72 0.2 h))",
};

/** Prepara a Chama num canvas e devolve o desenho de um quadro. */
function criarChama(canvas) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  // Três máscaras, uma por tom: o fogo inteiro (a borda coral), o corpo
  // e o miolo — o mesmo desenho, cada vez mais estreito. E uma tela de
  // apoio para as cópias tingidas.
  const cheio = document.createElement("canvas");
  const cx = cheio.getContext("2d");
  const corpo = document.createElement("canvas");
  const px = corpo.getContext("2d");
  const miolo = document.createElement("canvas");
  const mx = miolo.getContext("2d");
  const tinta = document.createElement("canvas");
  if (!cx || !px || !mx) return null;
  /**
   * Uma mancha nas três máscaras, com o raio de cada tom. Com `ponta`, a
   * mancha é uma GOTA de ponta para cima (a ponta desviada `ponta` raios
   * para o lado): é o desenho das línguas soltas da referência. Redondas,
   * elas liam como bolhas subindo.
   */
  const mancha = (x, y, cheia, doCorpo, doMiolo, ponta) => {
    for (const [c, r] of [
      [cx, cheia],
      [px, doCorpo],
      [mx, doMiolo],
    ]) {
      if (r <= 0) continue;
      c.beginPath();
      if (ponta === undefined) {
        c.arc(x, y, r, 0, Math.PI * 2);
      } else {
        c.moveTo(x + r, y);
        c.arc(x, y, r, 0, Math.PI);
        c.quadraticCurveTo(x - r, y - r * 0.9, x + ponta * r, y - r * 1.9);
        c.quadraticCurveTo(x + r, y - r * 0.9, x + r, y);
      }
      c.fill();
    }
  };

  const rTam = ruido(11);
  const rDesvio = ruido(23);
  const rBolota = ruido(37);
  const particulas = [];
  let cores = { borda: "#000", corpo: "#000", miolo: "#000" };
  let leuCoresEm = -Infinity;

  return ({ t, ms, W, H, k }) => {
    apoio(W, H, cheio);
    apoio(W, H, corpo);
    apoio(W, H, miolo);
    apoio(W, H, tinta);
    // relidas a cada segundo, para acompanhar tema e cor escolhida
    if (ms - leuCoresEm > 1000) {
      cores = {
        borda: corDe(canvas, COR.borda),
        corpo: corDe(canvas, COR.corpo),
        miolo: corDe(canvas, COR.miolo),
      };
      leuCoresEm = ms;
    }
    const X = (u) => (u + 25) * k;
    const Y = (v) => (v + 25) * k;
    for (const c of [cx, px, mx]) {
      c.clearRect(0, 0, W, H);
      c.fillStyle = "#000";
    }

    // ---------- 1. a faixa: manchas macias, grossas, que ondulam ----------
    // Ondas LARGAS (`s * 0.5`, `s * 0.6`): a referência ondula em curvas
    // grandes e engorda em calombos; com frequência alta a faixa saía cheia
    // de bolinhas miúdas. As medidas vêm de cortes da referência na mesma
    // escala: a faixa tem de 11 a 15 unidades de largura (a nossa tinha 8)
    // e serpenteia umas 3 para cada lado ao longo de um lado da foto (a
    // nossa descia quase reta). Os tons são o mesmo desenho com raio
    // menor: coral por fora, laranja, e o amarelo no meio da faixa.
    const M = 380;
    for (let i = 0; i < M; i++) {
      const s = i / M;
      const p = contorno(s, FOLGA);
      const bolota = Math.max(0, rBolota(s * 0.6, t * 0.8));
      const raio = Math.max(
        1.6,
        3.9 + 1.2 * rTam(s * 0.5, t * 0.9) + 4.2 * bolota ** 1.3 + picoDeCanto(s, CANTOS) * 2.6
      );
      const desvio = 3.2 * rDesvio(s * 1.1, t * 0.6) + 1.2 * rDesvio(s * 2.6 + 0.5, t * 1.1);
      mancha(
        X(p.x + p.nx * desvio),
        Y(p.y + p.ny * desvio),
        raio * k,
        (raio * 0.74 - 0.15) * k,
        Math.max(0.4, raio * 0.5 - 0.3) * k
      );
    }

    // ---------- 2. as línguas e as brasas ----------
    // Línguas: gotas de ponta para cima que nascem na faixa e SOBEM
    // balançando de um lado para o outro (a ponta acompanha o balanço),
    // encolhendo — mais altas no topo e nos cantos quentes. Levam miolo
    // amarelo enquanto ainda são grandes. Brasas: pontinhos que sobem mais
    // longe e somem.
    for (let n = 0; n < 4; n++) {
      const s = Math.random();
      const q = contorno(s, 0);
      const quente = picoDeCanto(s, CANTOS) + (q.ny < -0.5 ? 0.6 : 0);
      const p = contorno(s, FOLGA);
      particulas.push({
        x: p.x,
        y: p.y,
        vx: q.nx * 1.5,
        vy: -(9 + Math.random() * 9) * (1 + quente * 0.5),
        r: (2.2 + Math.random() * 1.8) * (1 + quente * 0.6),
        vida: 0,
        dura: 0.45 + Math.random() * 0.4,
        fase: Math.random() * Math.PI * 2,
        brasa: false,
      });
    }
    if (Math.random() < 0.12) {
      const s = Math.random();
      const p = contorno(s, FOLGA + 2);
      particulas.push({
        x: p.x,
        y: p.y,
        vx: (Math.random() - 0.5) * 4,
        vy: -(10 + Math.random() * 8),
        r: 0.6 + Math.random() * 0.4,
        vida: 0,
        dura: 0.8 + Math.random() * 0.6,
        fase: 0,
        brasa: true,
      });
    }
    for (let i = particulas.length - 1; i >= 0; i--) {
      const a = particulas[i];
      a.vida += PASSO;
      if (a.vida > a.dura) {
        particulas.splice(i, 1);
        continue;
      }
      const u = a.vida / a.dura;
      const balanco = Math.sin(a.fase + a.vida * 12);
      a.x += (a.vx + balanco * 7) * PASSO;
      a.y += a.vy * PASSO;
      const raio = a.brasa ? a.r : a.r * (1 - u * 0.85);
      const x = X(a.x);
      const y = Y(a.y);
      if (a.brasa) {
        // a brasa é só coral, e some no fim
        cx.globalAlpha = u > 0.8 ? 1 - (u - 0.8) / 0.2 : 1;
        mancha(x, y, raio * k, 0, 0);
        cx.globalAlpha = 1;
      } else {
        mancha(x, y, raio * k, raio * 0.7 * k, raio > 0.9 ? raio * 0.4 * k : 0, -balanco * 0.6);
      }
    }

    // ---------- 3. a composição ----------
    // De trás para a frente: um brilho quente curto, a borda coral (a
    // máscara inteira, um pouco engrossada), o corpo laranja e o miolo
    // amarelo.
    // Borrões pequenos: a referência tem borda definida, e borrar mais
    // deixava o fogo com cara de neon.
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.filter = `blur(${2.5 * k}px)`;
    ctx.globalAlpha = 0.35;
    ctx.drawImage(tingir(tinta, cheio, cores.borda, 0.8, k), 0, 0);
    ctx.globalAlpha = 1;
    ctx.filter = `blur(${0.3 * k}px)`;
    ctx.drawImage(tingir(tinta, cheio, cores.borda, 0.3, k), 0, 0);
    ctx.drawImage(tingir(tinta, corpo, cores.corpo, 0, k), 0, 0);
    ctx.filter = `blur(${0.45 * k}px)`;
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
