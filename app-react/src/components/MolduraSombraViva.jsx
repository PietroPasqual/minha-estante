import { useRef } from "react";
import { apoio, contornoVivo, corDe, PASSO, picoDeCanto, ruido, tingir } from "../lib/molduraViva";
import { useLacoDeMoldura } from "../hooks/useLacoDeMoldura";

// ---------- A Sombra viva: fumaça desenhada num canvas ----------
// A moldura Sombra imita a "Shadow Fire" da loja de pontos da Steam
// (Don't Starve Together). Estudada quadro a quadro, ela é um efeito de
// PARTÍCULAS: dezenas de manchas pretas macias se sobrepondo e mudando a
// cada quadro (30 por segundo), com uma beirada violeta em volta, e
// fiapos que se soltam da linha e sobem.
//
// Com formas SVG fixas isso só dava para imitar trocando três poses, e o
// dono achou duro ("meio feio"). Lado a lado com a referência, ele
// escolheu esta versão: a linha é recalculada a cada quadro por ruído, a
// borda ferve de verdade, e as partículas nascem e morrem ao acaso.
//
// O motor (contorno, ruído, laço de quadros) é o mesmo da Chama e mora em
// lib/molduraViva.js; aqui fica a receita da Sombra. O `MolduraArte` só
// monta este componente na moldura VIVA (o avatar do perfil, o de um
// amigo, a amostra escolhida nas Configurações) e nunca para quem pediu
// menos movimento; nos avatares pequenos continua o SVG parado.

// A linha tem canto bem mais fechado que a foto (2 contra 12): na
// referência o quadro é quase reto.
const RAIO = 2;
const FOLGA = 1.2;
const contorno = (s, folga) => contornoVivo(s, folga, RAIO);

// Os cantos engrossam — mais os de baixo, como na referência.
const CANTOS = [
  [0.375, 1, 0.03],
  [0.625, 1.15, 0.035],
  [0.125, 0.55, 0.025],
  [0.875, 0.75, 0.028],
];

// O violeta é RELATIVO ao roxo do app (o matiz dele, com claridade e
// croma fixos): o mesmo violeta vivo nos dois temas, sem cor escrita à
// mão. A cor escolhida pela pessoa entra no brilho, de leve.
const VIOLETA = "oklch(from var(--purple) 0.45 0.26 calc(h - 8))";
const BRILHO = `color-mix(in oklch, ${VIOLETA} 88%, var(--acento-moldura, var(--acento)))`;

/** Prepara a Sombra num canvas e devolve o desenho de um quadro. */
function criarSombra(canvas) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  // Telas de apoio: a fumaça em preto (a máscara) e a cópia tingida.
  const fumaca = document.createElement("canvas");
  const fx = fumaca.getContext("2d");
  const tinta = document.createElement("canvas");
  if (!fx) return null;

  const rTam = ruido(11);
  const rDesvio = ruido(23);
  const rBolota = ruido(37);
  const rFino = ruido(53);
  const particulas = [];
  let cores = { violeta: "#000", brilho: "#000" };
  let leuCoresEm = -Infinity;

  return ({ t, ms, W, H, k }) => {
    apoio(W, H, fumaca);
    apoio(W, H, tinta);
    // relida a cada segundo, para acompanhar a troca de tema
    if (ms - leuCoresEm > 1000) {
      cores = { violeta: corDe(canvas, VIOLETA), brilho: corDe(canvas, BRILHO) };
      leuCoresEm = ms;
    }
    const X = (u) => (u + 25) * k;
    const Y = (v) => (v + 25) * k;

    // ---------- 1. a linha: manchas macias sobrepostas ----------
    // Densas (460 na volta) para se fundirem numa linha só; o tamanho de
    // cada uma sai do ruído — ondas, bolotas e cantos — com um tremor de
    // quadro para quadro, que é a fervura. A linha é FINA e só engorda
    // nas bolotas, e o centro dela serpenteia: comparada ampliada com a
    // referência, a primeira versão era um tubo grosso e reto.
    fx.clearRect(0, 0, W, H);
    fx.fillStyle = "#000";
    const M = 460;
    for (let i = 0; i < M; i++) {
      const s = i / M;
      const p = contorno(s, FOLGA);
      // o ruído sai entre -1 e 1, mas raramente passa de 0,5: por isso o
      // ganho alto nas bolotas, senão elas nem apareciam. `s * 0.8`:
      // bolotas ALONGADAS ao longo da linha; com frequência mais alta elas
      // saíam curtas e redondas, como contas de um colar
      const bolota = Math.max(0, rBolota(s * 0.8, t * 0.9));
      // e um ruído FINO por cima: os calombinhos miúdos da borda
      const fino = 0.45 * rFino(s * 3, t * 1.6);
      const base =
        0.6 + 0.5 * rTam(s, t * 0.5) + 4.5 * bolota ** 1.4 + picoDeCanto(s, CANTOS) * 1.8 + fino;
      const raio = Math.max(0.4, base * (0.9 + Math.random() * 0.2));
      const desvio =
        1.6 * rDesvio(s * 0.6, t * 0.4) +
        0.9 * rDesvio(s * 1.9 + 0.3, t * 0.7) +
        (Math.random() - 0.5) * 0.25;
      fx.beginPath();
      fx.arc(X(p.x + p.nx * desvio), Y(p.y + p.ny * desvio), raio * k, 0, Math.PI * 2);
      fx.fill();
    }

    // ---------- 2. as partículas ----------
    // Pontinhas: espinhos curtos e rápidos que nascem DE DENTRO da linha e
    // apontam para fora dela (ou para dentro do quadro), com um puxão para
    // cima — são eles que deixam a borda afiada. Fiapos: maiores, nascem
    // na linha, se soltam e sobem até sumir (embaixo, para dentro do
    // quadro; em cima, para fora).
    for (let n = 0; n < 12; n++) {
      const s = Math.random();
      const q = contorno(s, 0);
      const lado = Math.random() < 0.55 ? 1 : -1;
      const p = contorno(s, FOLGA + lado * 0.3);
      particulas.push({
        x: p.x,
        y: p.y,
        vx: q.nx * lado * (6 + Math.random() * 4) + (Math.random() - 0.5) * 1.5,
        vy: q.ny * lado * (6 + Math.random() * 4) - (2 + Math.random() * 3),
        r: 0.55 + Math.random() * 0.6,
        vida: 0,
        dura: 0.15 + Math.random() * 0.18,
        estica: 2 + Math.random() * 1.4,
      });
    }
    if (Math.random() < 0.35) {
      const s = Math.random();
      const q = contorno(s, 0);
      const p = contorno(s, q.ny > 0.5 ? -0.6 : q.ny < -0.5 ? 2.2 : 1.2);
      particulas.push({
        x: p.x,
        y: p.y,
        vx: q.nx * 2 + (Math.random() - 0.5) * 3,
        vy: -(7 + Math.random() * 9),
        r: 1 + Math.random() * 1.3,
        vida: 0,
        dura: 0.5 + Math.random() * 0.6,
        estica: 1.6 + Math.random(),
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
      a.x += a.vx * PASSO;
      a.y += a.vy * PASSO;
      const raio = a.r * (1 - u * 0.75);
      fx.globalAlpha = u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3;
      fx.beginPath();
      fx.ellipse(
        X(a.x),
        Y(a.y),
        raio * k * 0.8,
        raio * k * a.estica * (1 - u * 0.4),
        Math.atan2(a.vx, -a.vy),
        0,
        Math.PI * 2
      );
      fx.fill();
      fx.globalAlpha = 1;
    }

    // ---------- 3. a composição ----------
    // A cópia da fumaça tingida de violeta e engrossada, borrada larga
    // para o brilho e estreita para a beirada; o preto por cima. Sobra
    // violeta dos dois lados da linha — o desenho da referência.
    const violeta = tingir(tinta, fumaca, cores.violeta, 0.75, k);
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.filter = `blur(${2.2 * k}px)`;
    ctx.globalAlpha = 0.6;
    ctx.drawImage(violeta, 0, 0);
    // o brilho largo leva um pouco da cor da pessoa
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = cores.brilho;
    ctx.globalAlpha = 0.4;
    ctx.filter = "none";
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.filter = `blur(${0.6 * k}px)`;
    ctx.drawImage(violeta, 0, 0);
    ctx.filter = `blur(${0.55 * k}px)`;
    ctx.drawImage(fumaca, 0, 0);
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
