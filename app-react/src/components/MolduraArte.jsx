import { lazy, Suspense, useId } from "react";
import { useStore } from "../store/useStore";
import MolduraChamaViva from "./MolduraChamaViva";
import MolduraSombraViva from "./MolduraSombraViva";
import {
  camadasParadas,
  campoDeFogo,
  CHAMA as FOGO_DA_CHAMA,
  contornos,
  grade,
  SOMBRA as FOGO_DA_SOMBRA,
} from "../lib/molduraViva";

// A Kuromi da Soneca desce à parte, e só para quem tem a cortesia — ver
// CabecaDePresente.jsx.
const CabecaDePresente = lazy(() => import("./CabecaDePresente"));
// E a Beatrice do Inverno, pelo mesmo motivo — ver PresenteDoInverno.jsx.
const PresenteDoInverno = lazy(() => import("./PresenteDoInverno"));

// ---------- O desenho das molduras ----------
// Elas nasceram em CSS puro — degradê e sombra —, e isso tem um teto que
// as fotos do dono encontraram: CSS desenha bem três coisas, linha reta,
// círculo e sombra, e nada mais. As referências que ele mandou (o Points
// Shop do Steam, as decorações do Discord) são ILUSTRAÇÃO: pincelada com
// ponta fina, borda rasgada e irregular, orelha com curva e miolo. Nada
// disso dobra com `background`.
//
// ---------- SVG embutido, e não imagem baixada ----------
// A decisão original era "desenhadas, e não baixadas", e o motivo dela
// continua de pé: oito PNG seriam oito arquivos por quem abre um feed
// com oito autores, cada um em versão clara, escura e retina. SVG
// embutido mantém as duas propriedades que fizeram o CSS ser escolhido —
// nada vai à rede, e a cor é a da pessoa — e tira a limitação: aqui há
// curva, ponta irregular e forma própria.
//
// ---------- o sistema de coordenadas ----------
// O avatar é o quadrado de (0,0) a (100,100), com o canto arredondado em
// 12 — a mesma proporção do `border-radius: 10px` sobre 84px. A `viewBox`
// vai de -25 a 125 para caber o que passa da foto: orelha em cima,
// fita embaixo, chama em volta. O `<svg>` é posicionado com `inset:
// -25%`, e aí um ponto do desenho cai sempre no mesmo lugar da foto,
// seja ela de 36px no feed ou de 84px no perfil.
const RAIO = 12;

/** O retângulo do avatar, crescido igualmente para os quatro lados. */
const quadro = (folga, raio = RAIO + folga) =>
  `M ${-folga + raio} ${-folga}
   H ${100 + folga - raio} A ${raio} ${raio} 0 0 1 ${100 + folga} ${-folga + raio}
   V ${100 + folga - raio} A ${raio} ${raio} 0 0 1 ${100 + folga - raio} ${100 + folga}
   H ${-folga + raio} A ${raio} ${raio} 0 0 1 ${-folga} ${100 + folga - raio}
   V ${-folga + raio} A ${raio} ${raio} 0 0 1 ${-folga + raio} ${-folga} Z`;

// Quatro peças iguais, uma por canto, com o mesmo desenho espelhado.
const nosCantos = (desenhar) =>
  [
    [1, 1, 0, 0],
    [-1, 1, 100, 0],
    [-1, -1, 100, 100],
    [1, -1, 0, 100],
  ].map(([sx, sy, tx, ty], i) => (
    <g key={i} transform={`translate(${tx} ${ty}) scale(${sx} ${sy})`}>
      {desenhar}
    </g>
  ));

// A cor das molduras: a pura quando a cor escolhida tem uma (Preto e
// Branco — ver `estiloDeAcento`), senão o acento de sempre.
const A = "var(--acento-moldura, var(--acento))";

// ============================================================
// Os desenhos gerados
// ============================================================
// Várias molduras são geradas, e não desenhadas à mão: um passeio pelo
// contorno do avatar com ruído de semente FIXA, ou polígonos sorteados.
// Semente fixa porque a moldura é a mesma em todo lugar e a cada visita —
// sorteio de verdade daria um desenho diferente no feed e no perfil da
// mesma pessoa. As contas rodam uma vez, quando o módulo carrega; cada
// avatar só reusa as strings.

/** Números pseudoaleatórios repetíveis (mulberry32). */
const sorteio = (semente) => () => {
  semente = (semente + 0x6d2b79f5) | 0;
  let t = Math.imul(semente ^ (semente >>> 15), 1 | semente);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const r1 = (n) => Math.round(n * 10) / 10;

// ---------- a pichação (Orelhas) ----------
// Referência: a "Cat Crime Graffiti" do Steam (A Hat in Time), estudada
// quadro a quadro. Não é uma cabeça de gato contornada — era isso que a
// versão anterior desenhava —, e sim um QUADRO pichado em jatos soltos:
//
//   quatro traços retos que se cruzam e passam dos cantos;
//   as orelhas: dois "Λ" encaixados em cada canto de cima, com a ponta
//     um pouco acima da linha e o resto por dentro do quadro;
//   três bigodes de cada lado, atravessando a linha, os da direita mais
//     baixos e abertos (à mão, nada é simétrico);
//   tinta escorrida pendurada nas linhas de cima e de baixo, e respingos
//     juntos nos cantos;
//   tinta clara com uma sombra PRETA de spray por trás, que é o que a
//     deixa legível em qualquer fundo.
//
// E a animação é a do desenho animado feito à mão: 4 quadros a 250 ms, e
// a cada quadro a pichação inteira é "pintada de novo" — os traços mudam
// um pouco de lugar, os respingos e os escorridos também.
//
// As coordenadas vieram da referência medida: o quadro dela vai de 7,6%
// a 91% da imagem, e isso foi levado para o quadrado 0–100 da foto.

// Cada traço é [x, y, largura] ponto a ponto: o jato de spray AFINA — as
// orelhas têm a ponta aguda e o braço de cima termina fino, e as linhas
// do quadro são mais grossas no meio. Com largura constante (a primeira
// versão), tudo lia como macarrão.
//
// São duas camadas, pintadas nesta ordem, cada uma com o seu preto: o
// quadro, e o gato por cima dele — o preto das orelhas e dos bigodes
// cobre a linha que passa por baixo, como na parede.
const TRACOS_DO_QUADRO = [
  // cada lado passa do canto
  [-6, -1.6, 3.2, 50, -1.2, 6.2, 106, -0.6, 3.8],
  [101.6, -6.5, 3.4, 101.3, 50, 6.4, 100.8, 106.5, 4.2],
  [107, 100.8, 3.4, 50, 101.6, 6.4, -4, 101.4, 4.6],
  [-1.2, 105, 4, -1.6, 50, 6.4, -2, -7.5, 3],
];
const TRACOS_DO_GATO = [
  // as orelhas, de fora e de dentro: braço de baixo, ponta, braço de cima.
  // A de dentro corre a uns 5 de distância da de fora, e o vão entre as
  // duas é preto (ver ORELHAS); mais perto, as linhas colavam e a orelha
  // lia como um leque de riscos.
  [14.2, 25.4, 4.8, 8, -8.5, 3.8, 37.5, 11.2, 1.6],
  [19.5, 23, 3.4, 14.5, 3.5, 2.6, 27, 11.5, 1.2],
  [89.5, 27, 4.8, 94, -8, 3.8, 61, 14, 1.6],
  [84, 24.5, 3.4, 87.5, 4, 2.6, 74, 12, 1.2],
  // os bigodes
  [-9, 47, 3.4, 15, 56, 4.4],
  [-8, 61.5, 3.4, 15, 65.5, 4.2],
  [-6, 75, 3.4, 17, 70.5, 4.2],
  [108, 63.5, 3.4, 82, 63, 4.4],
  [108, 76, 3.4, 83, 70.5, 4.2],
  [108, 96, 3.4, 82, 79, 4.2],
];
// As orelhas de fora (posições em TRACOS_DO_GATO): o miolo delas é
// pintado de preto, e é esse triângulo escuro que faz o "Λ" saltar.
const ORELHAS = [0, 2];
// [x, y onde nasce, comprimento]
// O quarto número marca os dois de baixo que PINGAM na moldura viva
// (ver PINGOS): esses têm o mesmo comprimento em todos os quadros, senão
// a gota nasceria no ar, longe da ponta do escorrido.
const ESCORRIDOS = [
  [55, 0.5, 9],
  [65, 0.8, 5],
  [80, 1, 12],
  [24, 10, 5],
  [30, 105, 6, 1],
  [58, 105.2, 4],
  [79, 104.8, 8, 1],
];
// A gota: [x, y da ponta do escorrido, duração, atraso]. Ela incha na
// ponta, cai e some — PARA FORA do quadro, embaixo: uma gota caindo por
// cima da foto leria como sujeira no rosto.
const PINGOS = [
  [30, 111, 2.6, 0],
  [79, 112.8, 3.4, -1.3],
];

// ---------- a vida do gato: as orelhas e os bigodes tremem ----------
// Por cima do "pintar de novo" (que é a pichação), um gato: de tempos em
// tempos uma orelha dá uma sacudida rápida para fora — às vezes duas —,
// e os bigodes mexem. Cada peça com o seu ritmo, e ritmos que não se
// dividem (3,7 / 5,3 / 4,3 / 6,1 s), para as duas orelhas quase nunca
// mexerem juntas e o movimento não parecer um relógio.
//
// Os ângulos trocam em DEGRAUS (`calcMode="discrete"`), uns 130 ms cada:
// é o tempo do desenho animado, o mesmo da pichação, que troca de quadro
// a cada 250 ms. Uma sacudida suave, no meio de um desenho que pula,
// pareceria de outro filme.
//
// [centro do giro, ângulos em graus, tempos (fração do ciclo), duração]
// A orelha gira na BASE (o meio entre as pontas dos dois braços de
// fora), e o bigode na ponta de dentro, que é onde ele nasce na cara.
const TREMIDAS = {
  orelhaEsq: [[25.9, 18.3], [0, -14, -4, -10, 0], [0, 0.7, 0.735, 0.77, 0.81], 3.7],
  orelhaDir: [[75.3, 20.5], [0, 13, 4, 0, 11, 0], [0, 0.4, 0.425, 0.45, 0.6, 0.625], 5.3],
  bigodeEsq: [[15, 64], [0, -5, 3, 0], [0, 0.2, 0.23, 0.26], 4.3],
  bigodeDir: [[82.5, 71], [0, 5, -3, 0], [0, 0.55, 0.575, 0.6], 6.1],
};
// [centro x, centro y, espalha x, espalha y, quantos, maior raio]
const RESPINGOS = [
  [7, 92, 14, 9, 40, 2.6],
  [96, 38, 5, 8, 12, 1.6],
  [99, 96, 6, 4, 7, 0.9],
  [-6, 18, 4, 8, 6, 0.8],
  [50, -6, 22, 3, 7, 0.6],
];

/**
 * O contorno de um traço que afina: os pontos [x, y, largura] viram uma
 * forma fechada — um lado na ida, o outro na volta, com as pontas
 * arredondadas. Nas juntas (a ponta da orelha) o lado de fora se estica
 * até o encontro das duas bordas, e é isso que deixa a ponta aguda.
 */
function pincelada(pts) {
  const n = pts.length;
  const normal = (p, q) => {
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const L = Math.hypot(dx, dy) || 1;
    return [-dy / L, dx / L];
  };
  const esq = [];
  const dir = [];
  for (let i = 0; i < n; i++) {
    const [x, y, w] = pts[i];
    let [nx, ny] = normal(pts[Math.max(0, i - 1)], pts[Math.max(1, i)]);
    // numa junta, só o lado de FORA da curva se estica até a ponta; o
    // de dentro fica com meia largura — esticado, ele avançava para
    // dentro do "Λ" e colava a orelha de dentro na de fora
    let [hEsq, hDir] = [w / 2, w / 2];
    if (i > 0 && i < n - 1) {
      const [ax, ay] = [nx, ny];
      const [bx, by] = normal(pts[i], pts[i + 1]);
      const L = Math.hypot(ax + bx, ay + by) || 1;
      [nx, ny] = [(ax + bx) / L, (ay + by) / L];
      const estica = Math.min(4, 1 / Math.max(nx * ax + ny * ay, 0.25));
      // a direção do traço muda PARA DENTRO da curva (a direção é a
      // normal girada: (ay, -ax) antes da junta, (by, -bx) depois)
      const paraDentro = nx * (by - ay) - ny * (bx - ax) > 0;
      if (paraDentro) hDir *= estica;
      else hEsq *= estica;
    }
    esq.push([x + nx * hEsq, y + ny * hEsq]);
    dir.push([x - nx * hDir, y - ny * hDir]);
  }
  // a ponta: uma curva que avança meia largura além do último ponto
  const ponta = (a, b, [x, y, w], [px, py]) => {
    const L = Math.hypot(x - px, y - py) || 1;
    const cx = x + ((x - px) / L) * w * 0.7;
    const cy = y + ((y - py) / L) * w * 0.7;
    return ` Q ${r1(cx)} ${r1(cy)} ${r1(b[0])} ${r1(b[1])}`;
  };
  let d = `M ${r1(esq[0][0])} ${r1(esq[0][1])}`;
  for (let i = 1; i < n; i++) d += ` L ${r1(esq[i][0])} ${r1(esq[i][1])}`;
  d += ponta(esq[n - 1], dir[n - 1], pts[n - 1], pts[n - 2]);
  for (let i = n - 2; i >= 0; i--) d += ` L ${r1(dir[i][0])} ${r1(dir[i][1])}`;
  d += ponta(dir[0], esq[0], pts[0], pts[1]);
  return d + " Z";
}

/** Um círculo como pedaço de caminho: muitos pingos cabem num `<path>` só. */
const pingo = (x, y, r) =>
  `M ${r1(x - r)} ${r1(y)} a ${r1(r)} ${r1(r)} 0 1 0 ${r1(2 * r)} 0 a ${r1(r)} ${r1(r)} 0 1 0 ${r1(-2 * r)} 0`;

// ---------- o "pintar de novo" de cada quadro ----------
// Medida quadro a quadro, a referência muda uns 60% dos pixels pintados
// de um quadro para o outro: não é tremor, é a pichação INTEIRA sendo
// feita de novo. Cada peça gira um pouco em volta do próprio centro,
// anda um pouco e engorda ou afina; as linhas do quadro entortam, os
// bigodes mudam de ângulo, as orelhas crescem e encolhem, e a sombra
// preta troca de lado. A primeira versão só tremia cada ponto ±1, e o
// movimento lia como a imagem piscando.
//
// As duas orelhas de um mesmo lado mexem JUNTAS — a de dentro não pode
// escapar da de fora — e por isso cada traço do gato tem um grupo.
const GRUPOS_DO_GATO = [0, 0, 1, 1, 2, 3, 4, 5, 6, 7];
// o quanto cada tipo de peça pode girar, em graus: linha longa gira
// pouco (a ponta andaria demais), bigode curto gira mais. Um terço menos
// que a primeira medida: com o gato mexendo por cima (TREMIDAS), o
// sorteio forte afogava a sacudida da orelha no meio do resto.
const GIRO = { quadro: 1.6, orelha: 3, bigode: 4.5 };

/**
 * Um quadro da pichação. `forca` é o tamanho da mudança: o quadro 0 é
 * o da moldura PARADA (avatares pequenos, e quem pediu menos movimento),
 * e mexe pouco — ele tem de ser o desenho arrumado. Semente fixa por
 * quadro: a moldura parada é sempre a mesma.
 */
function quadroDaPichacao(semente, forca) {
  const rnd = sorteio(semente);
  const sorte = (quanto) => (rnd() - 0.5) * 2 * quanto * forca;
  /** Um jeito de pintar: giro (em graus), passo e escala. */
  const jeito = (giro) => ({
    a: (sorte(giro) * Math.PI) / 180,
    dx: sorte(1.5),
    dy: sorte(1.5),
    k: 1 + sorte(0.06),
  });
  const centro = (xyw) => {
    let x = 0;
    let y = 0;
    const n = xyw.length / 3;
    for (let i = 0; i < xyw.length; i += 3) {
      x += xyw[i] / n;
      y += xyw[i + 1] / n;
    }
    return [x, y];
  };
  /** Os pontos de um traço, pintados com o `jeito` em volta de `[cx, cy]`. */
  const pontos = (xyw, { a, dx, dy, k }, [cx, cy]) => {
    const [cos, sen] = [Math.cos(a), Math.sin(a)];
    const pts = [];
    for (let i = 0; i < xyw.length; i += 3) {
      const u = (xyw[i] - cx) * k;
      const v = (xyw[i + 1] - cy) * k;
      pts.push([
        cx + u * cos - v * sen + dx + sorte(0.7),
        cy + u * sen + v * cos + dy + sorte(0.7),
        xyw[i + 2] * (1 + sorte(0.15)),
      ]);
    }
    return pts;
  };
  const quadro = TRACOS_DO_QUADRO.map((xyw) =>
    pincelada(pontos(xyw, jeito(GIRO.quadro), centro(xyw)))
  ).join(" ");
  const jeitos = {};
  const gato = TRACOS_DO_GATO.map((xyw, i) => {
    const g = GRUPOS_DO_GATO[i];
    // o giro de cada grupo é sorteado uma vez, e a orelha gira em volta
    // do centro da de FORA (a primeira do grupo)
    if (!jeitos[g]) jeitos[g] = { j: jeito(g < 2 ? GIRO.orelha : GIRO.bigode), c: centro(xyw) };
    return pontos(xyw, jeitos[g].j, jeitos[g].c);
  });
  const miolo = ORELHAS.map((i) => {
    const [a, b, c] = gato[i];
    return `M ${r1(a[0])} ${r1(a[1])} L ${r1(b[0])} ${r1(b[1])} L ${r1(c[0])} ${r1(c[1])} Z`;
  });
  let escorridos = "";
  let gotas = "";
  for (const [x, y, comp, pinga] of ESCORRIDOS) {
    const xx = pinga ? x : x + sorte(1.2);
    const fim = y + comp * (pinga ? 1 : 0.55 + rnd() * 0.9);
    escorridos += `M ${r1(xx)} ${r1(y)} V ${r1(fim)} `;
    gotas += pingo(xx, fim, 0.8 + rnd() * 0.4);
  }
  let respingos = "";
  for (const [cx0, cy0, ex, ey, n, maior] of RESPINGOS) {
    const cx = cx0 + sorte(2);
    const cy = cy0 + sorte(2);
    for (let i = 0; i < n; i++) {
      // soma de dois sorteios: os pingos se juntam no meio do respingo
      const x = cx + (rnd() + rnd() - 1) * ex;
      const y = cy + (rnd() + rnd() - 1) * ey;
      respingos += pingo(x, y, 0.25 + rnd() ** 2.5 * maior);
    }
  }
  const d = gato.map(pincelada);
  return {
    quadro,
    // o gato inteiro numa camada só, para a moldura parada (um filtro)
    gato: d.join(" "),
    miolo: miolo.join(" "),
    // e peça por peça, para a viva, onde cada uma mexe sozinha
    pecas: {
      bigodeEsq: { tracos: d.slice(4, 7).join(" ") },
      bigodeDir: { tracos: d.slice(7, 10).join(" ") },
      orelhaEsq: { tracos: `${d[0]} ${d[1]}`, miolo: miolo[0] },
      orelhaDir: { tracos: `${d[2]} ${d[3]}`, miolo: miolo[1] },
    },
    escorridos,
    gotas: gotas + respingos,
    // a sombra preta anda sozinha: é ela trocando de lado, de um quadro
    // para o outro, que dá a cara de spray passado de novo
    sombra: { dx: r1(sorte(1.6)), dy: r1(sorte(1.6)), largura: r1(5 + sorte(1.5)) },
  };
}
const PICHACAO = [
  [101, 0.35],
  [118, 1],
  [135, 1],
  [152, 1],
].map(([semente, forca]) => quadroDaPichacao(semente, forca));

// ---------- o rabisco (Tracejada) ----------
// Referência: o "Sketched Memory" da Steam, estudado quadro a quadro — 8
// desenhos a 100 ms, e de um para o outro METADE dos pixels muda. Não é
// um quadro tremendo: é o quadro desenhado de novo a cada quadro, como o
// lápis de desenho animado. O que ele tem, e a versão anterior não:
//
//   um traço PRINCIPAL grosso por lado, de marcador, que afina nas pontas
//     e passa do canto (a linha de cima começa antes da de baixo);
//   passadas secundárias mais finas, um pouco fora do lugar, que não vão
//     de ponta a ponta — o desenho de quem refaz a linha;
//   um fio de cabelo solto ao lado de cada lado;
//   e, de vez em quando, uma marca perdida: um arquinho por dentro, um
//     risco curto num canto.
//
// A cor é a da moldura (preto, com a cor Preto — igual à referência).
// O quadro 0 é o da moldura parada, e mexe menos.

// [x0, y0, x1, y1] de cada lado: o eixo do traço, sobre a borda da foto.
const LADOS_DO_RABISCO = [
  [-1.6, -1.6, 101.6, -1.6],
  [101.6, -1.6, 101.6, 101.6],
  [101.6, 101.6, -1.6, 101.6],
  [-1.6, 101.6, -1.6, -1.6],
];

/** Um quadro do rabisco (ver acima). */
function quadroDoRabisco(semente, forca) {
  const rnd = sorteio(semente);
  const sorte = (quanto) => (rnd() - 0.5) * 2 * quanto * forca;
  const entre = (a, b) => a + rnd() * (b - a);
  let grossos = "";
  let fios = "";
  for (const [x0, y0, x1, y1] of LADOS_DO_RABISCO) {
    const L = Math.hypot(x1 - x0, y1 - y0);
    const [ux, uy] = [(x1 - x0) / L, (y1 - y0) / L];
    const [nx, ny] = [-uy, ux];
    // um ponto do lado: `t` ao longo (0 a L), `d` para fora da linha
    const em = (t, d) => [x0 + ux * t + nx * d, y0 + uy * t + ny * d];

    // o traço principal: passa do canto dos dois lados, serpenteia pouco
    // ponta quase reta: afinando até 1,3 a ponta virava um espinho
    // comprido passando do canto, e a referência termina rombuda
    const antes = 1.5 + entre(0, 2.5) * forca;
    const alem = 1.5 + entre(0, 2.5) * forca;
    const perfil = [2, 2.4, 2.6, 2.4, 2.1];
    // à mão, a linha nunca sai reta: as pontas saem do eixo para lados
    // diferentes (o lado todo inclina) e o meio embarriga. Com o desvio
    // pequeno da primeira versão o quadro lia como feito de régua.
    const desvioIni = sorte(2.2);
    const desvioFim = sorte(2.2);
    const barriga = sorte(1.6);
    const principal = perfil.map((w, i) => {
      const u = i / (perfil.length - 1);
      const t = -antes + (L + antes + alem) * u;
      const d = desvioIni * (1 - u) + desvioFim * u + barriga * Math.sin(Math.PI * u) + sorte(0.4);
      const [x, y] = em(t, d);
      return [x, y, w * (1 + sorte(0.15))];
    });
    grossos += ` ${pincelada(principal)}`;

    // os companheiros: um ou dois traços COLADOS no principal, meio
    // desencontrados dele. É o que faz a linha da referência ser um feixe
    // grosso e irregular, e não uma linha limpa — e é a parte do desenho
    // que mais muda de um quadro para o outro.
    const companheiros = 1 + Math.floor(rnd() * 2);
    for (let k = 0; k < companheiros; k++) {
      const comp = L * entre(0.45, 0.95);
      const ini = entre(-antes, L - comp + alem);
      const d0 = desvioIni + sorte(0.9) + (rnd() < 0.5 ? -1 : 1) * entre(0.5, 1.2);
      const d1 = desvioFim + sorte(0.9) + (rnd() < 0.5 ? -1 : 1) * entre(0.5, 1.2);
      const larg = entre(1.1, 1.8);
      grossos += ` ${pincelada([
        [...em(ini, d0), larg * 0.6],
        [...em(ini + comp / 2, (d0 + d1) / 2 + barriga), larg],
        [...em(ini + comp, d1), larg * 0.6],
      ])}`;
    }

    // as passadas secundárias: FINAS e afastadas do eixo, com um vão até
    // o traço principal — grossas e coladas, elas engordavam o principal
    // em vez de parecer outra passada do lápis
    for (let k = 0; k < 3; k++) {
      const lado = rnd() < 0.5 ? -1 : 1;
      const comp = L * entre(0.3, 0.8);
      const ini = entre(-4, L - comp + 4);
      const d0 = lado * entre(2.1, 3.2);
      // a passada abre em leque: uma ponta perto do eixo, a outra longe
      const d1 = d0 + lado * entre(-0.4, 1.8) * forca;
      const larg = entre(0.5, 0.9);
      grossos += ` ${pincelada([
        [...em(ini, d0), larg * 0.5],
        [...em(ini + comp / 2, (d0 + d1) / 2), larg],
        [...em(ini + comp, d1), larg * 0.5],
      ])}`;
    }

    // o fio de cabelo, solto ao lado
    const lado = rnd() < 0.5 ? -1 : 1;
    const comp = L * entre(0.4, 0.9);
    const ini = entre(-6, L - comp + 6);
    const d = lado * entre(2.4, 4.2);
    const [a, b] = [em(ini, d), em(ini + comp, d + sorte(1.5))];
    fios += `M ${r1(a[0])} ${r1(a[1])} L ${r1(b[0])} ${r1(b[1])} `;
  }

  // as marcas perdidas: de nenhuma a três por quadro
  const marcas = Math.floor(entre(0, 3.99) * Math.min(1, forca + 0.4));
  for (let m = 0; m < marcas; m++) {
    const [x0, y0, x1, y1] = LADOS_DO_RABISCO[Math.floor(rnd() * 4)];
    const L = Math.hypot(x1 - x0, y1 - y0);
    const [ux, uy] = [(x1 - x0) / L, (y1 - y0) / L];
    const [nx, ny] = [-uy, ux];
    const t = entre(0.1, 0.9) * L;
    if (rnd() < 0.5) {
      // um arquinho por dentro do quadro, como o "(" da referência. A
      // normal aponta para DENTRO (os lados correm no sentido horário),
      // então "por dentro" é distância positiva.
      const d = entre(5, 9);
      const [ax, ay] = [x0 + ux * t + nx * d, y0 + uy * t + ny * d];
      const r = entre(2.5, 4.5);
      fios += `M ${r1(ax - ux * r)} ${r1(ay - uy * r)} Q ${r1(ax - nx * r * 0.9)} ${r1(ay - ny * r * 0.9)} ${r1(ax + ux * r)} ${r1(ay + uy * r)} `;
    } else {
      // um risco curto atravessando a linha, meio torto
      const [cx, cy] = [x0 + ux * t, y0 + uy * t];
      const g = entre(-0.5, 0.5);
      const c = entre(3, 6);
      fios += `M ${r1(cx - (nx + ux * g) * c)} ${r1(cy - (ny + uy * g) * c)} L ${r1(cx + (nx + ux * g) * c * 0.6)} ${r1(cy + (ny + uy * g) * c * 0.6)} `;
    }
  }
  return { grossos: grossos.trim(), fios: fios.trim() };
}
const RABISCO = [211, 223, 239, 251, 263, 277, 289, 307].map((semente, i) =>
  quadroDoRabisco(semente, i === 0 ? 0.4 : 1)
);

// ---------- o céu (Cantos) ----------
// Referência: o "Starfield Grav Wave" da Steam (Starfield), estudado
// quadro a quadro — 111 quadros a 20 ms. Três coisas: quatro cantoneiras
// FINAS em L, um campo de estrelas miúdas, e a "onda gravitacional": um
// feixe de curvas de nível, como mapa topográfico, que atravessa a
// imagem da direita para a esquerda e some. A versão anterior era o
// oposto — cantoneiras grossas de armadura, e nada entre elas.

// As estrelas: quase todas em volta da foto. Por cima dela, poucas,
// fracas e só na beirada — no meio fica o rosto, e um pontinho claro num
// rosto lê como sujeira na tela (a mesma decisão das brasas da Chama).
const ESTRELAS = (() => {
  const rnd = sorteio(71);
  const lista = [];
  for (let i = 0; i < 90 && lista.length < 34; i++) {
    const x = -15 + rnd() * 130;
    const y = -15 + rnd() * 130;
    const naFoto = x > 1 && x < 99 && y > 1 && y < 99;
    const noMeio = x > 20 && x < 80 && y > 20 && y < 80;
    if (noMeio || (naFoto && rnd() < 0.55)) continue;
    lista.push({
      x: r1(x),
      y: r1(y),
      r: r1(0.35 + rnd() ** 3 * 1.1),
      brilho: naFoto ? 0.45 : r1(0.55 + rnd() * 0.45),
      // umas piscam, cada uma no seu ritmo
      pisca: rnd() < 0.4,
      dur: r1(1.3 + rnd() * 1.9),
      atraso: r1(-rnd() * 3),
    });
  }
  return lista;
})();

// A onda: um mapa topográfico de verdade. Uma "altitude" lisa sobre o
// quadro (quatro morros e uma ondulação por baixo) e as curvas de nível
// dela, traçadas por marching squares. A primeira versão desenhava anéis
// soltos em volta de três picos, e a referência é um mapa DENSO de
// linhas que correm por tudo — e curva de nível traçada de um relevo
// nunca se cruza, que é o que deixa o desenho limpo mesmo cheio.
// Só é calculada quando uma Cantos VIVA aparece (a parada não tem onda),
// e uma vez só.
let ondaPronta = null;
function onda() {
  if (ondaPronta) return ondaPronta;
  const MORROS = [
    [74, 22, 1, 16],
    [24, 66, 0.9, 18],
    [92, 90, 0.7, 12],
    [40, 12, -0.6, 14],
  ];
  const altura = (x, y) =>
    MORROS.reduce(
      (h, [cx, cy, a, sd]) => h + a * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * sd * sd)),
      0.18 * Math.sin(x * 0.06 + 1.1) * Math.cos(y * 0.05 - 0.4)
    );
  const N = 46;
  const x0 = -8;
  const passo = 116 / N;
  const h = [];
  for (let j = 0; j <= N; j++) {
    h.push([]);
    for (let i = 0; i <= N; i++) h[j].push(altura(x0 + i * passo, x0 + j * passo));
  }
  // Cada corte cai numa aresta da grade, e a aresta é o que emenda um
  // pedaço de linha no do vizinho: o número dela serve de chave.
  const horizontal = (i, j) => (j * (N + 1) + i) * 2;
  const vertical = (i, j) => (j * (N + 1) + i) * 2 + 1;
  const niveis = [-0.45, -0.3, -0.15, 0.05, 0.18, 0.3, 0.42, 0.54, 0.66, 0.78, 0.9];
  let d = "";
  for (const nivel of niveis) {
    // os pedaços deste nível, célula a célula: [aresta, ponto] × 2
    const pedacos = [];
    const pontas = new Map();
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const c = [h[j][i], h[j][i + 1], h[j + 1][i + 1], h[j + 1][i]];
        // quase toda célula fica inteira de um lado do nível: pula cedo
        const abaixo = c.filter((v) => v < nivel).length;
        if (abaixo === 0 || abaixo === 4) continue;
        const P = [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j + 1],
        ];
        const arestas = [
          horizontal(i, j),
          vertical(i + 1, j),
          horizontal(i, j + 1),
          vertical(i, j),
        ];
        const cortes = [];
        for (let k = 0; k < 4; k++) {
          const a = c[k];
          const b = c[(k + 1) % 4];
          if (a < nivel !== b < nivel) {
            const t = (nivel - a) / (b - a);
            const [pa, pb] = [P[k], P[(k + 1) % 4]];
            cortes.push([
              arestas[k],
              [
                x0 + (pa[0] + (pb[0] - pa[0]) * t) * passo,
                x0 + (pa[1] + (pb[1] - pa[1]) * t) * passo,
              ],
            ]);
          }
        }
        for (let k = 0; k + 1 < cortes.length; k += 2) {
          const n = pedacos.push([cortes[k], cortes[k + 1]]) - 1;
          for (const [aresta] of pedacos[n]) {
            if (!pontas.has(aresta)) pontas.set(aresta, []);
            pontas.get(aresta).push(n);
          }
        }
      }
    // e os pedaços emendados em linhas, pelas arestas em comum
    const usado = new Uint8Array(pedacos.length);
    for (let n = 0; n < pedacos.length; n++) {
      if (usado[n]) continue;
      usado[n] = 1;
      const linha = [...pedacos[n]];
      for (const fimDaLinha of [true, false]) {
        for (;;) {
          const [aresta] = fimDaLinha ? linha[linha.length - 1] : linha[0];
          const prox = pontas.get(aresta).find((m) => !usado[m]);
          if (prox === undefined) break;
          usado[prox] = 1;
          const [a, b] = pedacos[prox];
          const outra = a[0] === aresta ? b : a;
          if (fimDaLinha) linha.push(outra);
          else linha.unshift(outra);
        }
      }
      if (linha.length < 4) continue;
      d += `M ${linha.map(([, [x, y]]) => `${r1(x)} ${r1(y)}`).join(" L ")} `;
    }
  }
  ondaPronta = d.trim();
  return ondaPronta;
}

// ---------- a grade (Grade) ----------
// Referência: o "Multiplayer Frame" da Steam, estudado quadro a quadro
// (60 quadros a 33 ms). A foto é o fundo de um túnel quadrado visto de
// frente: as paredes são uma grade em perspectiva — linhas que fogem
// para o centro da foto e anéis que se apertam perto dela —, mais clara
// junto da foto e apagando na boca. Viva, peças coloridas nascem de
// trás da foto e voam pelas paredes para fora, crescendo e ganhando
// velocidade, como quem sai do túnel na direção de quem olha.
//
// Tudo é calculado para a parede de CIMA e girado em volta do centro da
// foto: o túnel é igual dos quatro lados.

// Quanto a boca do túnel passa da foto, de cada lado (na referência, 15%).
const BOCA = 14;
// Perspectiva de verdade: a profundidade `u` vai de 0 (a beira da foto,
// lá no fundo) a 1 (a boca) em passos iguais no MUNDO. Na tela eles se
// apertam perto da foto, e uma peça que anda em velocidade constante
// acelera ao sair — sem conta nenhuma de aceleração.
const FUGA = 1 - 50 / (50 + BOCA);
/** Um ponto da parede de cima: `x` ao longo da beira da foto (0–100), `u` na profundidade. */
const naParede = (x, u) => {
  const s = 1 / (1 - u * FUGA);
  return `${r1(50 + (x - 50) * s)} ${r1(50 - 50 * s)}`;
};
/** Um quadrilátero deitado na parede de cima. */
const naParedeDe = (x0, x1, u0, u1) =>
  `M ${naParede(x0, u0)} L ${naParede(x1, u0)} L ${naParede(x1, u1)} L ${naParede(x0, u1)} Z`;

// O piso passa um pouco da boca: é o clarão em volta do túnel, que na
// referência vaza para fora da grade.
const PAREDE = naParedeDe(0, 100, 0, 1.3);
// As linhas que fogem, uma a cada 1/16 da beira — a do canto é a
// diagonal, e a parede do lado não a repete —, e os anéis. A beira da
// foto fica de fora: ela é desenhada à parte, mais forte.
const GRADE = [
  ...Array.from(
    { length: 16 },
    (_, i) => `M ${naParede((i * 100) / 16, 0)} L ${naParede((i * 100) / 16, 1)}`
  ),
  ...[1, 2, 3, 4, 5, 6].map((k) => `M ${naParede(0, k / 6)} L ${naParede(100, k / 6)}`),
].join(" ");

// As cores das peças. A referência tem branco, amarelo, azul e roxo; aqui
// são a tinta do tema (clara no escuro, escura no claro — branco puro
// sumiria no tema claro), o acento, o acento do outro lado do círculo
// e um amarelo com o croma do acento. No Preto e no Branco, que quase
// não têm croma, as quatro ficam cinza: a moldura continua sem cor.
// A grade da referência é branca, e só o acento puro fica apagado ao
// lado dela. Misturado com a tinta do tema, o fio clareia no escuro e
// escurece no claro: sempre contra o fundo, e ainda da cor da pessoa.
const FIO_DA_GRADE = `color-mix(in oklch, var(--ink) 40%, ${A})`;

const COR_DAS_PECAS = [
  "var(--ink)",
  A,
  `oklch(from ${A} max(l, 0.6) c calc(h + 210))`,
  `oklch(from ${A} 0.86 min(c * 3, 0.17) 95)`,
];

// As peças que voam: cada uma numa parede e numa faixa da beira, com o
// seu ritmo. `voo` é o pedaço do ciclo em que ela está no ar; no resto a
// parede fica sem ela, e assim há poucas no ar de cada vez, como na
// referência. O voo é dado em oito quadros; entre eles o SVG interpola.
// Paradas (avatar pequeno, ou menos movimento), as quatro primeiras
// ficam no meio do caminho, uma em cada parede — é como a Steam mostra
// a moldura na loja.
const PECAS = (() => {
  const rnd = sorteio(97);
  const t3 = (n) => Math.round(n * 1000) / 1000;
  return Array.from({ length: 9 }, (_, i) => {
    const largura = 10 + rnd() * 12;
    const x = 4 + rnd() * (92 - largura);
    const fundo = 0.3 + rnd() * 0.4;
    const periodo = r1(1.9 + rnd() * 1.6);
    const voo = 0.45 + rnd() * 0.2;
    const atraso = r1(rnd() * periodo);
    const parada = 0.4 + rnd() * 0.4;
    // a frente sai de trás da foto (u = 0) e vai até passar da boca
    const frentes = Array.from({ length: 8 }, (_, q) => (q / 7) * (1.3 + fundo));
    const peca = (f) => naParedeDe(x, x + largura, f - fundo, f);
    // o rastro: o borrão de movimento, atrás dela
    const rastro = (f) => naParedeDe(x, x + largura, f - fundo * 2.5, f - fundo);
    const tempos = [...frentes.map((_, q) => t3((q / 7) * voo)), 1].join(";");
    const ultima = frentes[frentes.length - 1];
    return {
      giro: (i % 4) * 90,
      cor: COR_DAS_PECAS[(i * 3) % 4],
      parada: peca(parada),
      voo: {
        peca: [...frentes, ultima].map(peca).join(";"),
        rastro: [...frentes, ultima].map(rastro).join(";"),
        tempos,
        some: `0;${t3(voo * 0.72)};${t3(voo)};1`,
        dur: `${periodo}s`,
        begin: `-${atraso}s`,
      },
    };
  });
})();

// ---------- a árvore (Árvore) ----------
// Uma SAKURA — é o que o dono pedia desde a primeira referência (o
// "Cherry Blossoms 01" da Steam e a foto de uma cerejeira de flores
// vermelhas). A forma veio de outra moldura da Steam, o "Trees",
// escolhida por ele entre as de árvore da loja: duas árvores, uma de
// cada lado da foto, de tronco inteiro e retorcido, com a copa em
// camadas empilhadas, como um bonsai, e um varal de bandeirinhas de uma
// à outra. Viva, as copas e as bandeirinhas balançam e as pétalas caem.
//
// O que faz uma árvore ler como sakura, e foi o que faltou na versão de
// folhas verdes ("não parece uma sakura"): a copa é FLOR — cachos claros
// de florzinhas de cinco pétalas, com o miolo na cor —, e não folha
// maciça; a casca é escura, com as listras de través da cerejeira; os
// galhos finos aparecem entre os cachos; e o que cai é pétala.
//
// Antes, quatro tentativas com uma árvore só ensinaram o resto: copa
// feita de bolas lê como cacho de frutinhas ("tá feio essas bolas"), e
// árvore espremida na faixa em volta da foto lê como cipó ("tá bem
// fino").
//
// O tronco é MARROM em qualquer cor escolhida — foi o pedido: só as
// flores mudam com a cor da moldura. O marrom sai do `--gold` do app (o
// mesmo truque do fogo da Chama), escuro e pouco saturado, como a casca
// da cerejeira. Nenhuma cor escrita à mão.
const TRONCO = {
  casca: "oklch(from var(--gold) 0.36 0.055 calc(h - 32))",
  sombra: "oklch(from var(--gold) 0.24 0.04 calc(h - 32))",
  luz: "oklch(from var(--gold) 0.5 0.06 calc(h - 28))",
};
// As flores, como as da referência: quase brancas, com o rosa só nos
// vãos entre elas e embaixo do cacho. A cor da moldura, clareada em
// quatro passos: o fundo esfumado do cacho (o rosa dos vãos), as flores
// de baixo, as do meio e as de cima, quase brancas. A cor pura fica no
// miolo de cada flor — são os pontinhos que dão a textura. No Preto e
// no Branco, cinza e branco.
const FLORADA = {
  miolo: A,
  vao: `color-mix(in oklch, ${A} 46%, #fff)`,
  baixo: `color-mix(in oklch, ${A} 36%, #fff)`,
  meio: `color-mix(in oklch, ${A} 18%, #fff)`,
  alto: `color-mix(in oklch, ${A} 5%, #fff)`,
};

/** Curva suave ABERTA pelos pontos (Catmull-Rom), amostrada em `passos` por trecho. */
function amostrarCurva(ctrl, passos) {
  const n = ctrl.length;
  const pts = [];
  for (let i = 0; i < n - 1; i++) {
    const [p0, p1, p2, p3] = [
      ctrl[Math.max(0, i - 1)],
      ctrl[i],
      ctrl[i + 1],
      ctrl[Math.min(n - 1, i + 2)],
    ];
    for (let k = 0; k < passos; k++) {
      const t = k / passos;
      const cr = (j) =>
        0.5 *
        (2 * p1[j] +
          (p2[j] - p0[j]) * t +
          (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t +
          (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t * t * t);
      // a largura (o terceiro número, quando há) anda em linha reta
      pts.push(p1.length > 2 ? [cr(0), cr(1), p1[2] + (p2[2] - p1[2]) * t] : [cr(0), cr(1)]);
    }
  }
  pts.push(ctrl[n - 1]);
  return pts;
}

/** Um galho: a curva pelos pontos [x, y, largura], afinando como eles mandam. */
const galho = (ctrl, passos = 3) => pincelada(amostrarCurva(ctrl, passos));

/**
 * O lado da luz de um galho: uma faixa mais fina, encostada no lado que
 * dá para o alto e a esquerda — de onde vem a luz na moldura inteira.
 */
function ladoDaLuz(ctrl) {
  const pts = amostrarCurva(ctrl, 5);
  return pincelada(
    pts.map(([x, y, w], i) => {
      const [ax, ay] = pts[Math.max(0, i - 1)];
      const [bx, by] = pts[Math.min(pts.length - 1, i + 1)];
      const L = Math.hypot(bx - ax, by - ay) || 1;
      let [nx, ny] = [-(by - ay) / L, (bx - ax) / L];
      if (nx * -0.6 + ny * -0.8 < 0) [nx, ny] = [-nx, -ny];
      return [x + nx * w * 0.24, y + ny * w * 0.24, w * 0.34];
    })
  );
}

/**
 * Um cacho: a volta de uma elipse feita de ondinhas — cada trecho é um
 * arco que se estufa para fora —, com a metade de baixo mais achatada.
 */
function nuvem(cx, cy, rx, ry, rnd) {
  const n = Math.max(6, Math.round((rx + ry) * 0.32));
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + (rnd() - 0.5) * 0.3) / n) * Math.PI * 2;
    const k = 0.92 + rnd() * 0.1;
    const embaixo = Math.sin(a) > 0 ? 0.72 : 1;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k * embaixo]);
  }
  let d = `M ${r1(pts[0][0])} ${r1(pts[0][1])}`;
  for (let i = 1; i <= n; i++) {
    const [x, y] = pts[i % n];
    const [px, py] = pts[i - 1];
    const r = r1(Math.hypot(x - px, y - py) * (0.55 + rnd() * 0.12));
    d += ` A ${r} ${r} 0 0 1 ${r1(x)} ${r1(y)}`;
  }
  return `${d} Z`;
}

// A pétala da cerejeira, com o chanfro na ponta, e a florzinha de cinco
// pétalas redondas. As duas são desenhadas UMA vez no `<defs>` e
// repetidas por `<use>`: a cor das pétalas vem de quem usa, e o miolo da
// flor é sempre a cor da moldura.
const PETALA =
  "M 0 -2.2 C 1.6 -1.5 1.4 1.1 0.45 2.1 L 0 1.55 L -0.45 2.1 C -1.4 1.1 -1.6 -1.5 0 -2.2 Z";
// A flor tem cinco pétalas com o CHANFRO na ponta, como a pétala que cai:
// é o chanfro que faz a flor ler como de cerejeira, e não como uma flor
// qualquer. (A primeira era de cinco bolinhas.)
const r2 = (n) => Math.round(n * 100) / 100;
const FLOR = [0, 1, 2, 3, 4]
  .map((k) => {
    const a = (k / 5) * Math.PI * 2;
    const [c, sn] = [Math.cos(a), Math.sin(a)];
    const p = (x, y) => `${r2(x * c - y * sn)} ${r2(x * sn + y * c)}`;
    return `M 0 0 C ${p(-0.62, -0.3)} ${p(-0.78, -1.2)} ${p(-0.3, -1.52)} L ${p(0, -1.3)} L ${p(0.3, -1.52)} C ${p(0.78, -1.2)} ${p(0.62, -0.3)} 0 0 Z`;
  })
  .join(" ");
// a bandeirinha, pendurada do ponto (0, 0): rabo de andorinha
const BANDEIRA = "M -1.7 0 L 1.7 0 L 1.7 4.4 L 0 3.3 L -1.7 4.4 Z";
// o balanço do vento: vai, volta, passa um pouco para o outro lado
const BALANCO_SUAVE = ".45 0 .55 1;.45 0 .55 1;.45 0 .55 1;.45 0 .55 1";

// ---------- as duas árvores ----------
// Os troncos sobem retorcidos pelas faixas de fora da foto e se curvam
// para dentro no alto, onde ficam as copas maiores. A da direita não é
// o espelho da da esquerda: árvore espelhada lê como enfeite.
const TRONCOS = [
  [
    [-10, 123, 11],
    [-13, 110, 9.2],
    [-9, 94, 8.2],
    [-14, 78, 7.4],
    [-10, 62, 6.8],
    [-15, 46, 6.2],
    [-11, 30, 5.6],
    [-15, 15, 5],
    [-9, 2, 4.3],
    [-1, -6, 3.4],
    [8, -10, 2.2],
  ],
  [
    [110, 123, 11],
    [113, 109, 9.2],
    [108, 93, 8.2],
    [114, 77, 7.4],
    [110, 59, 6.8],
    [115, 41, 6.2],
    [111, 26, 5.6],
    [114, 12, 5],
    [108, 1, 4.3],
    [100, -7, 3.4],
    [91, -11, 2.2],
  ],
];
const GALHOS = [
  // da esquerda: os que levam às pontas das almofadas, e as raízes
  [
    [-11, 34, 2.8],
    [-3, 31, 1.6],
    [3, 28, 0.7],
  ],
  [
    [-12, 62, 2.6],
    [-4, 59, 1.5],
    [1, 56, 0.6],
  ],
  [
    [-13, 20, 2.4],
    [-20, 16, 1.4],
    [-25, 12, 0.6],
  ],
  [
    [-9, 120, 5],
    [-17, 123.5, 2.6],
    [-24, 125, 0.8],
  ],
  [
    [-7, 120, 4.5],
    [0, 123.5, 2.2],
    [6, 125, 0.7],
  ],
  // da direita
  [
    [111, 28, 2.8],
    [103, 25, 1.6],
    [97, 22, 0.7],
  ],
  [
    [111, 54, 2.6],
    [103, 51, 1.5],
    [98, 48, 0.6],
  ],
  [
    [112, 66, 2.4],
    [119, 62, 1.4],
    [125, 58, 0.6],
  ],
  [
    [109, 120, 5],
    [117, 123.5, 2.6],
    [124, 125, 0.8],
  ],
  [
    [107, 120, 4.5],
    [100, 123.5, 2.2],
    [94, 125, 0.7],
  ],
];

// Os cachos: [centro x, centro y, meia largura, meia altura, pivô x,
// pivô y, balanço]. Grandes, e avançando sobre os lados da foto como na
// referência (um sexto de cada lado, mais nos cantos de cima): é o que
// dá o ar de árvore cheia. Tamanhos e recuos diferentes — iguais e em
// fila, liam como espetinho. O pivô é onde o cacho se prende no tronco;
// o balanço, em graus — os grandes quase nada. A ordem é a do desenho:
// de baixo para cima.
// Embaixo, só o tronco: a primeira versão tinha cachos no pé das árvores
// e um grande em cada canto de baixo da foto, e o dono pediu o tronco
// nu ali — a copa fica do meio para cima, como numa cerejeira.
const ALMOFADAS = [
  // a árvore da esquerda
  [-10, 62, 17, 8, -12, 64, 1.5],
  [-2, 38, 16, 7.5, -11, 40, 1.5],
  [-14, 18, 12, 6, -14, 20, 2.2],
  // a da direita
  [102, 58, 20, 9, 110, 60, 1.4],
  [110, 36, 14, 7, 112, 38, 1.8],
  [104, 16, 16, 7.5, 111, 18, 1.6],
  // e as copas do alto, as maiores, na frente de tudo
  [22, -12, 20, 10, 8, -8, 0.9],
  [0, -7, 28, 14, -2, 0, 0.6],
  [78, -13, 20, 10, 92, -9, 0.9],
  [101, -8, 27, 14, 102, 0, 0.6],
];

const ARVORE = (() => {
  const rnd = sorteio(131);
  // Os raminhos: dois por cacho, saindo das pontas dele — na sakura o
  // galho escuro aparece entre as flores, e é metade do desenho.
  const raminhos = ALMOFADAS.filter(([, , , , , , amp]) => amp > 0).flatMap(([cx, cy, rx, ry]) =>
    [-1, 1].map((lado) =>
      galho([
        [cx + lado * rx * 0.45, cy + ry * 0.1, 1.3],
        [cx + lado * rx * 0.85, cy - ry * 0.25, 0.8],
        [cx + lado * rx * (1.08 + rnd() * 0.12), cy - ry * (0.4 + rnd() * 0.4), 0.35],
      ])
    )
  );
  const casca = [
    ...TRONCOS.map((tronco) => galho(tronco, 5)),
    ...GALHOS.map((g) => galho(g)),
    ...raminhos,
  ].join(" ");
  const luz = TRONCOS.map((tronco) => ladoDaLuz(tronco.slice(0, 9))).join(" ");

  // As listras da cerejeira: riscos claros e curtos DE TRAVÉS no tronco
  // (as lenticelas), e não o veio ao comprido de outras árvores.
  let listras = "";
  for (const tronco of TRONCOS) {
    const amostras = amostrarCurva(tronco.slice(0, 9), 5);
    for (let i = 2; i < amostras.length - 2; i += 2) {
      const [x, y, w] = amostras[i];
      const [ax, ay] = amostras[i - 1];
      const [bx, by] = amostras[i + 1];
      const L = Math.hypot(bx - ax, by - ay) || 1;
      const [nx, ny] = [-(by - ay) / L, (bx - ax) / L];
      const [ox, oy] = [x + (rnd() - 0.5) * 1.2, y + (rnd() - 0.5) * 1.2];
      const meia = w * (0.14 + rnd() * 0.16);
      listras += `M ${r1(ox - nx * meia)} ${r1(oy - ny * meia)} L ${r1(ox + nx * meia)} ${r1(oy + ny * meia)} `;
    }
  }

  // Cada cacho é FEITO de flores, como na referência, e as flores vêm em
  // BUQUEZINHOS — três ou quatro em volta de uma do meio. Soltas numa
  // grade, elas ficavam todas iguais, como papel de parede; em buquê, a
  // copa fica encaroçada por dentro e fofa na beirada. Por baixo, o fundo
  // esfumado na cor dos vãos (o rosa que aparece entre as flores) e, em
  // volta, um brilho branco desfocado — a borda macia da referência, no
  // lugar do contorno rosa borrado que a primeira versão vazava.
  //
  // Quatro tons, pela altura no cacho: rosa fundo embaixo, quase branco
  // em cima; dentro de cada buquê, as de baixo um tom mais fundo e a do
  // meio um tom mais clara, na frente. Dois tamanhos de flor, cada um em
  // dois giros, para nenhuma ser a cópia da vizinha.
  const cachos = ALMOFADAS.map(([cx, cy, rx, ry, px, py, amp]) => {
    const halo = nuvem(cx, cy, rx * 1.03, ry * 1.02, rnd);
    const base = nuvem(cx, cy + ry * 0.08, rx * 0.84, ry * 0.8, rnd);
    const buques = [];
    const passo = 5.3;
    for (let y = cy + ry; y >= cy - ry; y -= passo * 0.8)
      for (let x = cx - rx; x <= cx + rx; x += passo) {
        const [bx, by] = [x + (rnd() - 0.5) * passo * 0.8, y + (rnd() - 0.5) * passo * 0.8];
        const dy = (by - cy) / (ry * (by > cy ? 0.72 : 1));
        if (((bx - cx) / rx) ** 2 + dy ** 2 <= 0.95) buques.push([bx, by]);
      }
    const flores = [[], [], [], []];
    for (const [bx, by] of buques) {
      const alto = (cy + ry * 0.72 - by) / (ry * 1.72);
      const tom = Math.max(0, Math.min(3, Math.round(alto * 3 + (rnd() - 0.5))));
      const n = 3 + Math.floor(rnd() * 2);
      const giro = rnd() * Math.PI * 2;
      for (let i = 0; i < n; i++) {
        const a = giro + (i / n) * Math.PI * 2;
        const embaixo = Math.sin(a) > 0.3 ? 1 : 0;
        flores[Math.max(0, tom - embaixo)].push([
          r1(bx + Math.cos(a) * 1.9),
          r1(by + Math.sin(a) * 1.6),
          rnd() < 0.5 ? "a" : "b",
        ]);
      }
      flores[Math.min(3, tom + 1)].push([r1(bx), r1(by - 0.3), rnd() < 0.5 ? "c" : "d"]);
    }
    const dur = r1(4.5 + rnd() * 2.5);
    return {
      halo,
      base,
      flores,
      balanco: amp > 0 && [0, amp, 0, -amp * 0.8, 0].map((g) => `${r1(g)} ${px} ${py}`).join(";"),
      dur: `${dur}s`,
      begin: `-${r1(rnd() * dur)}s`,
    };
  });

  // O chão: um tapete de pétalas caídas no pé de cada árvore, e umas
  // soltas no meio — a grama da referência, numa sakura, vira pétala.
  const cores = [FLORADA.alto, FLORADA.meio, FLORADA.baixo];
  const petalasNoChao = [[], [], []];
  for (let i = 0; i < 26; i++) {
    const perto = i < 18;
    const lado = i % 2 ? 1 : -1;
    const x = perto ? (lado < 0 ? -12 : 112) + (rnd() - 0.5) * 32 : 10 + rnd() * 80;
    petalasNoChao[Math.floor(rnd() * 3)].push(
      `translate(${r1(x)} ${r1(119 + rnd() * 5)}) scale(1 0.5) rotate(${Math.round(rnd() * 360)}) scale(${r1(0.7 + rnd() * 0.4)})`
    );
  }

  // O varal: um fio de uma copa à outra, caído no meio, com bandeirinhas
  // de cores do app; cada uma balança do próprio ponto.
  const [ax, ay, qx, qy, bx, by] = [21, -2, 50, 17, 79, -3];
  const CORES_DO_VARAL = [A, "var(--gold)", FLORADA.baixo, TRONCO.luz];
  const bandeiras = Array.from({ length: 7 }, (_, i) => {
    const t = 0.14 + (i / 6) * 0.72;
    const x = (1 - t) ** 2 * ax + 2 * (1 - t) * t * qx + t * t * bx;
    const y = (1 - t) ** 2 * ay + 2 * (1 - t) * t * qy + t * t * by;
    const dx = 2 * (1 - t) * (qx - ax) + 2 * t * (bx - qx);
    const dy = 2 * (1 - t) * (qy - ay) + 2 * t * (by - qy);
    const amp = 6 + rnd() * 6;
    const dur = r1(1.6 + rnd() * 1.2);
    return {
      cor: CORES_DO_VARAL[i % CORES_DO_VARAL.length],
      transform: `translate(${r1(x)} ${r1(y)}) rotate(${Math.round((Math.atan2(dy, dx) * 180) / Math.PI)})`,
      balanco: [0, amp, 0, -amp, 0].map((g) => `${r1(g)} 0 0`).join(";"),
      dur: `${dur}s`,
      begin: `-${r1(rnd() * dur)}s`,
    };
  });

  // ---------- as pétalas que caem ----------
  // Cada uma sai de um cacho, desce balançando e o vento a leva para o
  // meio; no caminho ela gira devagar e VIRA — encolhe até virar um
  // risco e volta do avesso, como pétala de verdade no ar. Cada uma cai
  // em uns 70% do próprio ciclo e some no resto: assim nunca estão todas
  // no ar. Paradas, só as que estão FORA do meio da foto ficam — pétala
  // parada em cima do rosto lê como sujeira.
  const ORIGENS = [
    [14, -4, 1],
    [6, 32, 1],
    [2, 60, 1],
    [86, -6, -1],
    [96, 24, -1],
    [94, 52, -1],
    [24, -10, 1],
    [78, -12, -1],
    [-2, 40, 1],
    [108, 38, -1],
  ];
  const queda = ORIGENS.map(([sx, sy, lado]) => {
    const vento = lado * (12 + rnd() * 18);
    const cai = 102 - sy;
    const balanco = 2.5 + rnd() * 3.5;
    const voltas = 1.5 + rnd() * 1.5;
    const fase = rnd() * Math.PI * 2;
    const ponto = (t) => [
      sx + vento * t + balanco * Math.sin(fase + t * voltas * Math.PI * 2),
      sy + cai * t,
    ];
    const pts = amostrarCurva(
      Array.from({ length: 9 }, (_, k) => ponto(k / 8)),
      3
    );
    const dur = r1(5 + rnd() * 3.5);
    const escala = r1(1 + rnd() * 0.45);
    const parada = [0.35, 0.5, 0.65, 0.8].map(ponto).find(([x, y]) => x < 18 || x > 82 || y > 90);
    return {
      cor: cores[Math.floor(rnd() * 3)],
      caminho: `M ${pts.map(([x, y]) => `${r1(x)} ${r1(y)}`).join(" L ")}`,
      dur: `${dur}s`,
      begin: `-${r1(rnd() * dur)}s`,
      escala,
      giro: `${r1(2.5 + rnd() * 2.5)}s`,
      sentido: rnd() < 0.5 ? 1 : -1,
      vira: `${r1(0.8 + rnd() * 0.9)}s`,
      parada:
        parada &&
        `translate(${r1(parada[0])} ${r1(parada[1])}) rotate(${Math.round(rnd() * 360)}) scale(${r1((0.5 + rnd() * 0.5) * escala)} ${escala})`,
    };
  });

  return {
    casca,
    luz,
    listras,
    cachos,
    petalasNoChao: cores.map((cor, k) => ({ cor, petalas: petalasNoChao[k] })),
    varal: { fio: `M ${ax} ${ay} Q ${qx} ${qy} ${bx} ${by}`, bandeiras },
    queda,
  };
})();

// ---------- a Chama e a Sombra paradas ----------
// São o MESMO fogo das vivas — o de lib/molduraViva.js — num instante
// fixo: as curvas de nível de cada faixa de cor viram um caminho (a região
// acima do limite, com os buracos pela regra evenodd).
function fogoParado(receita) {
  // O fogo não guarda estado: o parado é ele num instante escolhido (um
  // com lua no ar e língua no alto).
  const fogo = campoDeFogo(receita.campo);
  fogo.avancar(receita.instanteParado);
  // uma unidade: menos de um pixel no avatar de 84 px (a curva passa entre
  // os pontos da grade, e não por eles), e o parado mora quase sempre nos
  // de 36
  const g = grade(fogo, 1);
  return camadasParadas(receita.niveis).map(({ limite, cor }) => ({
    d: contornos(g, limite),
    cor,
  }));
}
// Calculado só na primeira vez que aparece: são dezenas de milissegundos,
// e a maioria das páginas não mostra fogo nenhum.
const paradas = new Map();
const parada = (receita) => {
  if (!paradas.has(receita)) paradas.set(receita, fogoParado(receita));
  return paradas.get(receita);
};

/**
 * A Chama e a Sombra paradas desenham do mesmo jeito: o brilho por baixo
 * (a silhueta do fogo, borrada, como a sombra que o canvas da viva põe
 * em volta) e as faixas de cor por cima.
 */
function fogoEmSvg(receita, idFiltro) {
  const camadas = parada(receita);
  const { brilho } = receita;
  return (
    <>
      <defs>
        <filter id={idFiltro} x="-50%" y="-50%" width="200%" height="200%">
          {/* o `shadowBlur` do canvas é o dobro do desvio do desfoque */}
          <feGaussianBlur stdDeviation={brilho.raio / 2} />
        </filter>
      </defs>
      <path
        d={camadas[0].d}
        fillRule="evenodd"
        fill={brilho.cor}
        opacity={brilho.forca}
        filter={`url(#${idFiltro})`}
      />
      <g fillRule="evenodd">
        {camadas.map(({ d, cor }, i) => (
          <path key={i} d={d} fill={cor} />
        ))}
      </g>
    </>
  );
}

// ---------- o quarto (Soneca) ----------
// Referência: UMA imagem só, a moldura de dormir das liquidações da
// própria Steam (a da menina de cabelo rosa que dorme com a gata malhada)
// — o dono pediu que tudo saísse dela, do zero: o céu, a cama, a pose.
// As versões anteriores misturavam ideias nossas (caveiras no céu,
// banheira, casulo) e ele achou ruins.
//
// ---------- medida, e não copiada de olho ----------
// A referência tem 224 px e fundo transparente, e o avatar dela é o
// quadrado de 20 a 204 (184 px — a moldura da Steam é 1,217 vez o
// avatar). Cada peça foi separada por componente conexo e medida: centro,
// caixa e cor. A conta que leva da referência para cá é
// `(px - 20) / 1.84`, e é por isso que os números abaixo têm casas
// decimais esquisitas: são a referência, no quadrado 0–100 da foto.
//
// ---------- o que ela tem ----------
//   o céu    lua crescente creme no canto de cima à esquerda; estrelas de
//            cinco pontas gordas e de ponta redonda — azuis, amarelas e
//            rosa (duas rosa grandes: no canto de cima à direita e no meio
//            da esquerda); cruzinhas gordas azuis e rosa, várias quase em
//            X; um brilho de quatro pontas (✦) azul à esquerda;
//            florzinhas amarelas de seis pétalas. SEM contorno preto: cada
//            peça tem a borda da própria cor, mais forte, e as estrelas e
//            a lua um fio claro por dentro dela (ver "o traço do céu")
//   a cama   no canto de baixo à direita, um pufe grosso visto pela
//            quina: o tampo fofo, as duas faces da frente com a costura
//            no meio, o contorno azul-marinho e a luz da lua na borda da
//            esquerda; atrás, um travesseiro grande e claro, de pontas
//            franzidas
//   a pose   a cabeça deitada no travesseiro, inclinada, e o corpo dentro
//            do pufe — ele cobre até o queixo
//   o Zzz    dois Z magenta de borda branca, subindo à direita da cabeça
//   o adesivo  o quarto inteiro tem uma borda branca em volta
//
// A gata da referência ficou de fora, a pedido do dono.
//
// ---------- quem dorme depende de quem olha ----------
// A Kuromi é personagem registrada da Sanrio, e o dono a quer só para
// si. Então a moldura tem id neutro (`soneca`, que é o que o banco guarda
// e o que a API devolve), só se ganha por cortesia do painel, e a cabeça
// no travesseiro muda com quem OLHA: quem tem a cortesia vê a Kuromi
// (CabecaDePresente.jsx, baixada à parte); todo o resto — amigos, feed,
// link público, quem saiu da conta — vê o diabrete, um personagem
// original: cabeça redonda, dois chifrinhos, orelha pontuda de elfo, o
// dentinho de fora.
//
// ---------- as cores: as da referência, com o azul da pessoa ----------
// O azul da referência (as estrelas e cruzinhas azuis, a cama e o
// travesseiro) é o MATIZ do acento, na claridade pastel que a referência
// tem: `oklch(from acento <claridade medida> min(c, <croma medido>) h)`.
// Com Anil ou Oceano sai o azul dela; com Carmim, a mesma cena em
// vermelho pastel; com Preto ou Branco, cinza. O rosa, o magenta, o
// amarelo e o creme são os valores medidos, escritos a partir do roxo e
// do ouro do app (nenhuma cor à mão) — girando o matiz, como a Sombra faz
// com o violeta. A personagem tem as cores dela: uma Kuromi de capuz
// verde não é a Kuromi.
const COR_DO_QUARTO = {
  acento: A,
  // o céu — medidos na referência, em OKLCH
  azul: `oklch(from ${A} 0.69 min(c, 0.151) h)`,
  rosa: "oklch(from var(--purple) 0.84 0.124 calc(h + 28))",
  rosaBorda: "oklch(from var(--purple) 0.71 0.19 calc(h + 29))",
  rosaBrilho: "oklch(from var(--purple) 0.8 0.113 calc(h + 28))",
  amarelo: "oklch(from var(--gold) 0.97 0.08 calc(h + 25))",
  amareloBorda: "oklch(from var(--gold) 0.89 0.1 calc(h + 11))",
  // o fio claro por dentro da borda das estrelas e da lua (ver "o traço
  // do céu"): o recheio mais claro e menos saturado
  azulFio: `oklch(from ${A} 0.8 min(c, 0.1) h)`,
  rosaFio: "oklch(from var(--purple) 0.91 0.08 calc(h + 28))",
  amareloFio: "oklch(from var(--gold) 0.985 0.055 calc(h + 25))",
  azulBorda: `oklch(from ${A} 0.63 min(c, 0.155) h)`,
  // a borda das cruzinhas rosa: entre o recheio delas e a borda da estrela
  rosaMeio: "oklch(from var(--purple) 0.75 0.16 calc(h + 28))",
  magenta: "oklch(from var(--purple) 0.66 0.235 calc(h + 24))",
  // a cama e o travesseiro, no matiz da pessoa
  tampo: `oklch(from ${A} 0.68 min(c, 0.133) h)`,
  frenteClara: `oklch(from ${A} 0.745 min(c, 0.121) h)`,
  frenteEscura: `oklch(from ${A} 0.62 min(c, 0.139) h)`,
  // a costura da cama e o contorno do travesseiro: azul médio
  costura: `oklch(from ${A} 0.56 min(c, 0.1) h)`,
  // a tinta do traço: UMA só para a cama, o travesseiro e quem dorme —
  // ver "o traço do quarto"
  tinta: `oklch(from ${A} 0.35 min(c, 0.1) h)`,
  travesseiro: `oklch(from ${A} 0.767 min(c, 0.1) h)`,
  sombraNoTravesseiro: `oklch(from ${A} 0.68 min(c, 0.1) h)`,
  // a luz da lua na borda da cama e do travesseiro
  luar: "oklch(from var(--gold) 0.97 0.075 calc(h + 33))",
  // quem dorme: o preto do capuz (e dos chifres) puxado para o roxo do
  // app, e uma tinta mais escura que a da cama para o contorno dele, que
  // senão sumiria no preto
  capuz: "oklch(from var(--purple) 0.36 0.03 h)",
  tintaEscura: "oklch(from var(--purple) 0.22 0.04 h)",
  // o brilho do capuz e das bolinhas da Kuromi: um cinza claro, que no
  // capuz lê como luz batendo no tecido
  brilhoDoCapuz: "oklch(from var(--purple) 0.68 0.035 h)",
  // a borda do capuz em volta do rosto: entre o preto e o brilho
  bordaDoCapuz: "oklch(from var(--purple) 0.5 0.035 h)",
  // e a sombra dele, do lado longe da lua, e a luz da lua na borda
  sombraDoCapuz: "oklch(from var(--purple) 0.27 0.03 h)",
  luarNoCapuz:
    "color-mix(in oklch, oklch(from var(--gold) 0.97 0.075 calc(h + 33)) 30%, oklch(from var(--purple) 0.5 0.03 h))",
  // a sombra que o capuz (ou o chifre) faz no rosto: lilás bem claro
  sombraNoRosto: "oklch(from var(--purple) 0.9 0.035 h)",
  // o rosa da caveira da Kuromi, das bochechas e do nariz
  rosaDoRosto: "oklch(from var(--purple) 0.78 0.13 calc(h + 56))",
  // a pele do diabrete: rosa-lilás bem claro, com a sombra e o luar dela
  pele: "oklch(from var(--purple) 0.88 0.07 calc(h + 40))",
  sombraDaPele: "oklch(from var(--purple) 0.8 0.095 calc(h + 40))",
  luarNaPele: "oklch(from var(--gold) 0.96 0.06 calc(h + 22))",
  // o cabelo dele (roxo-escuro, com sombra, luar e brilho) e os chifres,
  // vermelhos
  cabelo: "oklch(from var(--purple) 0.38 0.1 h)",
  sombraDoCabelo: "oklch(from var(--purple) 0.3 0.09 h)",
  luarNoCabelo:
    "color-mix(in oklch, oklch(from var(--gold) 0.97 0.075 calc(h + 33)) 35%, oklch(from var(--purple) 0.55 0.1 h))",
  brilhoDoCabelo: "oklch(from var(--purple) 0.66 0.1 h)",
  // (o vermelho sai do roxo girado, e não do `--red`, que no app é a cor
  // de "Lendo" e de perigo, e que moldura nenhuma usa)
  chifre: "oklch(from var(--purple) 0.6 0.17 calc(h + 72))",
  brilhoDoChifre: "oklch(from var(--purple) 0.82 0.08 calc(h + 72))",
  // o miolo da boca aberta, no quadro A: ameixa bem escuro
  boca: "oklch(from var(--purple) 0.32 0.09 calc(h + 45))",
};

// ---------- o traço do céu: forma redonda, borda grossa, três tons ----------
// De perto, cada estrela e a lua da referência têm TRÊS tons: a borda
// grossa e mais forte, um fio claro logo por dentro dela e o recheio. É
// o fio claro que faz a peça ler como coisa estufada, e não como recorte
// de papel. A versão anterior tinha dois tons, a borda fina (1,9 — a da
// referência mede perto de 2,6) e a ponta redonda só por causa da junta
// do traço: o vale entre duas pontas era um bico, e a peça, régua pura.
//
// Agora a forma já nasce redonda (`cantosRedondos`): cada ponta e cada
// vale viram curva, e o traço só engrossa. E nada é régua: cada estrela
// tem um tico de torto — uma ponta mais comprida, um ângulo um pouco fora
// —, sorteado com semente fixa, como a Chama; o quadro B da animação
// sorteia outro torto, que é o "redesenhado à mão" da original.
const BORDA_DO_CEU = 2.4;
// o fio claro: quanto a forma de dentro encolhe (em unidades da foto)
const FIO_CLARO = 1.9;

/**
 * Um polígono fechado de cantos redondos: cada canto vira uma curva que
 * começa na fração `corte[i]` do lado de antes e termina na mesma fração
 * do lado de depois.
 */
function cantosRedondos(pts, corte) {
  const n = pts.length;
  const perto = (p, q, k) => `${r1(p[0] + (q[0] - p[0]) * k)} ${r1(p[1] + (q[1] - p[1]) * k)}`;
  let d = "";
  for (let i = 0; i < n; i++) {
    const [antes, p, depois] = [pts[(i + n - 1) % n], pts[i], pts[(i + 1) % n]];
    d += `${i ? " L" : "M"} ${perto(p, antes, corte[i])} Q ${r1(p[0])} ${r1(p[1])} ${perto(p, depois, corte[i])}`;
  }
  return `${d} Z`;
}

/** Estrela de cinco pontas gorda, em (0,0): ponta e vale redondos, e o torto da semente. */
function estrelaFofa(r, semente) {
  const s = sorteio(semente);
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5 + (s() - 0.5) * 0.1;
    const raio = (i % 2 ? r * 0.55 : r) * (1 + (s() - 0.5) * 0.1);
    pts.push([Math.cos(a) * raio, Math.sin(a) * raio]);
  }
  return cantosRedondos(
    pts,
    pts.map((_, i) => (i % 2 ? 0.16 : 0.26))
  );
}

// ---------- as cruzinhas: cheias, e não fio ----------
// Na referência elas são "+" GORDOS, de braço curto e ponta redonda,
// com o canto de dentro arredondado — e boa parte delas é inclinada (as
// de cima quase em X). A versão anterior era um traço fino de 1,8, reto
// e em pé: lia como sinal de mais. Agora é forma cheia, com a grossura
// medida (perto de dois terços do meio-braço).
/**
 * O "+" de meios-braços `v` (de pé) e `h` (deitado), medidos com a ponta:
 * braço de grossura `g`, ponta redonda, e o canto de dentro arredondado
 * até a distância `f` do braço.
 */
function cruzinha(v, h, g = Math.min(2.2, Math.min(v, h) * 0.6), f = g * 0.3) {
  const b = r1(g / 2);
  const [V, H, e] = [r1(v - b), r1(h - b), r1(b + f)];
  const arco = (x, y) => `A ${b} ${b} 0 0 1 ${x} ${y}`;
  // sentido horário, do braço de cima; `Q` é o canto de dentro
  return [
    `M ${-b} ${-V}`,
    arco(b, -V),
    `L ${b} ${-e} Q ${b} ${-b} ${e} ${-b} L ${H} ${-b}`,
    arco(H, b),
    `L ${e} ${b} Q ${b} ${b} ${b} ${e} L ${b} ${V}`,
    arco(-b, V),
    `L ${-b} ${e} Q ${-b} ${b} ${-e} ${b} L ${-H} ${b}`,
    arco(-H, -b),
    `L ${-e} ${-b} Q ${-b} ${-b} ${-b} ${-e} Z`,
  ].join(" ");
}

/**
 * O brilho de quatro pontas (✦) — a peça azul grande da esquerda, que
 * na referência não é cruz: quatro pontas ligadas por lados curvos para
 * dentro. Cada lado sai da ponta quase reto, ainda com o braço gordo, e
 * só perto do miolo vira para o braço vizinho. A ponta redonda vem da
 * junta do traço.
 */
function brilho(v, h) {
  const w = r1(Math.min(v, h) * 0.28);
  const [mv, mh] = [r1(v * 0.45), r1(h * 0.45)];
  // um lado: da ponta (x0, y0) à (x1, y1), passando perto do miolo
  const lado = ([x1, y1], [c1x, c1y], [c2x, c2y]) => `C ${c1x} ${c1y} ${c2x} ${c2y} ${x1} ${y1}`;
  return [
    `M 0 ${-v}`,
    lado([h, 0], [w, -mv], [mh, -w]),
    lado([0, v], [mh, w], [w, mv]),
    lado([-h, 0], [-w, mv], [-mh, w]),
    lado([0, -v], [-mh, -w], [-w, -mv]),
    "Z",
  ].join(" ");
}

// A florzinha amarela tem SEIS pétalas, e não oito riscos: cada uma fina
// perto do miolo e gorda na ponta, como um palito de fósforo. Aqui ela é
// dois traços — o palito e a cabeça — com ponta redonda. Com giro 0, uma
// pétala fica deitada.
const florzinha = (r) => {
  const pontas = [0, 60, 120, 180, 240, 300].map((g) => {
    const a = (g * Math.PI) / 180;
    return [r1(Math.cos(a) * r * 0.76), r1(Math.sin(a) * r * 0.76)];
  });
  return {
    palitos: pontas.map(([x, y]) => `M 0 0 L ${x} ${y}`).join(" "),
    cabecas: pontas.map(([x, y]) => `M ${x} ${y} l 0 0`).join(" "),
  };
};

/**
 * A lua crescente: o círculo de raio `r` menos outro, deslocado para a
 * direita. As duas pontas são onde os círculos se cruzam. Na referência
 * ela é GROSSA — o recorte é pequeno e bem para o lado. `dentro` encolhe
 * a lua por igual (o de fora diminui e o recorte cresce), que é a forma
 * do recheio por dentro do fio claro.
 */
function lua(r, dentro = 0) {
  const [dx, dy] = [r * 0.46, -r * 0.06];
  const [R, R2] = [r - dentro, r * 0.74 + dentro];
  const d = Math.hypot(dx, dy);
  const a = (R * R - R2 * R2 + d * d) / (2 * d);
  const h = Math.sqrt(R * R - a * a);
  const [px, py] = [(a * dx) / d, (a * dy) / d];
  const [ux, uy] = [-dy / d, dx / d];
  const p1 = [r1(px + ux * h), r1(py + uy * h)];
  const p2 = [r1(px - ux * h), r1(py - uy * h)];
  return `M ${p1[0]} ${p1[1]} A ${r1(R)} ${r1(R)} 0 1 1 ${p2[0]} ${p2[1]} A ${r1(R2)} ${r1(R2)} 0 0 0 ${p1[0]} ${p1[1]} Z`;
}

// A caveira da testa da Kuromi, no tamanho 1: o crânio redondo, o queixo
// estreito com dois dentes, os olhos grandes e o nariz de ponta para
// baixo. Mora aqui, e não no pedaço dela, porque o `caveira` que a
// desenha é o mesmo que já sabe dividir o traço pela escala.
const CAVEIRA = {
  cabeca:
    "M -1 0.1 C -1.05 -0.75 -0.55 -1.05 0 -1.05 C 0.55 -1.05 1.05 -0.75 1 0.1 C 0.98 0.36 0.8 0.46 0.62 0.5 L 0.62 0.84 Q 0.62 0.96 0.5 0.96 L -0.5 0.96 Q -0.62 0.96 -0.62 0.84 L -0.62 0.5 C -0.8 0.46 -0.98 0.36 -1 0.1 Z",
  olhos:
    "M -0.66 0 a 0.27 0.31 0 1 0 0.54 0 a 0.27 0.31 0 1 0 -0.54 0 M 0.12 0 a 0.27 0.31 0 1 0 0.54 0 a 0.27 0.31 0 1 0 -0.54 0 M -0.1 0.34 L 0.1 0.34 L 0 0.5 Z",
  dentes: "M -0.2 0.62 V 0.96 M 0.2 0.62 V 0.96",
};

// O céu, peça por peça da referência: [peça, x, y, tamanho, cor, giro, B].
// Na estrela e na lua o tamanho é o raio; na cruzinha e no brilho, os dois
// meios-braços [de pé, deitado]; na flor, a pétala. O giro das cruzinhas
// foi medido pela direção dos braços: as de cima são quase um X.
//
// ---------- e o céu SE MEXE: o quadro B de cada peça ----------
// A passada anterior leu a gravação da original e concluiu que o céu
// ficava parado — a diferença entre os quadros seria ruído de compressão.
// Não é. Medida de novo, com a diferença peça por peça, a troca de 1,2 s
// muda o desenho INTEIRO: cada estrela, cruzinha, flor e a lua têm uma
// segunda pose. Cada peça do quadro A foi girada e escalada até cair em
// cima da mesma peça no quadro B (a melhor sobreposição), e o que sobrou
// é o B: [anda x, anda y, gira, escala].
//
//   as estrelas  giram pouco (até 10°) e encolhem um tico (0,84 a 0,96) —
//                "respiram"
//   as cruzinhas giram muito (20° a 38°), para um lado ou para o outro
//   as flores    giram perto de meia pétala
//   a lua        gira 26° para trás e desce um pouco
//
// As três cruzinhas e a flor de baixo ficavam atrás do botão do Google na
// gravação; o B delas segue o das vizinhas.
const CEU_DO_QUARTO = [
  ["lua", 5.2, 5.4, 13.2, "amarelo", -8, [0.8, 1.5, -26, 1]],
  ["estrela", 28.3, 1.7, 7.8, "azul", -10, [0.1, 0.3, -10, 0.92]],
  ["cruzinha", 20.4, -5.7, [3.8, 3.6], "rosa", 6, [-0.3, -0.1, -22, 0.92]],
  ["flor", 48.1, 1.6, 5.2, "amarelo", 0, [-0.2, -0.1, -28, 1]],
  ["cruzinha", 56.5, -5.4, [3.5, 3], "azul", 26, [-0.2, -0.5, -20, 0.92]],
  ["cruzinha", 63.3, 4.1, [4.3, 3.3], "rosa", -29, [-0.3, 0, 38, 0.98]],
  ["estrela", 76.9, 2.1, 8.5, "amarelo", 8, [0.2, 0.2, -2, 0.84]],
  ["cruzinha", 93.5, -6.8, [2.7, 2.4], "azul", -30, [-0.1, 0.4, 36, 1.1]],
  ["estrela", 95.9, 8.3, 13.2, "rosa", 12, [0, 0.1, -8, 0.96]],
  ["cruzinha", 104.9, 20.4, [3.3, 3], "azul", 28, [-0.1, -0.1, -34, 0.98]],
  ["estrela", 99.7, 32, 9, "amarelo", 15, [0, -0.2, -8, 0.88]],
  ["brilho", 0.3, 29.6, [6, 4.9], "azul", 0, [0.6, 0.7, -22, 1.12]],
  ["cruzinha", 9.8, 40.5, [4.9, 4.1], "rosa", -6, [-0.8, 0.6, 30, 0.98]],
  ["estrela", 0, 57.5, 11, "rosa", -14, [-0.4, 0.5, 4, 0.9]],
  ["flor", 0.8, 81, 5.8, "amarelo", 30, [-0.2, 0.3, 12, 1.02]],
  ["estrela", 0.8, 97.6, 7.2, "azul", 12, [0.6, 0.6, 8, 0.88]],
  ["cruzinha", 15.2, 101.4, [5.4, 3.5], "rosa", -3, [0, 0, 24, 0.96]],
  ["flor", 31.3, 101, 3.4, "amarelo", 15, [0, 0, -26, 1]],
  ["cruzinha", 42.9, 100.5, [5.2, 4.1], "azul", -5, [0, 0, -28, 1.04]],
  ["cruzinha", 56.3, 100.5, [4, 3.8], "rosa", 3, [0, 0, 30, 0.96]],
].map(([peca, x, y, tam, cor, giro, noB], i) => ({
  peca,
  x,
  y,
  tam,
  cor,
  giro,
  noB,
  // o torto de cada estrela; o B sorteia outro (semente + 1)
  semente: 101 + i * 7,
}));

// As tintas de cada cor do céu: a borda, o fio claro por dentro dela e o
// recheio — e o recheio das cruzinhas, que na rosa é mais forte que o da
// estrela (pequena e clara, ela sumia no fundo branco da foto).
const TINTA_DO_CEU = {
  azul: {
    borda: "azulBorda",
    fio: "azulFio",
    recheio: "azul",
    cruz: "azul",
    bordaDaCruz: "azulBorda",
  },
  rosa: {
    borda: "rosaBorda",
    fio: "rosaFio",
    recheio: "rosa",
    cruz: "rosaBrilho",
    bordaDaCruz: "rosaMeio",
  },
  amarelo: {
    borda: "amareloBorda",
    fio: "amareloFio",
    recheio: "amarelo",
    cruz: "amarelo",
    bordaDaCruz: "amareloBorda",
  },
};

// ---------- o diabrete ----------
// Quem dorme na Soneca para quem não tem a cortesia. Desenhado de frente,
// com o centro da cabeça em (0,0) — o mesmo sistema da Kuromi —, e
// depois deitado no travesseiro (em DEITADA). Nada nele é dela: a cabeça
// é redonda e sem capuz, os chifres são curtos e sem bolinha, as orelhas
// são de elfo, dos lados, e não há caveira na testa nem cílio no olho.
// Como a da Kuromi, em três quartos: a cara virada para baixo e para a
// esquerda, a orelha e o chifre de lá menores.
//
// ---------- a passada da aparência ----------
// As orelhas apontavam para cima e para o lado, e com a cabeça deitada a
// de lá virava orelha de gato em pé. Agora as duas saem de lado e um
// pouco para baixo (deitada, a de lá fica de lado e a de cá cai no
// travesseiro), com a dobra de dentro riscada. A cabeça ganhou o volume
// da Kuromi (sombra do lado longe da lua e o fio de luar do lado dela), e
// o olho fechado é meia-lua cheia, que afina nas pontas.
//
// ---------- a terceira passada: um personagem, e não uma bola ----------
// Mesmo com volume, ele era uma bola rosa com chifre — sem nada que
// dissesse quem é. Agora tem o que faz um diabinho de desenho:
//
//   o cabelo   roxo-escuro e VOLUMOSO: estufa bem além da cabeça, por
//              cima e dos lados (o dono pediu mais fofo, no mesmo estilo e
//              maior), com a franja em três mechas redondas varridas para
//              o lado de lá e um tico atrás da orelha de cá (a nuca, que
//              aparece na cabeça de lado); um fio de brilho em arco no
//              alto, e uma antena enrolada saindo do topo
//   os chifres pequenos e VERMELHOS, saindo do cabelo — preto no preto do
//              cabelo sumiria
//   as orelhas de elfo, finas, as duas saindo de lado; a de lá curta
//
// O que continua: a pele rosa-lilás, o olho fechado em meia-lua cheia (sem
// cílio, que é da Kuromi), a boca de ronco no quadro A e o dentinho no B.
const DIABRETE = {
  orelhas:
    "M -12.2 0 C -15 0.4 -17.6 1.6 -19.4 3.6 C -16.8 4.6 -14.2 4.8 -12 4.2 Z M 12.4 0.6 C 15.4 0 18.4 -0.2 21 0.4 C 19 2.8 15.6 4.6 12.2 5 Z",
  dobraDasOrelhas: "M -13 1.8 C -14.6 2.2 -16 2.8 -17.2 3.6 M 13.4 2 C 15.4 1.6 17.4 1.2 19 1.1",
  chifres:
    "M -9.8 -13 C -11.8 -16.2 -12 -19.6 -10.8 -22.6 C -8.8 -20.2 -6.8 -18.2 -5 -16.6 Z M 5.4 -16.6 C 7.4 -18.2 9.2 -20.2 11 -22.8 C 12 -19.6 11.6 -16.2 9.8 -13.4 Z",
  // o brilho de cada chifre, do lado da lua
  brilhoDosChifres:
    "M -10.4 -16.4 C -10.7 -18 -10.7 -19.6 -10.4 -21 M 10.5 -16.4 C 10.9 -18 11 -19.6 10.8 -21",
  cabeca:
    "M -12.5 1.5 C -12.5 -7.5 -7 -12.5 0 -12.5 C 7 -12.5 12.5 -7.5 12.5 1.5 C 12.5 8.5 7 12.5 0 12.5 C -7 12.5 -12.5 8.5 -12.5 1.5 Z",
  cabelo:
    "M -13.4 1.6 C -16.2 -4.4 -15.6 -11.6 -10.6 -15.4 C -6.6 -18.4 3.4 -18.6 8.4 -15.6 C 13.8 -12.4 16.4 -5.8 15 0.6 C 14.4 3.6 13.2 5.6 11.4 7 C 10.8 3.4 10 0.8 8.4 -1.6 C 7.6 -0.6 6.2 -0.2 4.8 -0.4 C 5.4 -2.4 4.6 -4.2 2.8 -5.2 C 1.8 -3.2 0.2 -2 -1.8 -1.8 C -1.4 -3.8 -2.6 -5.4 -4.6 -6 C -5.6 -4 -7.4 -3 -9.6 -2.8 C -10.8 -2.2 -12.4 -0.4 -13.4 1.6 Z",
  // a borda de baixo da franja, que faz sombra na testa: três mechas
  // redondas, varridas para o lado de lá
  franja:
    "M 11.4 7 C 10.8 3.4 10 0.8 8.4 -1.6 C 7.6 -0.6 6.2 -0.2 4.8 -0.4 C 5.4 -2.4 4.6 -4.2 2.8 -5.2 C 1.8 -3.2 0.2 -2 -1.8 -1.8 C -1.4 -3.8 -2.6 -5.4 -4.6 -6 C -5.6 -4 -7.4 -3 -9.6 -2.8 C -10.8 -2.2 -12.4 -0.4 -13.4 1.6",
  // o brilho do cabelo: um arco no alto, e a antena enrolada no topo,
  // virada para o lado de lá (do de cá, o Z do quadro A a cobria)
  brilhoDoCabelo: "M -10.4 -10.6 C -7.2 -14 -2.6 -15.2 1.8 -14.6",
  antena: "M -2.6 -17.8 C -2.2 -21.2 -5.6 -22.8 -7.2 -20.4 C -6 -21.4 -4.2 -21 -4.4 -19",
  olhos:
    "M -10.8 2.2 Q -8.6 5 -6.4 2.2 Q -8.6 3.6 -10.8 2.2 Z M -1.6 2 Q 1.6 5.9 4.8 2 Q 1.6 4.3 -1.6 2 Z",
  // o volume da cabeça e do cabelo: a elipse iluminada (o resto é sombra)
  // e a borda do luar
  luz: [-4.5, -4.5, 13.5, 14],
  bordaDaLuz: "M -12.5 1.5 C -12.5 -7.5 -7 -12.5 0 -12.5",
  luzNoCabelo: [-5, -11, 13, 9],
  bordaDaLuzNoCabelo: "M -13.4 1.6 C -16.2 -4.4 -15.6 -11.6 -10.6 -15.4",
  // as duas bocas da animação: aberta no quadro A (ronco), fechada com o
  // dentinho no B
  boca: "M -6 7 Q -4 8.8 -2 7",
  dente: "M -3.6 7.9 L -2.9 9.8 L -2.2 7.6 Z",
  bocaAberta: [-4, 8.2, 1.3, 1.5],
  // as bochechas: [x, y, rx, ry] — a de lá menor —, e os risquinhos
  bochechas: [
    [-10.2, 5.6, 1.6, 1.05],
    [4, 5.6, 2.2, 1.25],
  ],
  corada:
    "M -10.9 6.2 L -10.5 5.1 M -9.9 6.3 L -9.5 5.2 M 2.8 6.4 L 3.3 5 M 3.9 6.5 L 4.4 5.1 M 5 6.4 L 5.5 5",
};

// ---------- a mãozinha no cobertor ----------
// Quem dorme segura a borda do cobertor, à esquerda do queixo: uma luva
// redonda com dois riscos de dedo, dobrados por cima da borda. Ela é da
// cama, e não da cabeça — está em coordenadas da foto e incha junto com a
// cama no quadro B. A cor é a de quem dorme (branca para quem tem a
// cortesia, a pele do diabrete para o resto), e nada no desenho dela diz
// de quem é.
const MAOZINHA = {
  lugar: "translate(80.2 80.3) rotate(6)",
  forma:
    "M -2.2 0.4 C -2.4 -1.1 -1.3 -2 0 -2 C 1.3 -2 2.4 -1.1 2.2 0.4 C 2.1 1.4 1.3 1.9 0 1.9 C -1.3 1.9 -2.1 1.4 -2.2 0.4 Z",
  dedos: "M -0.75 0.4 L -0.75 1.7 M 0.7 0.4 L 0.7 1.7",
};

// ---------- o quarto ----------
// Tudo em coordenadas da foto, como o céu, e o quarto inteiro puxado um
// pouco para o canto (QUARTO_NO_CANTO).
//
// ---------- a terceira cama, e a que olha a referência de perto ----------
// As duas anteriores o dono achou feias, e a referência ampliada mostrava
// por quê:
//
//   o travesseiro dela é um TRAVESSEIRO — retangular, de lados um pouco
//     afundados e quatro pontas fofas, inclinado atrás da cabeça. O nosso
//     era uma forma embolotada;
//   a cabeça dela está DEITADA de lado, com a bochecha no travesseiro. A
//     nossa estava em pé demais e grande demais: parecia sentada atrás da
//     cama;
//   a cama dela é um morro fofo — o edredom sobe onde está o corpo e
//     desce até o queixo —, com a frente grossa e as pontas redondas (a
//     forma que o dono riscou em vermelho). A nossa era uma caixa de tampa
//     reta.
const QUARTO_NO_CANTO = "translate(1 2.5)";

// ---------- o traço do quarto: uma tinta, três grossuras ----------
// A cama tinha contorno azul-marinho de 1,3; o travesseiro, um fio claro
// de 1 que sumia no azul dele; a cabeça, preto puro de 0,7 (1,1 antes de
// deitar e encolher) — três desenhistas diferentes no mesmo adesivo. Na
// referência é UM traço: a mesma tinta escura em tudo o que é silhueta, na
// mesma grossura, e as linhas de dentro mais finas.
//
// Então é uma tinta só (`tinta`, o azul-marinho no matiz da pessoa) e três
// grossuras, em unidades da foto: `grosso` é o contorno de fora da cama e
// da cabeça, `medio` o do rosto, `fino` as costuras, o travesseiro e os
// detalhes. A cabeça é desenhada maior e depois encolhida
// (ESCALA_DA_CABECA), então o traço dela é dividido pela escala — senão
// ela sairia sempre mais fina que a cama.
//
// Na refação da cama, a gravação em alta mediu o traço da original: 1 de
// grossura, num azul-marinho CLARO (claridade 0,35). O de antes era 1,6 e
// quase preto, e a cama virava desenho de marcador grosso; os dois
// baixaram para o da referência. Só o capuz preto (e a caveira dele) usa
// uma tinta mais escura (`tintaEscura`): na clara, o contorno sumiria no
// preto.
const TRACO = { grosso: 1.05, medio: 0.9, fino: 0.65 };
const ESCALA_DA_CABECA = 0.64;
const naCabeca = (t) => r1(t / ESCALA_DA_CABECA);
const TRACO_DA_CABECA = {
  silhueta: naCabeca(1.1),
  rosto: naCabeca(0.85),
  olho: naCabeca(0.8),
  detalhe: naCabeca(0.5),
};

// A luz da lua no travesseiro: a grossura da faixa na borda da esquerda.
// Metade dela cai por dentro da forma (a outra o recorte joga fora), e o
// contorno cobre o começo — sobra perto de 1,2, como na referência.
const LUAR_NO_TRAVESSEIRO = 3.2;

// A borda branca de adesivo: a silhueta desfocada e cortada num nível
// baixo, o que engorda tudo por igual e com a quina REDONDA. A anterior
// engordava com `feMorphology`, que cresce em quadrado: a bolinha da
// orelha e a ponta do travesseiro ganhavam uma borda de canto vivo. Com
// desfoque 1 e o corte entre 3% e 7% de opacidade, a borda sai com ~1,7.
const ADESIVO = { desfoque: 1, corte: 30, nivel: -1 };
// ---------- a cabeça e o travesseiro, medidos na referência ----------
// Na primeira passada eles ficaram "fora": o travesseiro alto demais e
// quase reto, sobrando para o lado, e a cabeça deslocada para a direita,
// solta da cama. Medidos pela mesma grade da cama:
//
//   a cabeça tem o centro em (92.4, 75.7) e o queixo exatamente na borda
//     de cima da cama; deitada a 26°, a orelha direita da Kuromi deita
//     sobre o travesseiro e a esquerda fica de pé;
//   o travesseiro é comprido (depois medido de novo — ver TRAVESSEIRO), e fica ATRÁS
//     da cabeça inteira: a quina de cima à esquerda aparece em (79, 64),
//     na altura do alto do capuz; a de baixo à esquerda some atrás do
//     edredom; e as duas da direita saem do outro lado da cabeça, com a
//     orelha deitada por cima. Uma versão mais fina e mais baixa (35 por
//     13) deixava a cabeça EM CIMA dele, e o dono viu: "parece que tá no
//     pescoço".
//
// E a cabeça em si ficou grande demais para a cama (na escala 0.74, o
// capuz com as orelhas era mais alto que o edredom); o dono pediu menor.
// Na 0.64 ela desce um tico para o queixo continuar na borda da cama, e o
// travesseiro encolhe junto, atrás dela.
const CENTRO_DA_CABECA = [92.4, 75.7];
const DEITADA = `translate(${CENTRO_DA_CABECA.join(" ")}) rotate(26) scale(${ESCALA_DA_CABECA})`;
// O travesseiro: [comprimento, altura], e onde ele fica, inclinado.
//
// Na refação da cama ele foi medido de novo, na gravação em alta (8,9
// pixels por unidade da foto, contra 1,8 da imagem de 224): a ponta de
// cima à esquerda em (78, 67), a de cima à direita em (107,3, 80) e a
// borda da esquerda descendo até sumir atrás da cama em (72,8, 79,5). Ele
// é mais INCLINADO do que estava (24°, e não 18°), mais baixo (14, e não
// 17,5) e não passa tanto para a direita — o de antes sobrava quatro
// unidades além da ponta da referência.
const TRAVESSEIRO = { medida: [32.5, 14], lugar: "translate(90 80) rotate(24)" };

/**
 * Um travesseiro de verdade, em (0,0): um retângulo de lados um pouco
 * afundados e quatro pontas fofas, que passam um tico da quina — é a
 * ponta que faz ele ler como travesseiro, e não como almofada redonda.
 * Devolve o contorno e a borda por onde a lua bate (a da esquerda e o
 * começo da de cima, antes de inclinar).
 */
function travesseiro(w, h) {
  const [x, y] = [w / 2, h / 2];
  const r = Math.min(w, h) * 0.22;
  const p = h * 0.13;
  const q = r * 0.3;
  const n = (v) => r1(v);
  const d = [
    `M ${n(-x + r)} ${n(-y)}`,
    `Q 0 ${n(-y + p)} ${n(x - r)} ${n(-y)}`,
    `Q ${n(x + q)} ${n(-y - q)} ${n(x)} ${n(-y + r)}`,
    `Q ${n(x - p)} 0 ${n(x)} ${n(y - r)}`,
    `Q ${n(x + q)} ${n(y + q)} ${n(x - r)} ${n(y)}`,
    `Q 0 ${n(y - p)} ${n(-x + r)} ${n(y)}`,
    `Q ${n(-x - q)} ${n(y + q)} ${n(-x)} ${n(y - r)}`,
    `Q ${n(-x + p)} 0 ${n(-x)} ${n(-y + r)}`,
    `Q ${n(-x - q)} ${n(-y - q)} ${n(-x + r)} ${n(-y)} Z`,
  ].join(" ");
  const luz = [
    `M ${n(-x)} ${n(y - r)}`,
    `Q ${n(-x + p)} 0 ${n(-x)} ${n(-y + r)}`,
    `Q ${n(-x - q)} ${n(-y - q)} ${n(-x + r)} ${n(-y)}`,
    `Q ${n(-x * 0.4)} ${n(-y + p * 0.7)} 0 ${n(-y + p * 0.95)}`,
  ].join(" ");
  return { d, luz };
}
const FORMA_DO_TRAVESSEIRO = travesseiro(...TRAVESSEIRO.medida);
// a sombra da cabeça no travesseiro, em coordenadas dele (a cabeça fica em
// perto de (0,4; -4,9) ali): uma elipse um pouco para baixo e para a
// direita dela, que só aparece onde a cabeça não cobre
const SOMBRA_DA_CABECA = { cx: 3.4, cy: -2.2, rx: 10.5, ry: 6.4 };

// ---------- a cama, refeita da gravação ----------
// A cama já tinha sido decalcada da referência de 224 px, e o contorno
// batia — mas o dono olhou e disse que ela não lembrava a da referência.
// Posta ao lado da original, ampliada da gravação (8,9 pixels por unidade
// da foto, quase cinco vezes a imagem de 224), a diferença não era a
// forma geral, e sim o que faz a cara dela:
//
//   o traço     o contorno da original tem 1 de grossura, num azul-marinho
//               CLARO (claridade 0,35). O nosso tinha 1,6, quase preto — a
//               cama virava um desenho de marcador grosso
//   a luz       a lua é uma MEIA-LUA amarela chapada, colada no contorno:
//               começa fina em cima (perto de onde a cabeça encosta),
//               engorda para uns 2 na ponta esquerda e desce pela lateral
//               até quase o chão, afinando. Não é uma faixa de grossura
//               igual, e muito menos borrada
//   as faces    a lateral da esquerda é MAIS CLARA que o tampo, e a da
//               direita mais escura; a costura é um fio azul médio, fino
//   o que não   brilho de cetim, pesponto tracejado, sombra embaixo e
//   tem         sombra do queixo — enfeites nossos da passada anterior, que
//               faziam a cama ler como bala de goma. A original é chapada
//
// E o contorno, medido de novo em alta, corrige a forma onde a de 224
// errava: a de cima à esquerda é mais achatada (a nossa estufava 1,5 para
// fora), e a de baixo à direita é REDONDA — a nossa descia reta e fazia
// um canto cheio, até 2,7 abaixo da original.
//
// Os pontos são o MEIO do traço do contorno e da costura, em coordenadas
// da foto; as curvas passam por eles (Catmull-Rom), e as faces são
// montadas com os mesmos trechos — o tampo e as laterais encostam sem
// fresta.
/** Os `C` de uma curva que passa por todos os pontos, do primeiro ao último. */
function curvaPor(pts) {
  let d = "";
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [
      pts[Math.max(0, i - 1)],
      pts[i],
      pts[i + 1],
      pts[Math.min(pts.length - 1, i + 2)],
    ];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C ${r1(c1[0])} ${r1(c1[1])} ${r1(c2[0])} ${r1(c2[1])} ${r1(p2[0])} ${r1(p2[1])}`;
  }
  return d;
}
const de = ([x, y]) => `M ${x} ${y}`;
const aoContrario = (pts) => [...pts].reverse();
/** Um caminho aberto que passa por todos os pontos. */
const linhaPor = (pts) => `${de(pts[0])}${curvaPor(pts)}`;
// as duas pontas da costura, onde ela encosta no contorno, e a quina
const PONTA_ESQUERDA = [62.2, 88.8];
const PONTA_DIREITA = [98.6, 92.6];
const QUINA = [81.1, 98.8];
const FUNDO = [81.3, 106];
// a borda de cima: da ponta esquerda da costura, pelo arco, até a direita
// (o trecho de 88 a 94 fica atrás da cabeça)
const BORDA_DE_CIMA = [
  PONTA_ESQUERDA,
  [63.1, 87],
  [64.7, 85],
  [66, 83.8],
  [68, 82.4],
  [70, 81.5],
  [72, 80.8],
  [74, 80.2],
  [76, 80],
  [78, 79.8],
  [80, 79.9],
  [82, 80.2],
  [84, 80.7],
  [86, 81.2],
  [88, 82],
  [91, 83.8],
  [94.1, 86],
  [96.2, 88.2],
  [97.5, 90],
  PONTA_DIREITA,
];
// a costura: da esquerda até a quina, e da quina até a direita
const COSTURA_ESQUERDA = [
  PONTA_ESQUERDA,
  [64.5, 90.5],
  [67.5, 92.8],
  [70.5, 94.8],
  [73.5, 96.5],
  [76.5, 97.7],
  [79.5, 98.5],
  QUINA,
];
const COSTURA_DIREITA = [
  QUINA,
  [84, 98.2],
  [87, 97.4],
  [90, 96.5],
  [93, 95.4],
  [95.8, 93.9],
  PONTA_DIREITA,
];
// as bordas de baixo: da direita até o fundo, e do fundo até a esquerda
const BORDA_DE_BAIXO_DIREITA = [
  PONTA_DIREITA,
  [98.7, 94],
  [98.7, 96],
  [98.4, 98],
  [97.4, 99.9],
  [96, 101],
  [94, 102.3],
  [92, 103.5],
  [90, 104.2],
  [88, 105],
  [86, 105.5],
  [84, 105.8],
  FUNDO,
];
const BORDA_DE_BAIXO_ESQUERDA = [
  FUNDO,
  [79, 105.9],
  [77, 105.6],
  [75, 105],
  [73, 104.3],
  [71, 103.6],
  [69, 102.6],
  [67, 101.4],
  [65.5, 100.1],
  [64.2, 99],
  [63.2, 98],
  [62.3, 96.9],
  [61.4, 95.6],
  [60.9, 94.3],
  [60.8, 93],
  [61.1, 91.6],
  [61.5, 90.3],
  PONTA_ESQUERDA,
];
// ---------- a luz da lua ----------
// A borda de DENTRO da meia-lua amarela, medida coluna a coluna (em cima)
// e linha a linha (na ponta esquerda): da ponta fina em cima, onde ela
// some perto da cabeça, até a ponta fina embaixo, na lateral. A borda de
// fora é o próprio contorno — o caminho volta por fora da cama, e o
// recorte (`-pufe`) deixa só o que está dentro dela.
const DENTRO_DA_LUZ = [
  [79.6, 80.6],
  [77.5, 81.2],
  [75.5, 81.9],
  [73.5, 82.8],
  [71.5, 83.8],
  [69.5, 84.8],
  [67.5, 86],
  [65.8, 87.4],
  [64.6, 89],
  [64, 91],
  [63.8, 93],
  [63.6, 95],
  [63.6, 96.8],
  [64.2, 98.3],
  [65, 99.2],
];

const QUARTO = {
  tampo: `${linhaPor(BORDA_DE_CIMA)}${curvaPor(aoContrario(COSTURA_DIREITA))}${curvaPor(aoContrario(COSTURA_ESQUERDA))} Z`,
  frenteEsquerda: `${linhaPor(COSTURA_ESQUERDA)} L ${FUNDO.join(" ")}${curvaPor(BORDA_DE_BAIXO_ESQUERDA)} Z`,
  frenteDireita: `${linhaPor(COSTURA_DIREITA)}${curvaPor(BORDA_DE_BAIXO_DIREITA)} L ${QUINA.join(" ")} Z`,
  // o contorno de fora e as costuras por dentro, finas
  contorno: `${linhaPor(BORDA_DE_CIMA)}${curvaPor(BORDA_DE_BAIXO_DIREITA)}${curvaPor(BORDA_DE_BAIXO_ESQUERDA)} Z`,
  costuras: `${linhaPor(COSTURA_ESQUERDA)}${curvaPor(COSTURA_DIREITA)} M ${QUINA.join(" ")} L ${FUNDO.join(" ")}`,
  // o ponto de onde a cama incha no quadro B: o fundo
  fundo: FUNDO,
  // a meia-lua: por dentro, pela borda medida; e de volta por fora da
  // cama, largo, para o recorte aparar
  luz: `${linhaPor(DENTRO_DA_LUZ)} L 57 103 L 55 84 L 66 75 L 80 76 Z`,
};

// ---------- a animação, medida na gravação da original ----------
// O dono gravou a tela com a moldura original se mexendo, e a gravação
// foi separada quadro a quadro. A animação é de DOIS desenhos, trocados
// a seco (sem transição) a cada 1,2 s — o ciclo é de 2,4 s:
//
//   quadro A  dois Z; a cabeça mais baixa e inclinada; a boca aberta,
//             roncando. É o quadro da imagem parada da referência, e por
//             isso é também o da moldura parada.
//   quadro B  três Z em diagonal, do alto da cabeça para cima e para a
//             esquerda; a cabeça um pouco levantada e mais reta; a boca
//             fechada.
//
// E o céu troca junto: no B cada peça tem a segunda pose (ver "e o céu
// SE MEXE"). Uma passada anterior leu a mesma gravação e deu o céu como
// parado; outra, feita sem a gravação, mexia tudo devagar (estrelas
// piscando, lua balançando, Z flutuando). Não é nenhuma das duas: é o
// desenho inteiro trocado a seco, como animação feita à mão.
//
// Os Z: [x, y, altura, giro], na diagonal medida nos dois quadros, a
// partir do alto da cabeça — por cima da orelha direita da Kuromi, que
// deita sobre o travesseiro. Quando a cabeça encolheu, eles ficaram
// soltos no ar, e o dono pediu mais perto: a mesma diagonal, descida e
// puxada para a esquerda até o Z de baixo quase encostar na orelha (no
// B, que levanta a cabeça, um pouco menos).
const CICLO = "2.4s";
const ZZ_A = [
  [98.5, 53.5, 6.4, -10],
  [102, 63, 6.4, -10],
];
const ZZ_B = [
  [93.5, 47, 6, -12],
  [98.5, 54.5, 6, -12],
  [102.5, 62, 6, -12],
];
// o quadro B levanta e endireita a cabeça em volta do centro dela
const CABECA_NO_B = { sobe: "0 -1", gira: `-3 ${CENTRO_DA_CABECA.join(" ")}` };
// e a cama respira junto: na gravação, o contorno inteiro dela se mexe
// entre os dois quadros — no B ela incha um pouco, a partir do fundo
const CAMA_NO_B = "1.03 1.05";

/** Um Z de altura `h`, em (0,0). */
function letraZ(h) {
  const w = h * 0.82;
  const t = h * 0.3;
  const pts = [
    [0, 0],
    [w, 0],
    [w, t],
    [t * 1.3, h - t],
    [w, h - t],
    [w, h],
    [0, h],
    [0, h - t],
    [w - t * 1.3, t],
    [0, t],
  ];
  return `M ${pts.map(([x, y]) => `${r1(x - w / 2)} ${r1(y - h / 2)}`).join(" L ")} Z`;
}

/**
 * O desenho de cada moldura. A chave é o `id` de `lib/molduras.js`, e
 * quem guarda que as duas listas não divergem é o
 * `molduras-desenho.test.jsx`, que manda desenhar cada id do catálogo e
 * cobra que saia alguma coisa.
 *
 * Não é exportado de propósito: este arquivo exporta um COMPONENTE, e
 * misturar dados e componente no mesmo módulo quebra o recarregamento
 * rápido do Vite (o lint avisa). Quem quiser conferir a lista desenha.
 *
 * Cada uma recebe `{ idFiltro }` porque um `<filter>` precisa de id
 * único no documento: dois avatares com Neon na mesma tela
 * compartilhariam o desfoque do primeiro.
 */
// ============================================================
// ---------- o vampiro ----------
// ============================================================
// Pedida com uma referência só: uma moldura gótica de nanquim, retrato
// em pé, com um morcego-demônio de asas abertas no alto, cabelos longos
// escorrendo pelos dois lados (pretos e vermelhos, com rostos de
// vampiras escondidos neles), caveiras chorando sangue nos cantos de
// baixo e um morcego de asas abertas embaixo, no meio.
//
// Os rostos não entram: a 84px a lateral da moldura tem uns 20px, e um
// rosto ali vira mancha. O que fica deles são os OLHOS — pares vermelhos
// espiando de dentro do cabelo, que é o que se lê de longe na referência.
//
// ---------- as cores ----------
// O cabelo vermelho segue a cor da moldura (o vermelho do app, para
// quem não escolheu outra) — é a massa de cor da moldura, como as flores
// da Árvore. Os olhos e o sangue são SEMPRE vermelhos: olho de vampiro
// azul não é vampiro. Saem do `--gold`, como o tronco da Árvore, com o
// matiz preso no vermelho. O preto do nanquim é preto de verdade, com
// um fio da tinta do tema por fora para não sumir no fundo escuro.
const SANGUE = {
  vivo: "oklch(from var(--gold) 0.6 0.23 27)",
  escuro: "oklch(from var(--gold) 0.38 0.15 25)",
  brilho: "oklch(from var(--gold) 0.78 0.16 30)",
  membrana: "oklch(from var(--gold) 0.3 0.11 22)",
  ouro: "oklch(from var(--gold) 0.9 0.17 88)",
  membranaFunda: "oklch(from var(--gold) 0.16 0.05 20)",
};
// o osso das caveiras: o branco, a sombra e as linhas do relevo
const OSSO = {
  claro: "color-mix(in oklch, #000 7%, #fff)",
  sombra: "color-mix(in oklch, #000 32%, #fff)",
  linha: "color-mix(in oklch, #000 48%, #fff)",
};
// o pelo dos morcegos: o chumbo do lado da luz
const PELO = {
  luz: "color-mix(in oklch, #000 66%, #fff)",
  meio: "color-mix(in oklch, #000 86%, #fff)",
};
// o metal dos broches: prata escurecida, sem cor escrita à mão
const METAL = {
  claro: "color-mix(in oklch, #000 12%, #fff)",
  meio: "color-mix(in oklch, #000 45%, #fff)",
  escuro: "color-mix(in oklch, #000 78%, #fff)",
};
// ---------- os broches ----------
// No alto de cada lado, onde o cabelo nasce e a ponta da asa termina, um
// camafeu de prata com uma pedra vermelha e uma gota pendurada: ele
// "prende" o cabelo à asa. Sem ele, o alto das mechas terminava num toco
// redondo solto no canto. Coordenadas do broche esquerdo; o direito é o
// espelho.
//
// A primeira versão tinha uma filigrana de lóbulos pontudos em volta, e
// uma estrelinha que piscava na pedra: de longe, as duas liam como
// ESTRELAS nas pontas da moldura, e não como joia. Agora é oval e liso,
// com um aro de contas e dois arabescos de prata dos lados.
const BROCHE = {
  lugar: "translate(-3.6 -9.6) scale(1.18)",
  // os arabescos: um caracol de prata de cada lado do engaste
  arabescos:
    "M 2.4 -1.4 C 4.6 -2.2 5.8 0.2 4.6 1.6 C 3.8 2.5 2.6 1.8 3.2 0.9 M -2.4 -1.4 C -4.6 -2.2 -5.8 0.2 -4.6 1.6 C -3.8 2.5 -2.6 1.8 -3.2 0.9 M -1.2 -3.4 C -0.8 -4.8 0.8 -4.8 1.2 -3.4",
  // a gota pendurada embaixo, numa correntinha
  corrente: "M 0 3.4 Q 0.3 4.6 0 5.8",
  gota: "M 0 5.6 C 1 6.8 1.3 8 0 9.2 C -1.3 8 -1 6.8 0 5.6 Z",
};
const NANQUIM = {
  fill: "#000",
  stroke: "var(--ink)",
  // fino: com 0,45 o contorno claro pesava no tema escuro e a moldura
  // inteira lia como adesivo recortado
  strokeWidth: 0.34,
  strokeLinejoin: "round",
};
// o cabelo: o preto, a cor da moldura e o fio de luz dela
const CABELO = {
  preto: "#000",
  cor: A,
  luz: `color-mix(in oklch, ${A} 72%, #fff)`,
  escuro: `color-mix(in oklch, ${A} 45%, #000)`,
  // o meio-tom: no tema escuro o acento é mais claro, e sem ele o degradê
  // ia do escuro direto para um vermelho quase rosa
  fundo: `color-mix(in oklch, ${A} 72%, #000)`,
  contorno: `color-mix(in oklch, ${A} 40%, #000)`,
};

/**
 * A asa direita de um morcego, com o ombro em (0, 0) — desenhada como as
 * da referência, e não como o morcego de clip-art: o braço sobe em dois
 * ossos (cotovelo e punho), do punho sai a garra do polegar e os quatro
 * dedos se abrem em leque, e a membrana entre eles é recortada em arcos
 * FUNDOS. A esquerda é a mesma, espelhada.
 */
const ASA = (() => {
  const punho = [22, -14];
  // as pontas dos dedos, de fora para dentro, e o pé (onde a membrana
  // encosta no corpo)
  const pontas = [
    [38.5, -6],
    [35, 4.5],
    [26.5, 10],
    [15.5, 9.5],
  ];
  const pe = [2, 6];
  // o arco da membrana entre duas pontas: o meio do caminho, puxado para
  // o punho — é o recorte que faz a asa ser de morcego
  //
  // Cúbico, e não quadrático, e torto de propósito: o arco cede mais
  // perto do dedo de fora do que do de dentro, como a membrana de
  // verdade, que estica de um osso e folga no outro. Simétrico, cada
  // vão lia como um "V" de régua.
  const arco = ([x0, y0], [x1, y1], fundo) => {
    const puxa = ([x, y], f) => [r1(x + (punho[0] - x) * f), r1(y + (punho[1] - y) * f)];
    const c1 = puxa([x0 + (x1 - x0) * 0.3, y0 + (y1 - y0) * 0.3], fundo * 1.25);
    const c2 = puxa([x0 + (x1 - x0) * 0.72, y0 + (y1 - y0) * 0.72], fundo * 0.85);
    return `C ${c1.join(" ")} ${c2.join(" ")} ${x1} ${y1}`;
  };
  const borda = [...pontas, pe];
  let forma =
    "M 0 -2.6 C 2.6 -8.2 6.2 -11.6 10.6 -11.8 C 15 -12 18.6 -14 22 -14.2 C 27 -14 33.6 -10.4 38.5 -6";
  for (let i = 1; i < borda.length; i++)
    forma += ` ${arco(borda[i - 1], borda[i], i === borda.length - 1 ? 0.22 : 0.3)}`;
  forma += " Q 0.4 2 0 -2.6 Z";
  // os dedos, levemente curvos (o meio do osso cede para trás)
  const dedos = pontas
    .slice(1)
    .map(([x, y]) => {
      // o meio do osso cede para trás, na perpendicular dele
      const [dx, dy] = [x - punho[0], y - punho[1]];
      const L = Math.hypot(dx, dy);
      const mx = (punho[0] + x) / 2 + (dy / L) * 2.2;
      const my = (punho[1] + y) / 2 - (dx / L) * 2.2;
      return `M ${punho[0]} ${punho[1]} Q ${r1(mx)} ${r1(my)} ${x} ${y}`;
    })
    .join(" ");
  // o osso do braço, um fio claro correndo no bordo de ataque
  const braco = "M 0.6 -2.8 C 3 -8 6.4 -11 10.6 -11.2 C 15 -11.4 18.6 -13.4 22 -13.6";
  // ---------- a hachura ----------
  // As dobras da membrana, como o nanquim da referência: em cada vão
  // entre dois dedos, três arcos de um dedo ao outro, cedendo para o
  // punho. De perto dão a textura; a 36px somem no preto, que é o certo.
  const naReta = ([x0, y0], [x1, y1], t) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
  let dobras = "";
  for (let i = 0; i < borda.length - 1; i++) {
    const a = i === borda.length - 2 ? [6, -8] : punho;
    for (const t of [0.42, 0.62, 0.8]) {
      const p0 = naReta(punho, borda[i], t);
      const p1 = naReta(a, borda[i + 1], t);
      dobras += ` M ${r1(p0[0])} ${r1(p0[1])} ${arco(p0, p1.map(r1), 0.12)}`;
    }
  }
  // ---------- as veias ----------
  // Da referência de anatomia: a membrana é pele, com veias finas que
  // saem dos ossos e se ramificam. Em cada dedo, três ramos para o lado
  // de dentro da asa, cada um com uma forquilha na ponta.
  let veias = "";
  for (const pt of pontas.slice(1)) {
    const [dx, dy] = [pt[0] - punho[0], pt[1] - punho[1]];
    const L = Math.hypot(dx, dy);
    const [nx, ny] = [-dy / L, dx / L];
    for (const t of [0.32, 0.56, 0.78]) {
      const [x, y] = naReta(punho, pt, t);
      const [ex, ey] = [x - nx * 2.6 + (dx / L) * 0.8, y - ny * 2.6 + (dy / L) * 0.8];
      veias += ` M ${r1(x)} ${r1(y)} Q ${r1(x - nx * 1.2)} ${r1(y - ny * 1.4)} ${r1(ex)} ${r1(ey)}`;
      veias += ` M ${r1(ex)} ${r1(ey)} l ${r1(-nx * 0.9 + (dx / L) * 0.6)} ${r1(-ny * 0.9 + (dy / L) * 0.6)}`;
      veias += ` M ${r1(ex)} ${r1(ey)} l ${r1(-nx * 0.9 - (dx / L) * 0.6)} ${r1(-ny * 0.9 - (dy / L) * 0.6)}`;
    }
  }
  // os nós dos dedos (no meio de cada osso) e o do punho
  const nos = [punho, ...pontas.slice(1).map((pt) => naReta(punho, pt, 0.55))]
    .map(([x, y], i) => pingo(x, y, i === 0 ? 1 : 0.6))
    .join(" ");
  return {
    forma,
    dedos,
    nos,
    veias: veias.trim(),
    braco,
    dobras: dobras.trim(),
    // a garra do polegar, no punho, apontando para a frente (para cima,
    // ela passava do alto da moldura e saía cortada)
    garra:
      "M 21.4 -14 Q 24.2 -14.8 25.6 -16.6 Q 24.2 -14.2 22.6 -13.1 Z" +
      // e uma unha em cada ponta de dedo, virada para trás
      pontas
        .slice(1)
        .map(([x, y]) => ` M ${x} ${y} q 0.9 0.6 0.5 1.8 q -0.3 -0.9 -1.1 -1.2 Z`)
        .join(""),
  };
})();

/**
 * Pelo em tufos curvos, num arco em volta de (cx, cy): cada tufo sai do
 * raio de dentro, enrola até a ponta no raio de fora e volta — sempre em
 * curva, como uma pincelada de nanquim. O zigue-zague de retas que a
 * primeira versão usava lia como serrote. Ângulos em graus, 0 à direita
 * e 90 para baixo (o eixo y do SVG).
 */
function tufos(cx, cy, r1i, r2, a0, a1, n, enrola = 0.35) {
  const p = (r, g) => {
    const a = (g * Math.PI) / 180;
    return `${r1(cx + r * Math.cos(a))} ${r1(cy + r * Math.sin(a))}`;
  };
  const passo = (a1 - a0) / n;
  let d = `M ${p(r1i, a0)}`;
  for (let i = 0; i < n; i++) {
    const v = a0 + i * passo;
    const ponta = v + passo * (0.5 + enrola * 0.5);
    d += ` Q ${p((r1i + r2) * 0.56, v + passo * 0.05)} ${p(r2, ponta)}`;
    d += ` Q ${p(r1i * 1.04, v + passo * 0.75)} ${p(r1i, v + passo)}`;
  }
  return d;
}

// O morcego-demônio do alto, em coordenadas próprias (a cabeça em 0, 0):
// orelhas grandes com o miolo vermelho, o pelo eriçado nas bochechas e
// numa gola atrás da cabeça, o focinho achatado de morcego e a boca
// rosnando — presas em cima e embaixo, e uma gota pendendo de uma delas.
const DEMONIO = {
  lugar: "translate(50 -6.5)",
  asas: { ombro: 7.2, escala: 1.12 },
  escala: 0.95,
  // a gola: tufos curvos enrolando para fora, por baixo da cabeça
  gola: `${tufos(0, -0.5, 8, 12.2, 8, 172, 9)} Z`,
  // a cabeça inteira em curva: as orelhas são folhas (incham por fora,
  // afundam por dentro), as bochechas são tufos e o queixo afina em arco
  cabeca:
    "M 0 -9.6 Q 2.6 -10.3 4 -8.6 C 6 -11.4 8.6 -15 11 -17.6 C 10.7 -13.4 9.8 -8.6 7.4 -4.6 Q 9.6 -3.8 8.6 -2.2 Q 10 -0.8 8.4 0.3 Q 9.4 2 7.2 2.6 C 6 6.2 3 8.8 0 9.6 C -3 8.8 -6 6.2 -7.2 2.6 Q -9.4 2 -8.4 0.3 Q -10 -0.8 -8.6 -2.2 Q -9.6 -3.8 -7.4 -4.6 C -9.8 -8.6 -10.7 -13.4 -11 -17.6 C -8.6 -15 -6 -11.4 -4 -8.6 Q -2.6 -10.3 0 -9.6 Z",
  // o miolo das orelhas, em folha, e a dobra dentro dele
  orelhas:
    "M -9.7 -15.4 C -8.6 -12 -6.8 -9.6 -5.1 -8.1 Q -6.5 -7.1 -6.9 -5.5 C -8.6 -8.4 -9.6 -11.6 -9.7 -15.4 Z M 9.7 -15.4 C 8.6 -12 6.8 -9.6 5.1 -8.1 Q 6.5 -7.1 6.9 -5.5 C 8.6 -8.4 9.6 -11.6 9.7 -15.4 Z",
  dobrasDasOrelhas: "M -8.8 -12.8 Q -8.2 -9.8 -6.9 -7.6 M 8.8 -12.8 Q 8.2 -9.8 6.9 -7.6",
  // o trago: a lingueta de pele na entrada da orelha (referência de
  // anatomia de morcego)
  tragos:
    "M -5.7 -6.2 C -6.4 -7.4 -6.2 -8.9 -5.4 -9.6 C -5 -8.6 -5 -7.3 -5.7 -6.2 Z M 5.7 -6.2 C 6.4 -7.4 6.2 -8.9 5.4 -9.6 C 5 -8.6 5 -7.3 5.7 -6.2 Z",
  // o nariz em folha, em pé sobre o focinho curto de "buldogue" do
  // morcego-vampiro
  folha: "M 0 -2.2 C 0.55 -1.6 0.62 -0.7 0 0 C -0.62 -0.7 -0.55 -1.6 0 -2.2 Z",
  // o tufo de pelo no alto da testa, entre as orelhas
  topete:
    "M -3.2 -8 Q -2.4 -7.6 -2 -6.5 Q -1.6 -7.8 -0.9 -8.6 Q -0.3 -7.6 0 -6.7 Q 0.3 -7.6 0.9 -8.6 Q 1.6 -7.8 2 -6.5 Q 2.4 -7.6 3.2 -8",
  sobrancelhas: "M -6.8 -5 Q -4 -4.5 -0.9 -2.2 M 6.8 -5 Q 4 -4.5 0.9 -2.2",
  focinho: "M -1.5 0.1 Q 0 -1.1 1.5 0.1 Q 0.7 1.2 0 0.9 Q -0.7 1.2 -1.5 0.1 Z",
  boca: "M -4.1 2.5 Q -2 3.5 0 2.7 Q 2 3.5 4.1 2.5 Q 3.3 7.4 0 8 Q -3.3 7.4 -4.1 2.5 Z",
  lingua: [0, 6.5, 1.8, 0.9],
  // as presas em curva, levemente viradas para dentro
  presas:
    "M -3.2 2.8 Q -2.8 5 -2.3 6.9 Q -2 4.8 -1.6 3.1 Z M 3.2 2.8 Q 2.8 5 2.3 6.9 Q 2 4.8 1.6 3.1 Z M -1.2 3 Q -1 3.8 -0.8 4.3 Q -0.6 3.6 -0.4 2.9 Z M 0.4 2.9 Q 0.6 3.6 0.8 4.3 Q 1 3.8 1.2 3 Z M -2.1 7.5 Q -1.9 6.4 -1.6 5.5 Q -1.3 6.6 -1.1 7.7 Z M 2.1 7.5 Q 1.9 6.4 1.6 5.5 Q 1.3 6.6 1.1 7.7 Z",
  gota: [-2.4, 7.6],
  pelo: "M -5.4 -6.2 q 0.5 0.4 0.6 1 M -4.4 -6.8 q 0.4 0.5 0.5 1.1 M 4.4 -6.8 q -0.4 0.5 -0.5 1.1 M 5.4 -6.2 q -0.5 0.4 -0.6 1 M -6.6 0.8 q 0.6 0 1 0.4 M -6.2 2.2 q 0.5 -0.1 0.9 0.2 M 6.6 0.8 q -0.6 0 -1 0.4 M 6.2 2.2 q -0.5 -0.1 -0.9 0.2 M -4.8 4.2 q 0.5 0.2 0.7 0.6 M 4.8 4.2 q -0.5 0.2 -0.7 0.6",
};

/** "x y largura, x y largura, …" → [[x, y, largura], …]: um fio por linha. */
const pontos = (txt) => txt.split(",").map((p) => p.trim().split(/\s+/).map(Number));

// ---------- o cabelo ----------
// Os fios da primeira versão eram desenhados um a um, cada qual com a
// sua onda — e liam como labaredas soltas, não como cabelo. Cabelo é
// MECHA: os fios nascem juntos debaixo da asa, descem ondulando no mesmo
// compasso e se abrem para fora conforme descem, afinando nas pontas.
// Por isso eles são gerados por uma regra só, cada fio com o seu
// deslocamento, e a onda é a mesma para todos.
//
// Cada mecha: [cor, x da raiz, y da raiz, y da ponta, largura, amplitude,
// fase]. Nenhum ponto passa para dentro da foto: o x é contido para a
// borda de dentro do fio parar antes do 0.
const ONDA = 34;
/** Um fio de cabelo, já como forma fechada. */
function mecha(x0, y0, y1, larg, amp, fase) {
  const pts = [];
  for (let y = y0; y <= y1; y += 1.5) {
    const t = (y - y0) / (y1 - y0);
    // a mecha abre para fora conforme desce, e a onda cresce com ela
    const abre = 7 * t;
    const onda = amp * (0.45 + 0.55 * t) * Math.sin((2 * Math.PI * (y - y0)) / ONDA + fase);
    // cheia desde a raiz (afinada lá em cima, a ponta subia como chama),
    // engrossando até o meio e afinando só para baixo
    const corpo =
      t < 0.4
        ? 0.62 + 0.38 * (t / 0.4)
        : Math.pow(Math.cos(((t - 0.4) / 0.6) * Math.PI * 0.5), 0.8);
    const w = 0.3 + larg * corpo;
    const x = Math.min(x0 - abre + onda, -0.7 - w / 2);
    pts.push([r1(x), r1(y), r2(w)]);
  }
  return pincelada(pts);
}
const MECHAS = [
  // o fundo: as massas pretas
  ["preto", -5, -8, 98, 8.5, 4.5, 0],
  ["preto", -7.5, -7, 92, 7, 5, 0.5],
  ["preto", -3, -6, 84, 5, 3.6, -0.3],
  // a cor: as mechas vermelhas, com volume
  ["cor", -7, -7.5, 94, 6, 5, 0.2],
  ["cor", -3.5, -6.5, 88, 4.6, 4.2, -0.15],
  ["cor", -8, -6, 90, 4.2, 5.4, 0.7],
  // os fios pretos por cima, que separam as mechas
  ["preto", -6, -6, 90, 1.6, 4.6, 0.05],
  ["preto", -7.5, -4, 86, 1.3, 5.2, 0.45],
  ["preto", -2.5, -2, 80, 1.1, 3.4, -0.4],
  // o brilho
  ["luz", -7, -3, 70, 0.8, 4.8, 0.15],
  ["luz", -9, 2, 74, 0.6, 5.4, 0.62],
  ["luz", -3.6, 4, 62, 0.55, 3.8, -0.2],
].map(([cor, ...args]) => [cor, mecha(...args)]);

// os redemoinhos de cabelo em volta da caveira, como as labaredas
// vermelhas da referência
const CACHOS = [
  ["cor", "-20 88 1, -24 98 3.4, -19 110 4, -10 116 3.2, -2 113 2, -3 107 1.2, -7 106 0.5"],
  ["preto", "-15 92 0.8, -21 104 2.4, -15 114 2, -7 118 1.2, -1 117 0.4"],
].map(([cor, pts]) => [cor, pontos(pts)]);
// as brasas que sobem da aura: [x, y de onde nasce, quanto sobe,
// duração, atraso]. Todas por fora da foto (x de -22 a -6).
const BRASAS = [
  [-16, 84, 30, "3.4s", "0s"],
  [-21, 62, 26, "4.1s", "1.2s"],
  [-9, 50, 22, "3s", "2.3s"],
  [-19, 36, 28, "3.8s", "0.6s"],
  [-12, 74, 34, "4.6s", "1.9s"],
];
// os olhos que espiam do cabelo: [x, y, giro, atraso da piscada]
const ESPIOES = [
  [-11.5, 40, -12, "0s"],
  [-12.5, 68, 10, "2.1s"],
];
// a hachura das caveiras, nas duas direções (a cruzada é a soma)
const RISCOS_DO_OSSO = {
  a: linhas(-1.3, -1.6, 1.3, 1.7, 0.075, 52),
  b: linhas(-1.3, -1.6, 1.3, 1.7, 0.075, -48),
};
// a caveira do canto esquerdo: [x, y, escala, giro]
const CAVEIRA_DO_CANTO = [-10, 103, 6, -12];
// ---------- a caveirinha ----------
// Refeita com as regras dos guias de desenho de crânio (vistas na
// pesquisa de referências):
//   - o rosto em TERÇOS iguais: do alto do crânio à linha da sobrancelha,
//     dela à base do nariz, e da base do nariz ao queixo (aqui, de -1,5 a
//     -0,5, a 0,5 e a 1,5);
//   - as órbitas SENTADAS na linha da sobrancelha, fundas e afinando para
//     baixo, como gota, com uma órbita de distância entre elas;
//   - a cavidade do nariz como pera de ponta-cabeça, mais larga embaixo;
//   - as maçãs (o arco zigomático) saindo do canto de fora das órbitas
//     para fora e para baixo, e voltando ao maxilar: é a parte mais larga
//     do rosto, e é ela que tira o desenho do "emoji de caveira";
//   - os dentes seguindo o arco da arcada, cada um com o seu volume.
// A versão anterior tinha cabeça redonda, órbitas pequenas e o rosto
// achatado embaixo — lia como figurinha. Coordenadas de tamanho 1,
// centradas no meio do crânio.
/**
 * Linhas paralelas cobrindo a caixa (x0, y0)–(x1, y1), a cada `passo`, no
 * ângulo dado: a hachura desenhada risco a risco. Um `<pattern>` faria o
 * mesmo com menos texto, mas em células tão pequenas o navegador deixa
 * frestas entre elas e o risco sai picotado.
 */
function linhas(x0, y0, x1, y1, passo, graus) {
  const a = (graus * Math.PI) / 180;
  const [dx, dy] = [Math.cos(a), Math.sin(a)];
  const [nx, ny] = [-dy, dx];
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  const raio = Math.hypot(x1 - x0, y1 - y0) / 2;
  let d = "";
  for (let t = -raio; t <= raio; t += passo) {
    const [px, py] = [cx + nx * t, cy + ny * t];
    d += `M ${r2(px - dx * raio)} ${r2(py - dy * raio)} L ${r2(px + dx * raio)} ${r2(py + dy * raio)} `;
  }
  return d.trim();
}

const CRANIO = (() => {
  // a sutura coronal: a costura em zigue-zague no alto do crânio
  let sutura = "M -0.86 -0.98";
  for (let i = 1; i <= 12; i++) {
    const x = -0.86 + (1.72 * i) / 12;
    const y = -0.98 - 0.22 * (1 - (x / 0.9) ** 2);
    sutura += ` Q ${r2(x - 0.07)} ${r2(y + (i % 2 ? 0.07 : -0.07))} ${r2(x)} ${r2(y)}`;
  }
  return {
    cabeca:
      "M 0 -1.5 C 0.68 -1.5 1.16 -1.05 1.15 -0.42 C 1.14 -0.12 1.06 0.02 1 0.08 C 1.1 0.16 1.12 0.32 1.02 0.4 C 0.9 0.48 0.76 0.5 0.66 0.6 C 0.6 0.66 0.56 0.74 0.52 0.84 L -0.52 0.84 C -0.56 0.74 -0.6 0.66 -0.66 0.6 C -0.76 0.5 -0.9 0.48 -1.02 0.4 C -1.12 0.32 -1.1 0.16 -1 0.08 C -1.06 0.02 -1.14 -0.12 -1.15 -0.42 C -1.16 -1.05 -0.68 -1.5 0 -1.5 Z",
    // a mandíbula entreaberta: os ângulos largos atrás, o queixo embaixo
    mandibula:
      "M -0.52 0.88 C -0.68 0.9 -0.74 0.98 -0.72 1.1 C -0.7 1.26 -0.54 1.4 -0.28 1.47 Q 0 1.53 0.28 1.47 C 0.54 1.4 0.7 1.26 0.72 1.1 C 0.74 0.98 0.68 0.9 0.52 0.88 Q 0 0.96 -0.52 0.88 Z",
    orbitas:
      "M -0.96 -0.38 C -0.86 -0.62 -0.5 -0.62 -0.3 -0.42 C -0.2 -0.3 -0.24 0 -0.32 0.12 C -0.42 0.26 -0.64 0.28 -0.8 0.16 C -0.95 0.04 -1 -0.2 -0.96 -0.38 Z M 0.96 -0.38 C 0.86 -0.62 0.5 -0.62 0.3 -0.42 C 0.2 -0.3 0.24 0 0.32 0.12 C 0.42 0.26 0.64 0.28 0.8 0.16 C 0.95 0.04 1 -0.2 0.96 -0.38 Z",
    // a borda de baixo das órbitas, onde o osso pega a luz
    bordaDasOrbitas: "M -0.92 0.06 Q -0.66 0.36 -0.34 0.14 M 0.92 0.06 Q 0.66 0.36 0.34 0.14",
    nariz:
      "M 0 0.12 C -0.06 0.16 -0.18 0.34 -0.18 0.44 C -0.18 0.52 -0.08 0.54 0 0.48 C 0.08 0.54 0.18 0.52 0.18 0.44 C 0.18 0.34 0.06 0.16 0 0.12 Z",
    septo: "M 0 0.3 L 0 0.5",
    // a linha temporal e o arco da maçã, o relevo que dá forma ao osso
    relevo:
      "M -0.98 -0.5 Q -1 -0.95 -0.62 -1.24 M 0.98 -0.5 Q 1 -0.95 0.62 -1.24 M -1 0.24 Q -0.82 0.4 -0.6 0.36 M 1 0.24 Q 0.82 0.4 0.6 0.36",
    sutura,
    // ---------- os dentes ----------
    // Um a um, cada qual com o seu sombreado, seguindo o arco da arcada
    // (os da frente descem mais, os do lado sobem). O bloco recortado da
    // versão anterior lia como serrote. Em cima: incisivos centrais
    // largos, laterais menores, as presas longas e curvas, e um pré-molar
    // atrás de cada uma. Embaixo, menores e virados para cima.
    dentesDeCima: (() => {
      // [centro, largura, comprimento abaixo da gengiva]
      const dentes = [
        [0.065, 0.12, 0.25],
        [0.18, 0.1, 0.22],
        [0.39, 0.085, 0.16],
      ];
      const gengiva = (x) => 0.64 + 0.06 * (x / 0.46) ** 2;
      const um = (x, w, c) => {
        const [e, d] = [x - w / 2, x + w / 2];
        const [g0, g1] = [gengiva(e), gengiva(d)];
        const fim = 0.64 + c - 0.05 * (x / 0.46) ** 2;
        return `M ${r2(e)} ${r2(g0)} L ${r2(e + 0.006)} ${r2(fim - 0.03)} Q ${r2(e + 0.01)} ${r2(fim + 0.012)} ${r2(x)} ${r2(fim + 0.012)} Q ${r2(d - 0.01)} ${r2(fim + 0.012)} ${r2(d - 0.006)} ${r2(fim - 0.03)} L ${r2(d)} ${r2(g1)} Z`;
      };
      return dentes.flatMap(([x, w, c]) => [um(-x, w, c), um(x, w, c)]);
    })(),
    // as presas: largas na gengiva, curvando para dentro até a ponta
    presas: [
      "M -0.33 0.665 C -0.335 0.88 -0.31 1.06 -0.27 1.2 C -0.25 1.06 -0.22 0.88 -0.22 0.655 Z",
      "M 0.33 0.665 C 0.335 0.88 0.31 1.06 0.27 1.2 C 0.25 1.06 0.22 0.88 0.22 0.655 Z",
    ],
    dentesDeBaixo: (() => {
      const dentes = [
        [0.05, 0.09, 0.15],
        [0.145, 0.085, 0.14],
        [0.24, 0.08, 0.17],
        [0.33, 0.075, 0.11],
      ];
      const gengiva = (x) => 1.08 - 0.03 * (x / 0.4) ** 2;
      const um = (x, w, c, canino) => {
        const [e, d] = [x - w / 2, x + w / 2];
        const topo = gengiva(x) - c;
        // o canino de baixo termina em ponta; os outros, arredondados
        const ponta = canino
          ? `L ${r2(x)} ${r2(topo - 0.02)}`
          : `Q ${r2(e + 0.01)} ${r2(topo - 0.012)} ${r2(x)} ${r2(topo - 0.012)} Q ${r2(d - 0.01)} ${r2(topo - 0.012)} ${r2(d - 0.006)} ${r2(topo + 0.03)}`;
        const inicio = canino ? "" : ` L ${r2(e + 0.006)} ${r2(topo + 0.03)}`;
        return `M ${r2(e)} ${r2(gengiva(e))}${inicio} ${ponta}${canino ? ` L ${r2(d)} ${r2(gengiva(d))}` : ` L ${r2(d)} ${r2(gengiva(d))}`} Z`;
      };
      return dentes.flatMap(([x, w, c], i) => [um(-x, w, c, i === 2), um(x, w, c, i === 2)]);
    })(),
    // a linha da gengiva, a sombra fina em cima dos dentes de cima
    gengiva: "M -0.46 0.7 Q 0 0.62 0.46 0.7",
    // o vão escuro da boca, entre os dentes de cima e a mandíbula
    boca: "M -0.44 0.74 Q 0 0.8 0.44 0.74 L 0.46 1 Q 0 1.04 -0.46 1 Z",
    // onde a sombra cai, em hachura: o lado longe da luz (a direita), as
    // fossas das têmporas, o vão debaixo das maçãs e o maxilar
    sombra:
      "M 0.1 -1.5 C 0.95 -1.36 1.22 -0.7 1.15 -0.2 L 1.05 0.42 L 0.52 0.84 C 0.86 0.2 0.8 -0.9 0.1 -1.5 Z M -1.15 -0.5 Q -1.02 -0.2 -1 0.08 L -0.9 -0.1 Q -0.98 -0.36 -1.15 -0.5 Z M -1.02 0.42 Q -0.8 0.52 -0.62 0.62 L -0.56 0.8 Q -0.78 0.6 -1.02 0.42 Z M 1.02 0.42 Q 0.8 0.52 0.62 0.62 L 0.56 0.8 Q 0.78 0.6 1.02 0.42 Z",
    // as partes mais fundas, em hachura cruzada
    funda:
      "M -1.02 0.4 Q -0.8 0.5 -0.62 0.62 L -0.58 0.78 Q -0.8 0.62 -1.02 0.4 Z M 1.02 0.4 Q 0.8 0.5 0.62 0.62 L 0.58 0.78 Q 0.8 0.62 1.02 0.4 Z M 0.5 -1.1 C 1 -0.7 1.12 -0.1 1.04 0.36 L 0.86 0.1 C 0.92 -0.4 0.84 -0.8 0.5 -1.1 Z",
    sombraDaMandibula:
      "M 0.2 1.54 C 0.64 1.44 0.86 1.24 0.86 1.04 L 0.54 1.08 C 0.62 1.3 0.46 1.44 0.2 1.54 Z",
    rachadura:
      "M -0.32 -1.46 L -0.22 -1.18 L -0.36 -0.98 L -0.26 -0.74 M -0.22 -1.18 L -0.06 -1.12",
    // de onde as lágrimas escorrem (o fundo das órbitas), e onde a gota se solta
    // as lágrimas afinam do olho para baixo, como escorrido de tinta
    lagrimas:
      "M -0.65 0.14 C -0.67 0.34 -0.71 0.5 -0.66 0.68 C -0.64 0.76 -0.56 0.75 -0.56 0.68 C -0.58 0.5 -0.56 0.32 -0.56 0.14 Z M 0.56 0.14 C 0.56 0.3 0.59 0.42 0.57 0.53 C 0.56 0.6 0.63 0.62 0.645 0.55 C 0.67 0.42 0.645 0.3 0.645 0.14 Z",
    pingos: [
      [-0.6, 0.68, "0s"],
      [0.6, 0.56, "1.4s"],
    ],
  };
})();
// o morcego de baixo, no meio: corpo peludo, orelhas grandes com o miolo
// vermelho, as presinhas e as garras dos pés
const MORCEGO = {
  lugar: "translate(50 110.5) scale(1.12)",
  asas: { ombro: 2.6, escala: 0.7 },
  // o corpo redondo, com o pelo em tufos curvos em volta
  corpo: `${tufos(0, 0.9, 2.4, 3.3, -62, 242, 10, 0.25)} Z`,
  cabeca:
    "M 0 -6 Q 0.8 -6.2 1.3 -5.6 C 2.2 -6.8 2.9 -8 3.5 -9.2 C 3.6 -7.4 3.2 -5.6 2.4 -4.2 C 2 -2.4 1 -1.6 0 -1.5 C -1 -1.6 -2 -2.4 -2.4 -4.2 C -3.2 -5.6 -3.6 -7.4 -3.5 -9.2 C -2.9 -8 -2.2 -6.8 -1.3 -5.6 Q -0.8 -6.2 0 -6 Z",
  orelhas:
    "M 3 -8 C 2.9 -6.8 2.5 -5.6 1.9 -4.6 Q 1.7 -5.1 1.4 -5.4 C 2 -6.2 2.6 -7 3 -8 Z M -3 -8 C -2.9 -6.8 -2.5 -5.6 -1.9 -4.6 Q -1.7 -5.1 -1.4 -5.4 C -2 -6.2 -2.6 -7 -3 -8 Z",
  presas:
    "M -0.75 -2.1 Q -0.6 -1.5 -0.5 -1 Q -0.4 -1.6 -0.25 -2 Z M 0.75 -2.1 Q 0.6 -1.5 0.5 -1 Q 0.4 -1.6 0.25 -2 Z",
  pes: "M -1 3.8 q -0.2 0.9 -0.7 1.6 M -0.5 4 q 0 0.9 -0.2 1.6 M 1 3.8 q 0.2 0.9 0.7 1.6 M 0.5 4 q 0 0.9 0.2 1.6",
};

// ---------- o inverno (Inverno) ----------
// Referência: uma decoração de avatar do Discord que o dono mandou — a
// Kuromi enrolada num cobertor no canto de baixo à esquerda, e o resto da
// moldura salpicado de estrelas, flocos de neve, cruzinhas e pontinhos,
// mais cheio nos cantos de cima. Ele pediu a mesma ideia com a Beatrice
// (Re:Zero) no cobertor.
//
// ---------- quem se enrola depende de quem olha ----------
// A Beatrice é personagem registrada, como a Kuromi, e segue o mesmo
// caminho da Soneca (ver "quem dorme depende de quem olha" em "o
// quarto"): id neutro (`inverno`), só de cortesia do painel, e a cabeça
// no cobertor muda com quem OLHA. Quem tem a cortesia `inverno` vê a
// Beatrice (PresenteDoInverno.jsx, baixada à parte); todo o resto vê o
// ursinho, um personagem original. O cobertor, o livro e o céu são os
// mesmos para os dois.
//
// ---------- o que ela tem ----------
//   o céu       uma estrela amarela grande no canto de cima à esquerda e
//               um floco de neve grande no de cima à direita, como na
//               referência; em volta, flocos menores, estrelinhas brancas
//               e lilás, cruzinhas amarelas em X, brilhos de quatro pontas
//               e pontinhos. O canto de baixo à esquerda é de quem se
//               enrola, e o de baixo à direita tem só um floco e miúdos
//   o cobertor  um embrulho fofo no matiz da pessoa, com a aba cruzada
//               na frente e estrelinhas no tecido
//   o livro     quem se enrola segura um livro aberto por cima do
//               cobertor — o da Beatrice tem a capa da referência (azul
//               com os círculos dourados), e numa estante ele é de todo
//               mundo
//
// O traço é o da Soneca: as peças do céu em três tons (borda, fio claro,
// recheio), uma tinta só para o embrulho, e a borda branca de adesivo em
// volta dele.
//
// ---------- as cores ----------
// Como as da Soneca, nenhuma à mão: o amarelo sai do ouro do app, o lilás
// e o branco-neve do roxo, e o cobertor e os flocos grandes do acento da
// pessoa, na claridade pastel da referência.
const COR_DO_INVERNO = {
  // o céu
  amarelo: "oklch(from var(--gold) 0.94 0.11 calc(h + 22))",
  amareloBorda: "oklch(from var(--gold) 0.84 0.14 calc(h + 8))",
  amareloFio: "oklch(from var(--gold) 0.985 0.05 calc(h + 25))",
  lilas: "oklch(from var(--purple) 0.83 0.09 h)",
  lilasBorda: "oklch(from var(--purple) 0.66 0.15 h)",
  lilasFio: "oklch(from var(--purple) 0.92 0.045 h)",
  neve: "oklch(from var(--purple) 0.985 0.012 h)",
  neveBorda: "oklch(from var(--purple) 0.76 0.09 h)",
  neveFio: "oklch(from var(--purple) 0.995 0.005 h)",
  floco: `oklch(from ${A} 0.86 min(c, 0.07) h)`,
  flocoBorda: `oklch(from ${A} 0.62 min(c, 0.14) h)`,
  // o cobertor, no matiz da pessoa
  cobertor: `oklch(from ${A} 0.76 min(c, 0.1) h)`,
  sombraDoCobertor: `oklch(from ${A} 0.66 min(c, 0.11) h)`,
  luzDoCobertor: `oklch(from ${A} 0.86 min(c, 0.07) h)`,
  // o forro da manta, no barrado: bem claro, quase creme
  forro: `oklch(from ${A} 0.95 min(c, 0.03) h)`,
  // a tinta do traço: uma só para o embrulho e quem se enrola
  tinta: `oklch(from ${A} 0.33 min(c, 0.1) h)`,
  // o livro: capa azul-ardósia com o ouro, e as páginas creme
  capa: "oklch(from var(--purple) 0.45 0.07 calc(h - 40))",
  sombraDaCapa: "oklch(from var(--purple) 0.36 0.06 calc(h - 40))",
  ouro: "oklch(from var(--gold) 0.8 0.13 calc(h + 10))",
  paginas: "oklch(from var(--gold) 0.97 0.03 calc(h + 20))",
  // o rosto: pele, bochecha e o rosa das bochechas
  pele: "oklch(from var(--gold) 0.97 0.025 calc(h - 15))",
  sombraDaPele: "oklch(from var(--purple) 0.9 0.035 calc(h + 40))",
  bochecha: "oklch(from var(--purple) 0.8 0.11 calc(h + 56))",
  // o ursinho: pelo caramelo, focinho creme
  pelo: "oklch(from var(--gold) 0.7 0.09 calc(h - 8))",
  sombraDoPelo: "oklch(from var(--gold) 0.6 0.09 calc(h - 12))",
  focinho: "oklch(from var(--gold) 0.93 0.04 calc(h + 10))",
  miolo: "oklch(from var(--purple) 0.82 0.08 calc(h + 50))",
  // a Beatrice: o cabelo creme que fica rosa na ponta dos cachos, os laços
  // rosa de listra branca, a coroinha vermelha e os olhos azuis
  cabelo: "oklch(from var(--gold) 0.95 0.075 calc(h + 28))",
  sombraDoCabelo: "oklch(from var(--gold) 0.86 0.095 calc(h + 16))",
  luzDoCabelo: "oklch(from var(--gold) 0.99 0.03 calc(h + 30))",
  pontaDoCabelo: "oklch(from var(--purple) 0.85 0.085 calc(h + 50))",
  sombraDaPonta: "oklch(from var(--purple) 0.75 0.12 calc(h + 50))",
  laco: "oklch(from var(--purple) 0.74 0.16 calc(h + 45))",
  sombraDoLaco: "oklch(from var(--purple) 0.62 0.17 calc(h + 45))",
  coroa: "oklch(from var(--purple) 0.56 0.19 calc(h + 72))",
  olho: "oklch(from var(--purple) 0.62 0.14 calc(h - 60))",
  // pela pelúcia: o cabelo da cabeça é dourado, mais forte que o creme dos
  // cachos, que passam ao rosa por um pêssego; o olho tem o fundo
  // verde-água, a pálpebra marrom e a borboleta clara; e o vinho do
  // vestido aparece na coroa
  dourado: "oklch(from var(--gold) 0.88 0.12 calc(h + 20))",
  sombraDoDourado: "oklch(from var(--gold) 0.78 0.13 calc(h + 8))",
  meioDoCacho: "oklch(from var(--gold) 0.9 0.07 calc(h - 20))",
  sombraDoMeio: "oklch(from var(--gold) 0.82 0.09 calc(h - 25))",
  olhoClaro: "oklch(from var(--purple) 0.82 0.1 calc(h - 105))",
  borboleta: "oklch(from var(--purple) 0.92 0.06 calc(h + 50))",
  palpebra: "oklch(from var(--gold) 0.32 0.05 calc(h - 20))",
  sobrancelha: "oklch(from var(--gold) 0.6 0.08 calc(h - 15))",
  vestido: "oklch(from var(--purple) 0.48 0.17 calc(h + 50))",
  olhoEscuro: "oklch(from var(--purple) 0.45 0.13 calc(h - 55))",
};

// As tintas de cada cor do céu: [borda, fio claro, recheio].
const TINTA_DO_INVERNO = {
  amarelo: ["amareloBorda", "amareloFio", "amarelo"],
  lilas: ["lilasBorda", "lilasFio", "lilas"],
  neve: ["neveBorda", "neveFio", "neve"],
  floco: ["flocoBorda", "floco", "floco"],
};

/**
 * O floco de neve: seis braços, cada um com dois raminhos em V perto da
 * ponta e um mais curto no meio. É traço, e não forma — quem desenha
 * passa duas vezes, a borda grossa e o miolo claro por cima.
 */
function flocoDeNeve(r) {
  let d = "";
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 3;
    const ponto = (dist, desvio = 0, comp = 0) => [
      r1(Math.cos(a) * dist + Math.cos(a + desvio) * comp),
      r1(Math.sin(a) * dist + Math.sin(a + desvio) * comp),
    ];
    const [px, py] = ponto(r);
    d += ` M 0 0 L ${px} ${py}`;
    for (const [onde, comp] of [
      [0.58, 0.32],
      [0.3, 0.2],
    ]) {
      const [bx, by] = ponto(r * onde);
      for (const lado of [-1, 1]) {
        const [tx, ty] = ponto(r * onde, lado * 0.85, r * comp);
        d += ` M ${bx} ${by} L ${tx} ${ty}`;
      }
    }
  }
  return d.trim();
}

// O céu, peça por peça: [peça, x, y, tamanho, cor, giro]. Na estrela e no
// floco o tamanho é o raio; na cruzinha e no brilho, os meios-braços [de
// pé, deitado]; no ponto, o raio. As cruzinhas com giro 45 são os X
// amarelos da referência.
const CEU_DO_INVERNO = [
  // o canto de cima à esquerda: a estrela grande
  ["estrela", -7, -6, 12.5, "amarelo", -12],
  ["estrela", 14, -13, 4.6, "neve", 10],
  ["cruzinha", 9.5, 0.5, [2.8, 2.8], "amarelo", 45],
  ["brilho", -17, 15, [4.6, 3.4], "lilas", 0],
  ["ponto", 24, -6, 1, "neve", 0],
  ["ponto", -6, 25, 0.9, "neve", 0],
  ["estrela", -15, 39, 4.4, "lilas", -8],
  ["ponto", -8, 51, 0.8, "neve", 0],
  // o alto, no meio
  ["ponto", 37, -9, 0.9, "neve", 0],
  ["estrela", 52, -14, 3.6, "lilas", 6],
  ["brilho", 65, -6, [3.2, 2.4], "amarelo", 0],
  // o canto de cima à direita: o floco grande
  ["floco", 92, -6, 11.5, "floco", 0],
  ["floco", 76, -16, 4.8, "neve", 15],
  ["floco", 111, 12, 6.4, "neve", 8],
  ["estrela", 115, -13, 3.8, "neve", -6],
  ["ponto", 106, -18, 1, "neve", 0],
  ["cruzinha", 104, 27, [2.6, 2.6], "amarelo", 45],
  // a direita
  ["estrela", 111, 44, 4.2, "lilas", 12],
  ["ponto", 105, 58, 0.9, "neve", 0],
  ["brilho", 115, 70, [4, 3], "amarelo", 0],
  // o canto de baixo à direita
  ["estrela", 117, 90, 3.6, "neve", 4],
  ["floco", 104, 104, 8, "floco", 20],
  ["cruzinha", 88, 114, [2.4, 2.4], "amarelo", 45],
  ["ponto", 76, 112, 1, "neve", 0],
  // embaixo, no meio
  ["estrela", 58, 113, 4, "lilas", -10],
  ["ponto", 66, 119, 0.8, "neve", 0],
  ["cruzinha", 45, 117, [2.2, 2.2], "amarelo", 45],
].map(([peca, x, y, tam, cor, giro], i) => ({
  peca,
  x,
  y,
  tam,
  cor,
  giro,
  semente: 307 + i * 11,
  // viva, cada peça brilha na sua hora, e não todas juntas
  atraso: r1((i * 0.37) % 2.4),
}));

// ---------- o embrulho ----------
// Desenhado com o pescoço em (0,0) e depois posto no canto (EMBRULHO_NO_
// CANTO). Quem se enrola tem a cabeça em cima do pescoço, com o centro em
// (0,-14); o cobertor desce até 26, e o livro fica na frente, no meio.
const EMBRULHO_NO_CANTO = "translate(8 94) scale(0.88)";
const EMBRULHO = {
  // ---------- a manta ----------
  // A primeira era uma bolha lisa com um risco na diagonal, e não lia como
  // cobertor. A segunda abria na frente e mostrava a roupa; o dono pediu
  // fechada, como a da referência. A terceira fechou, mas ainda era um
  // sino de base reta, com as mãos saindo do nada. Esta tem o que faz um
  // embrulho ler como embrulho:
  //
  //   o capuz   a manta sobe por trás da cabeça, e o forro claro aparece
  //             na borda dele — é o que a referência tem de mais marcante;
  //   o casulo  o corpo é redondo e mais largo embaixo, de barra curva;
  //   a aba     a da direita cruza por cima até a barra, com o forro na borda;
  //   as mangas os braços saem de DENTRO da manta: duas mangas do próprio
  //             pano, dobradas na frente, com a boca clara de onde saem as
  //             mãos que seguram o livro.
  cobertor:
    "M -21 29 C -26.4 25 -27.6 14 -24.4 6 C -22 0 -17 -3.6 -10 -4.6 C -4 -5.4 4 -5.4 10 -4.6 C 17 -3.6 22 0 24.4 6 C 27.6 14 26.4 25 21 29 C 10 31.6 -10 31.6 -21 29 Z",
  // o capuz, por trás da cabeça (do tamanho da cabeça da Beatrice; a do
  // ursinho é menor, e o capuz encolhe junto), e o forro na borda dele
  capuz:
    "M -18.6 -1.6 C -24.6 -7 -26 -19 -22.8 -28.6 C -19.4 -38.6 -10.8 -43.6 0 -43.6 C 10.8 -43.6 19.4 -38.6 22.8 -28.6 C 26 -19 24.6 -7 18.6 -1.6 Z",
  bordaDoCapuz:
    "M -19.8 -4 C -23.4 -11 -23.6 -21 -20.6 -28.6 C -17.2 -37 -9.6 -41.2 0 -41.2 C 9.6 -41.2 17.2 -37 20.6 -28.6 C 23.6 -21 23.4 -11 19.8 -4",
  // a aba de cima: do ombro da direita, cruzando na frente até a barra
  // do lado esquerdo — e tudo o que fica à direita dela
  aba: "M 7 -5 C 4 4 -1 15 -10.6 30.6",
  abaDeCima: "M 7 -5 C 4 4 -1 15 -10.6 30.6 L 30 32 L 30 -8 Z",
  // a sombra que a aba faz na de baixo, junto da borda
  sombraDaAba: "M 7 -5 C 4 4 -1 15 -10.6 30.6 L -14.6 30.2 C -4.6 15 -0.6 4 3.2 -5.2 Z",
  barra: "M -21 29 C -10 31.6 10 31.6 21 29",
  // a sombra do lado longe da luz (a estrela grande fica em cima à
  // esquerda) e as dobras que o peso da manta faz
  sombra:
    "M 13 -4 C 21 -1.6 26 6 26.2 16 C 26.4 22 24.6 26.6 21 29 C 18.6 29.8 16 30.2 13.4 30.4 C 19 20 19.4 8 13 -4 Z",
  dobras:
    "M -21.6 14 C -22.6 19 -22.4 23.6 -20.6 27.6 M -15.8 17 C -16.6 21.6 -16.2 25.6 -14.8 29 M 11.6 17 C 10.8 21.6 10.8 25.6 11.6 29.6 M 20.6 14 C 21.6 19 21.4 23.6 19.8 27.4",
  // o luar na borda de cima à esquerda
  luz: "M -25.2 16 C -25.6 9 -22.6 2.6 -16 -1.4",
  // as mangas: o caminho de cada braço, de dentro da manta até a boca, por
  // onde sai a mão (começa por dentro do contorno, senão a ponta redonda
  // do tubo vira um calombo no ombro); a boca (x, y, giro) e a dobra do
  // cotovelo
  mangas: "M -20.2 5.2 C -20.6 9.6 -15.6 12 -9.6 11.2 M 20.2 5 C 20.4 8.8 15.8 10 10 9",
  bocas: [
    [-9.2, 11.2, 0],
    [9.6, 9, 10],
  ],
  cotovelos: "M -18.6 8.6 C -17.4 9.4 -16.4 10.6 -16 12 M 18.6 8 C 17.6 8.8 16.6 9.6 16.2 10.6",
  // as estrelinhas do tecido: [x, y, raio]
  estampa: [
    [-20.6, 7.6, 1.5],
    [-12.6, 2, 1.2],
    [-21.6, 21.6, 1.2],
    [-12.4, 20.6, 1.3],
    [6.6, 21.6, 1.3],
    [22.4, 12.6, 1.5],
    [1.2, 27.6, 1],
    [17.6, 23.6, 1.1],
    [-4.4, 1.6, 1],
  ],
  // o livro, um pouco torto, e as duas mãos segurando as bordas
  livro: "translate(0.5 9) rotate(-7)",
  // em coordenadas do livro: as mãos seguram as bordas dos lados
  maos: [
    [-6.8, 1],
    [6.2, 0.2],
  ],
};

// a estrelinha de quatro pontas da estampa do cobertor
const ESTRELINHA = (r) =>
  `M 0 ${-r} Q ${r1(r * 0.2)} ${r1(-r * 0.2)} ${r} 0 Q ${r1(r * 0.2)} ${r1(r * 0.2)} 0 ${r} Q ${r1(-r * 0.2)} ${r1(r * 0.2)} ${-r} 0 Q ${r1(-r * 0.2)} ${r1(-r * 0.2)} 0 ${-r} Z`;

// O balanço de quem se enrola, viva: a cabeça tomba um pouco para o lado
// e volta, em volta do pescoço — devagar, de quem está quentinho.
const BALANCO_DO_INVERNO = { dur: "3.6s", valores: "0 0 0;-4 0 0;0 0 0;3 0 0;0 0 0" };
const CICLO_DO_CEU = "2.4s";

// ---------- o ursinho ----------
// Quem se enrola no Inverno para quem não tem a cortesia. Original:
// cabeça redonda caramelo, orelhas redondas com o miolo rosa, focinho
// creme, olhos fechados de contente. Mesmo sistema da Beatrice: o
// pescoço em (0,0) e o centro da cabeça em (0,-14).
const URSINHO = {
  orelhas: [
    [-9.6, -23.2],
    [9.6, -23.2],
  ],
  cabeca:
    "M -12 -13 C -12 -21.5 -6.6 -26 0 -26 C 6.6 -26 12 -21.5 12 -13 C 12 -6 6.6 -2 0 -2 C -6.6 -2 -12 -6 -12 -13 Z",
  luz: [-3.5, -16, 11.5, 12],
  bordaDaLuz: "M -12 -13 C -12 -21.5 -6.6 -26 0 -26",
  focinho: [0, -8.6, 5.2, 3.9],
  nariz: [0, -10.2, 1.7, 1.15],
  boca: "M -2 -7.4 Q -1 -6.2 0 -7.6 Q 1 -6.2 2 -7.4",
  olhos: "M -7.4 -14.6 Q -5.4 -12.6 -3.4 -14.6 M 3.4 -14.6 Q 5.4 -12.6 7.4 -14.6",
  bochechas: [
    [-8, -9.6],
    [8, -9.6],
  ],
};

const ARTE = {
  // ---------- 1. Anel ----------
  // A primeira que se ganha, e a única que continua sendo linha. Duas
  // espessuras: a cor por dentro, o fio de tinta por fora. É a anatomia
  // de todo cartão deste app.
  anel: () => (
    <>
      <path d={quadro(3)} fill="none" stroke={A} strokeWidth="6" />
      <path d={quadro(7)} fill="none" stroke="var(--ink)" strokeWidth="2.5" />
    </>
  ),

  // ---------- 2. Grade ----------
  // O "Multiplayer Frame" da Steam — ver "a grade" lá em cima. Nasceu
  // Pontilhada (pontos redondos em volta da foto), e o id ficou: ele é o
  // que o banco guarda, e trocá-lo pediria migrar a escolha de quem já
  // usa. Só o nome na tela mudou.
  //
  // As paredes: o piso de cada uma é o acento, mais forte junto da foto
  // e sumindo na boca; a grade por cima faz o mesmo. As peças voam por
  // cima das paredes, recortadas no túnel: nascem de trás da foto sem
  // passar por cima dela.
  pontilhada: ({ idFiltro, vivo }) => {
    const paredes = (desenho) =>
      [0, 90, 180, 270].map((g) => (
        <g key={g} transform={g ? `rotate(${g} 50 50)` : undefined}>
          {desenho}
        </g>
      ));
    return (
      <>
        <defs>
          {/* `userSpaceOnUse`, e não a caixa do desenho: os anéis são
              linhas retas, e uma linha reta tem caixa de altura zero —
              um degradê medido nela não pinta nada. */}
          <linearGradient
            id={`${idFiltro}-piso`}
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1="0"
            x2="0"
            y2={-BOCA * 1.5}
          >
            <stop offset="0" stopColor={A} stopOpacity="0.26" />
            <stop offset="1" stopColor={A} stopOpacity="0" />
          </linearGradient>
          <linearGradient
            id={`${idFiltro}-fio`}
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1="0"
            x2="0"
            y2={-BOCA}
          >
            <stop offset="0" stopColor={FIO_DA_GRADE} stopOpacity="0.8" />
            <stop offset="1" stopColor={FIO_DA_GRADE} stopOpacity="0.1" />
          </linearGradient>
          {/* um borrão leve: na referência as peças são borradas de
              movimento, e com a borda dura elas liam como adesivo */}
          <filter id={`${idFiltro}-borrao`} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="0.4" />
          </filter>
          <clipPath id={`${idFiltro}-tunel`}>
            <path clipRule="evenodd" d="M -40 -40 H 140 V 140 H -40 Z M 0 0 V 100 H 100 V 0 Z" />
          </clipPath>
        </defs>
        {paredes(
          <>
            <path d={PAREDE} fill={`url(#${idFiltro}-piso)`} />
            <path d={GRADE} fill="none" stroke={`url(#${idFiltro}-fio)`} strokeWidth="0.55" />
          </>
        )}
        <path d="M 0 0 H 100 V 100 H 0 Z" fill="none" stroke={A} strokeWidth="1.3" />
        <g clipPath={`url(#${idFiltro}-tunel)`} filter={`url(#${idFiltro}-borrao)`} opacity="0.92">
          {(vivo ? PECAS : PECAS.slice(0, 4)).map((p, i) => (
            <g key={i} transform={`rotate(${p.giro} 50 50)`} fill={p.cor}>
              {vivo ? (
                <g>
                  <animate
                    attributeName="opacity"
                    values="1;1;0;0"
                    keyTimes={p.voo.some}
                    dur={p.voo.dur}
                    begin={p.voo.begin}
                    repeatCount="indefinite"
                  />
                  <path opacity="0.2">
                    <animate
                      attributeName="d"
                      values={p.voo.rastro}
                      keyTimes={p.voo.tempos}
                      dur={p.voo.dur}
                      begin={p.voo.begin}
                      repeatCount="indefinite"
                    />
                  </path>
                  <path>
                    <animate
                      attributeName="d"
                      values={p.voo.peca}
                      keyTimes={p.voo.tempos}
                      dur={p.voo.dur}
                      begin={p.voo.begin}
                      repeatCount="indefinite"
                    />
                  </path>
                </g>
              ) : (
                <path d={p.parada} />
              )}
            </g>
          ))}
        </g>
      </>
    );
  },

  // ---------- 3. Tracejada ----------
  // Quadro de memória desenhado às pressas — o "Sketched Memory" da
  // Steam; ver "o rabisco" lá em cima. O filtro `-lapis` faz o marcador:
  // crespa a borda do traço (ruído fino). Furinhos no traço (tinta que
  // não pegou) foram tentados e saíram: pelo furo aparecia o fio claro
  // que destaca a moldura preta do fundo escuro, e o traço virava chiado.
  //
  // Viva (no avatar do perfil), os 8 quadros se revezam a cada 100 ms, o
  // ritmo da referência, por `<animate>` do próprio SVG — e, como na
  // Orelhas, quem decide se ele existe é o `MolduraArte` (`vivo`).
  tracejada: ({ idFiltro, vivo }) => {
    const quadros = vivo ? RABISCO : RABISCO.slice(0, 1);
    const tempos = quadros.map((_, i) => r1((i / quadros.length) * 1000) / 1000).join(";");
    return (
      <>
        <defs>
          {quadros.map((_, q) => (
            <filter
              key={q}
              id={`${idFiltro}-lapis-${q}`}
              x="-15%"
              y="-15%"
              width="130%"
              height="130%"
            >
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.6"
                numOctaves="2"
                seed={20 + q}
                result="ruido"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="ruido"
                scale="0.8"
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          ))}
        </defs>
        {quadros.map((p, q) => (
          <g key={q} visibility={q ? "hidden" : undefined} filter={`url(#${idFiltro}-lapis-${q})`}>
            {vivo && (
              <animate
                attributeName="visibility"
                values={quadros.map((_, i) => (i === q ? "visible" : "hidden")).join(";")}
                keyTimes={tempos}
                calcMode="discrete"
                dur="0.8s"
                repeatCount="indefinite"
              />
            )}
            <path d={p.grossos} fill={A} />
            <path
              d={p.fios}
              fill="none"
              stroke={A}
              strokeWidth="0.6"
              strokeLinecap="round"
              opacity="0.85"
            />
          </g>
        ))}
      </>
    );
  },

  // ---------- 4. Joia ----------
  // O desenho de moldura de jogo: dois anéis, pedras nos cantos e um
  // brasão no meio de cima. As pedras são losangos (quadrado girado), e
  // não círculos — círculo lê como rebite, losango lê como pedra.
  "anel-duplo": () => (
    <>
      <path d={quadro(3)} fill="none" stroke={A} strokeWidth="4" />
      <path d={quadro(9)} fill="none" stroke={A} strokeWidth="4" />
      {nosCantos(
        <>
          <path d="M -6 -6 l 7 -7 l 7 7 l -7 7 Z" fill={A} />
          <path d="M -6 -6 l 7 -7 l 7 7 l -7 7 Z" fill="var(--surface)" transform="scale(0.42)" />
        </>
      )}
      <path d="M 50 -20 l 11 11 l -11 11 l -11 -11 Z" fill={A} />
      <path d="M 38 106 h 24 l -5 8 h -14 Z" fill={A} />
    </>
  ),

  // ---------- 5. Janela ----------
  // A janela clássica do Windows 95/98 — as referências do dono foram o
  // "window 95", o "Window Panel" e o "Paint" da Steam, e uma janela do
  // Windows 7. O que as três primeiras têm em comum é o que está aqui:
  //
  //   o caixilho cinza em relevo: claro em cima e à esquerda, escuro
  //     embaixo e à direita, em duas camadas — e a foto AFUNDADA nele,
  //     com o relevo ao contrário, como a área de conteúdo da janela;
  //   a barra de título ACIMA da foto (a versão anterior a pintava por
  //     cima do topo da foto), em degradê da cor da pessoa — o azul-
  //     -marinho que clareia do Windows 98, só que na cor escolhida;
  //   um ícone de programa, e os três botões em relevo: minimizar e
  //     maximizar juntos, fechar separado.
  //
  // O cinza é o do Windows (#C0C0C0 e vizinhos), misturado de preto e
  // branco para não escrever cor à mão: a janela é a mesma nos dois
  // temas, como a de verdade. Viva, um brilho atravessa a barra de título
  // de tempos em tempos — a animação do "Window Panel". O id segue
  // `serrilha` para não invalidar escolhas já gravadas no banco.
  serrilha: ({ idFiltro, vivo }) => {
    const cinza = (branco) => `color-mix(in srgb, #fff ${branco}%, #000)`;
    const face = cinza(75);
    const claro = cinza(87);
    const escuro = cinza(50);
    // um botão em relevo, com o desenho dele por cima
    const botao = (x, desenho) => (
      <g key={x}>
        <rect x={x} y="-17.5" width="12.5" height="12" fill={face} />
        <path d={`M ${x} -5.5 V -17.5 H ${x + 12.5}`} fill="none" stroke="#fff" strokeWidth="0.9" />
        <path d={`M ${x} -5.5 H ${x + 12.5} V -17.5`} fill="none" stroke="#000" strokeWidth="0.9" />
        <path
          d={`M ${x + 0.9} -6.4 H ${x + 11.6} V -16.6`}
          fill="none"
          stroke={escuro}
          strokeWidth="0.9"
        />
        {desenho}
      </g>
    );
    return (
      <>
        <defs>
          <linearGradient id={`${idFiltro}-titulo`} x1="0" y1="0" x2="1" y2="0">
            {/* escuro para claro, como o azul-marinho do Windows 98: começando
                na própria cor, o tom do tema escuro (mais claro) deixava a
                barra inteira em pastel */}
            <stop offset="0" stopColor={`color-mix(in oklch, ${A} 68%, #000)`} />
            <stop offset="1" stopColor={`color-mix(in oklch, ${A} 82%, #fff)`} />
          </linearGradient>
          <clipPath id={`${idFiltro}-barra`}>
            <rect x="-3.5" y="-20" width="107" height="17" />
          </clipPath>
        </defs>
        {/* o caixilho: a face cinza com o buraco da foto */}
        <path
          d="M -6 -23 H 106 V 106 H -6 Z M 0 0 V 100 H 100 V 0 Z"
          fill={face}
          fillRule="evenodd"
        />
        {/* o relevo de fora: duas camadas, luz em cima e à esquerda */}
        <g fill="none" strokeWidth="1.1">
          <path d="M -6 106 V -23 H 106" stroke={claro} />
          <path d="M -6 106 H 106 V -23" stroke="#000" />
          <path d="M -4.9 104.9 V -21.9 H 104.9" stroke="#fff" />
          <path d="M -4.9 104.9 H 104.9 V -21.9" stroke={escuro} />
          {/* a foto afundada: o relevo ao contrário */}
          <path d="M -1.1 101.1 V -1.1 H 101.1" stroke={escuro} />
          <path d="M -1.1 101.1 H 101.1 V -1.1" stroke="#fff" />
          <path d="M -0.1 100.1 V -0.1 H 100.1" stroke="#000" strokeWidth="0.8" />
        </g>
        {/* a barra de título */}
        <rect x="-3.5" y="-20" width="107" height="17" fill={`url(#${idFiltro}-titulo)`} />
        {vivo && (
          <g clipPath={`url(#${idFiltro}-barra)`}>
            {/* o brilho que atravessa a barra, e some por uns segundos */}
            <path d="M 0 -20 H 5.5 L 1.5 -3 H -4 Z" fill="#fff" opacity="0.75">
              <animateTransform
                attributeName="transform"
                type="translate"
                values="-14 0;118 0;118 0"
                keyTimes="0;0.18;1"
                dur="3.2s"
                repeatCount="indefinite"
              />
            </path>
          </g>
        )}
        {/* o ícone do programa: um livro aberto */}
        <path
          d="M -1.5 -15 Q 1.5 -16.5 3.8 -15 V -7 Q 1.5 -8.5 -1.5 -7 Z M 3.8 -15 Q 6.1 -16.5 9.1 -15 V -7 Q 6.1 -8.5 3.8 -7 Z"
          fill="#fff"
          stroke="#000"
          strokeWidth="0.7"
          strokeLinejoin="round"
        />
        {/* o título, que em 84px só pode ser um traço */}
        <path d="M 13 -11.3 H 38" stroke="#fff" strokeWidth="2.2" opacity="0.9" />
        {botao(61.5, <path d="M 64.8 -8.4 H 70.4" stroke="#000" strokeWidth="1.8" />)}
        {botao(
          74,
          <path
            d="M 77.2 -14.3 H 83.3 V -8.6 H 77.2 Z M 77.2 -13.6 H 83.3"
            fill="none"
            stroke="#000"
            strokeWidth="1"
          />
        )}
        {botao(
          89.5,
          <path
            d="M 92.8 -14.6 L 98.7 -8.7 M 98.7 -14.6 L 92.8 -8.7"
            stroke="#000"
            strokeWidth="1.8"
          />
        )}
      </>
    );
  },

  // ---------- 6. Cantos ----------
  // O "Starfield Grav Wave" da Steam — ver "o céu" lá em cima. Parada (os
  // avatares pequenos), são as cantoneiras e as estrelas. Viva, algumas
  // estrelas piscam e a onda passa: as curvas de nível só aparecem dentro
  // de uma faixa que atravessa o quadro — uma máscara com degradê que
  // anda —, e fora dela somem. É o que faz ler como onda, e não como
  // desenho que acende e apaga.
  cantos: ({ idFiltro, vivo }) => {
    const estrela = `color-mix(in oklch, #fff 78%, ${A})`;
    return (
      <>
        {vivo && (
          <defs>
            {/* a faixa: preto esconde, branco mostra. Ela nasce fora do
                quadro, à direita, cruza e sai pela esquerda; na metade do
                ciclo em que está fora, não há onda nenhuma — como na
                referência, que passa uns 45% do tempo sem ela. */}
            <linearGradient id={`${idFiltro}-faixa`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#000" />
              <stop offset="0.28" stopColor="#000" />
              <stop offset="0.44" stopColor="#fff" />
              <stop offset="0.56" stopColor="#fff" />
              <stop offset="0.72" stopColor="#000" />
              <stop offset="1" stopColor="#000" />
              <animateTransform
                attributeName="gradientTransform"
                type="translate"
                values="1 0;-1 0"
                dur="3.3s"
                repeatCount="indefinite"
              />
            </linearGradient>
            <mask
              id={`${idFiltro}-onda`}
              maskUnits="userSpaceOnUse"
              x="-8"
              y="-8"
              width="116"
              height="116"
            >
              <rect x="-8" y="-8" width="116" height="116" fill={`url(#${idFiltro}-faixa)`} />
            </mask>
            <clipPath id={`${idFiltro}-quadro`}>
              <rect x="-7" y="-7" width="114" height="114" />
            </clipPath>
          </defs>
        )}
        {vivo && (
          <g clipPath={`url(#${idFiltro}-quadro)`} mask={`url(#${idFiltro}-onda)`}>
            <path
              d={onda()}
              fill="none"
              stroke={`color-mix(in oklch, #fff 62%, ${A})`}
              strokeWidth="0.45"
              opacity="0.7"
            />
          </g>
        )}
        <g fill={estrela}>
          {ESTRELAS.map((e, i) => (
            <circle key={i} cx={e.x} cy={e.y} r={e.r} opacity={e.brilho}>
              {vivo && e.pisca && (
                <animate
                  attributeName="opacity"
                  values={`${e.brilho};0.1;${e.brilho}`}
                  dur={`${e.dur}s`}
                  begin={`${e.atraso}s`}
                  repeatCount="indefinite"
                />
              )}
            </circle>
          ))}
        </g>
        {/* as cantoneiras: um L fino em cada canto, um pouco para fora
            da foto, como as da referência */}
        {nosCantos(
          <path
            d="M -6.5 12 V -6.5 H 12"
            fill="none"
            stroke={A}
            strokeWidth="2.2"
            strokeLinecap="square"
          />
        )}
      </>
    );
  },

  // ---------- 7. Neon ----------
  // Agora é neon de verdade: um desfoque gaussiano por baixo e o núcleo
  // nítido por cima. Em CSS isso era `box-shadow` com `blur`, e o
  // resultado lia como foto fora de foco porque faltava justamente o
  // núcleo — a linha fina de cor cheia que o olho entende como o tubo.
  brilho: ({ idFiltro }) => (
    <>
      <defs>
        <filter id={idFiltro} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      <path d={quadro(4)} fill="none" stroke={A} strokeWidth="7" filter={`url(#${idFiltro})`} />
      <path d={quadro(4)} fill="none" stroke={A} strokeWidth="3" opacity="0.9" />
      <path d={quadro(4)} fill="none" stroke="#fff" strokeWidth="1.2" opacity="0.75" />
    </>
  ),

  // ---------- 8. Chama ----------
  // A "Fire" da Steam — ver "a Chama e a Sombra paradas" lá em cima e
  // lib/molduraViva.js: o fogo de desenho num instante, da beirada
  // vermelho-laranja às lentes amarelas, com a lua solta embaixo. Esta é
  // a Chama PARADA (feed, rail, chat, e quem pediu menos movimento); a
  // viva é o mesmo desenho num canvas, em MolduraChamaViva.jsx.
  chama: ({ idFiltro }) => fogoEmSvg(FOGO_DA_CHAMA, idFiltro),

  // ---------- 9. Orelhas ----------
  // Um quadro de gato pichado com spray — ver "a pichação" lá em cima
  // para o desenho. Camadas, de trás para a frente:
  //
  //   a sombra  os traços engrossados, numa faixa de borda crespa e
  //             uma fumaça larga e rala em volta: o jato que o pichador
  //             passa antes, e que contorna a tinta em qualquer fundo
  //   a tinta   a cor da moldura
  //
  // A sombra é preta — de verdade, pelo mesmo motivo da Sombra: `--ink`
  // é claro no tema escuro. Menos quando a tinta é escura (a cor Preto):
  // preto sobre preto sumiria, e aí a sombra vira branca, a pichação ao
  // contrário. A troca é pela claridade da tinta, na própria cor
  // relativa. Com a cor Branco, a moldura sai igual à referência.
  //
  // O filtro `-spray` faz o jato: crespa a borda dos traços (ruído fino),
  // deixa a cobertura desigual (trechos mais ralos, cinza), e solta em
  // volta uma névoa leve e uns grãos — a poeira de tinta do spray. A
  // borda fica NÍTIDA: borrada, a pichação parecia de marshmallow.
  //
  // Viva (no avatar do perfil), os quatro quadros se revezam a cada
  // 250 ms; por cima, as orelhas e os bigodes tremem (TREMIDAS) e os
  // escorridos de baixo pingam (PINGOS). Tudo por `<animate>` do
  // próprio SVG, que não obedece à regra de `prefers-reduced-motion` do
  // CSS: quem decide se ele existe é o `MolduraArte` (`vivo`). Parada,
  // só o primeiro quadro é desenhado, com o gato numa camada só.
  orelhas: ({ idFiltro, vivo }) => {
    // Era sempre quase branca, e quem escolhia uma cor para a moldura
    // não via diferença nenhuma — o Preto, então, saía cinza-claro.
    const tinta = A;
    // preta sob tinta clara, branca sob tinta escura (claridade < 0,4) — e
    // a branca mais rala: com a mesma força da preta ela virava um halo
    // aceso em volta da pichação, e o preto deixava de ser o que se vê
    const sombra = `oklch(from ${A} clamp(0, (0.4 - l) * 100, 1) 0 0 / calc(1 - 0.35 * clamp(0, (0.4 - l) * 100, 1)))`;
    const quadros = vivo ? PICHACAO : PICHACAO.slice(0, 1);
    return (
      <>
        <defs>
          {quadros.map((_, q) => (
            <g key={q}>
              <filter id={`${idFiltro}-preto-${q}`} x="-20%" y="-20%" width="140%" height="140%">
                <feTurbulence
                  type="fractalNoise"
                  baseFrequency="0.16"
                  numOctaves="3"
                  seed={7 + q}
                  result="ruido"
                />
                <feDisplacementMap
                  in="SourceGraphic"
                  in2="ruido"
                  scale="3.2"
                  xChannelSelector="R"
                  yChannelSelector="G"
                  result="crespo"
                />
                <feGaussianBlur in="crespo" stdDeviation="0.7" result="faixa" />
                <feGaussianBlur in="crespo" stdDeviation="3.2" result="largo" />
                <feComponentTransfer in="largo" result="fumaca">
                  <feFuncA type="linear" slope="0.55" />
                </feComponentTransfer>
                <feMerge>
                  <feMergeNode in="fumaca" />
                  <feMergeNode in="faixa" />
                </feMerge>
              </filter>
              <filter id={`${idFiltro}-spray-${q}`} x="-20%" y="-20%" width="140%" height="140%">
                <feTurbulence
                  type="fractalNoise"
                  baseFrequency="0.22"
                  numOctaves="3"
                  seed={3 + q}
                  result="onda"
                />
                <feDisplacementMap
                  in="SourceGraphic"
                  in2="onda"
                  scale="1.5"
                  xChannelSelector="R"
                  yChannelSelector="G"
                  result="traco"
                />
                <feGaussianBlur in="traco" stdDeviation="2.2" result="nevoa" />
                {/* a poeira: só os picos do ruído viram grão, poucos e
                    soltos; com o corte mais baixo a névoa inteira
                    granulava e parecia chiado de TV */}
                <feTurbulence
                  type="fractalNoise"
                  baseFrequency="0.7"
                  numOctaves="1"
                  seed={40 + q}
                  result="grao"
                />
                <feColorMatrix
                  in="grao"
                  type="matrix"
                  values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  20 0 0 0 -12.8"
                  result="pontos"
                />
                <feComposite in="nevoa" in2="pontos" operator="in" result="poeira" />
                <feComponentTransfer in="poeira" result="poeira-forte">
                  <feFuncA type="linear" slope="3" />
                </feComponentTransfer>
                <feComponentTransfer in="nevoa" result="halo">
                  <feFuncA type="linear" slope="0.3" />
                </feComponentTransfer>
                {/* a tinta não cobre por igual: trechos mais ralos (cinza)
                    ao longo do traço, como na referência */}
                <feTurbulence
                  type="fractalNoise"
                  baseFrequency="0.12"
                  numOctaves="2"
                  seed={60 + q}
                  result="mao"
                />
                <feColorMatrix
                  in="mao"
                  type="matrix"
                  values="0.6 0 0 0 0.62  0.6 0 0 0 0.62  0.6 0 0 0 0.62  0 0 0 0 1"
                  result="cobertura"
                />
                <feComposite
                  in="traco"
                  in2="cobertura"
                  operator="arithmetic"
                  k1="1"
                  result="jato"
                />
                <feMerge>
                  <feMergeNode in="halo" />
                  <feMergeNode in="poeira-forte" />
                  <feMergeNode in="jato" />
                </feMerge>
              </filter>
            </g>
          ))}
        </defs>
        {quadros.map((p, q) => (
          <g key={q} visibility={q ? "hidden" : undefined}>
            {vivo && (
              <animate
                attributeName="visibility"
                values={quadros.map((_, i) => (i === q ? "visible" : "hidden")).join(";")}
                keyTimes="0;0.25;0.5;0.75"
                calcMode="discrete"
                dur="1s"
                repeatCount="indefinite"
              />
            )}
            {[
              { tracos: p.quadro, escorridos: p.escorridos, gotas: p.gotas },
              ...(vivo
                ? Object.entries(p.pecas).map(([nome, peca]) => ({
                    ...peca,
                    tremida: TREMIDAS[nome],
                  }))
                : [{ tracos: p.gato, miolo: p.miolo }]),
            ].map(({ tracos, miolo = "", escorridos, gotas, tremida }, c) => (
              <g key={c}>
                {tremida && (
                  <animateTransform
                    attributeName="transform"
                    type="rotate"
                    calcMode="discrete"
                    values={tremida[1].map((g) => `${g} ${tremida[0].join(" ")}`).join(";")}
                    keyTimes={tremida[2].join(";")}
                    dur={`${tremida[3]}s`}
                    repeatCount="indefinite"
                  />
                )}
                <path
                  d={`${tracos} ${miolo}`}
                  fill={sombra}
                  stroke={sombra}
                  strokeWidth={p.sombra.largura}
                  strokeLinejoin="round"
                  opacity="0.92"
                  transform={`translate(${p.sombra.dx} ${p.sombra.dy})`}
                  filter={`url(#${idFiltro}-preto-${q})`}
                />
                <g fill={tinta} filter={`url(#${idFiltro}-spray-${q})`}>
                  <path d={tracos} />
                  {escorridos && (
                    <path d={escorridos} fill="none" stroke={tinta} strokeWidth="0.9" />
                  )}
                  {gotas && <path d={gotas} />}
                </g>
              </g>
            ))}
          </g>
        ))}
        {vivo &&
          PINGOS.map(([x, y, dur, atraso]) => {
            const tempo = { dur: `${dur}s`, begin: `${atraso}s`, repeatCount: "indefinite" };
            return (
              <circle key={x} cx={x} cy={y} r="0.9" fill={tinta} stroke={sombra} strokeWidth="0.5">
                {/* incha na ponta, solta, cai acelerando e some */}
                <animate
                  attributeName="r"
                  values="0.4;1.1;1.1;0.8"
                  keyTimes="0;0.62;0.7;1"
                  {...tempo}
                />
                <animate
                  attributeName="cy"
                  values={`${y};${y};${y + 9}`}
                  keyTimes="0;0.7;1"
                  calcMode="spline"
                  keySplines="0 0 1 1;0.55 0 1 1"
                  {...tempo}
                />
                <animate attributeName="opacity" values="1;1;0" keyTimes="0;0.82;1" {...tempo} />
              </circle>
            );
          })}
      </>
    );
  },

  // ---------- 10. Sombra ----------
  // A "Shadow Fire" da Steam — ver "a Chama e a Sombra paradas" lá em
  // cima e lib/molduraViva.js: o mesmo fogo da Chama, com a beirada
  // violeta e o miolo preto em degraus (o degradê do canvas). Esta é a
  // Sombra PARADA (feed, rail, chat, e quem pediu menos movimento); a
  // viva é o mesmo desenho num canvas, em MolduraSombraViva.jsx.
  sombra: ({ idFiltro }) => fogoEmSvg(FOGO_DA_SOMBRA, idFiltro),

  // ---------- 11. Soneca ----------
  // O céu de dormir e alguém no quentinho, medidos na referência da
  // Steam — ver "o quarto" lá em cima. `comPresente` é quem OLHA ter a
  // cortesia `soneca` (o `MolduraArte` lê da loja): com ela, a cabeça no
  // travesseiro é a da Kuromi; sem ela, a do diabrete. Enquanto o pedaço
  // da Kuromi desce, o travesseiro fica vazio — um instante de cama
  // arrumada é melhor que um diabrete piscando antes dela para quem a
  // escolheu.
  //
  // O filtro `-adesivo` faz a borda branca da referência em volta do
  // quarto: engorda a silhueta por igual, de quina redonda (ver ADESIVO),
  // e pinta de branco por trás. Os Z têm a mesma borda, mas no próprio
  // traço (`paint-order`), porque ficam fora do quarto.
  //
  // Viva (no avatar do perfil), é a animação da original, medida na
  // gravação que o dono mandou — ver "a animação" lá em cima: dois
  // quadros, A e B, trocados a seco a cada 1,2 s. `quadro` mostra o que é
  // de um só deles: parada, só o A; viva, cada um na sua metade do ciclo,
  // por `<animate>` de `visibility` com `calcMode="discrete"` (o mesmo
  // recurso da pichação da Orelhas). Quem decide se ela existe é o
  // `MolduraArte` (`vivo`).
  soneca: ({ idFiltro, vivo, comPresente }) => {
    const C = COR_DO_QUARTO;
    const contorno = { stroke: C.tinta, strokeLinejoin: "round", strokeLinecap: "round" };
    // o contorno de quem tem capuz preto: a tinta escura
    const contornoEscuro = { ...contorno, stroke: C.tintaEscura };
    const T = TRACO_DA_CABECA;
    // o que só existe num dos dois quadros da animação
    const quadro = (qual, desenho) => {
      if (!vivo) return qual === "A" ? desenho : null;
      return (
        <g key={qual} visibility={qual === "A" ? undefined : "hidden"}>
          <animate
            attributeName="visibility"
            values={qual === "A" ? "visible;hidden" : "hidden;visible"}
            keyTimes="0;0.5"
            calcMode="discrete"
            dur={CICLO}
            repeatCount="indefinite"
          />
          {desenho}
        </g>
      );
    };
    // e o que muda de lugar entre os dois
    const trocaDe = (type, valores) =>
      vivo && (
        <animateTransform
          attributeName="transform"
          type={type}
          values={valores}
          keyTimes="0;0.5"
          calcMode="discrete"
          dur={CICLO}
          repeatCount="indefinite"
        />
      );
    const caveira = (x, y, s, giro, cor, chave) => (
      <g key={chave} transform={`translate(${x} ${y}) rotate(${giro}) scale(${s})`}>
        <path
          d={CAVEIRA.cabeca}
          fill={cor}
          {...contornoEscuro}
          strokeWidth={Math.round(90 / s) / 100}
        />
        <path d={CAVEIRA.olhos} fill={C.tintaEscura} />
        <path
          d={CAVEIRA.dentes}
          fill="none"
          stroke={C.tintaEscura}
          strokeWidth={Math.round(70 / s) / 100}
        />
      </g>
    );
    // Uma peça do céu numa pose: a do quadro A, ou a do B (`noB`), que anda,
    // gira, escala e sorteia outro torto — ver "e o céu SE MEXE".
    const pecaDoCeu = (p, noB) => {
      const [dx, dy, gira, escala] = noB ? p.noB : [0, 0, 0, 1];
      const semente = p.semente + (noB ? 1 : 0);
      const tinta = TINTA_DO_CEU[p.cor];
      const onde = `translate(${r1(p.x + dx)} ${r1(p.y + dy)}) rotate(${p.giro + gira})${
        escala === 1 ? "" : ` scale(${escala})`
      }`;
      let desenho;
      if (p.peca === "flor") {
        const { palitos, cabecas } = florzinha(p.tam);
        desenho = (
          <g fill="none" stroke={C.amareloBorda} strokeLinecap="round">
            <path d={palitos} strokeWidth={r1(p.tam * 0.34)} />
            <path d={cabecas} strokeWidth={r1(p.tam * 0.46)} />
          </g>
        );
      } else if (p.peca === "cruzinha") {
        desenho = (
          <path
            d={cruzinha(...p.tam)}
            fill={C[tinta.cruz]}
            stroke={C[tinta.bordaDaCruz]}
            strokeWidth="0.6"
            strokeLinejoin="round"
          />
        );
      } else if (p.peca === "brilho") {
        desenho = (
          <path
            d={brilho(...p.tam)}
            fill={C[tinta.recheio]}
            stroke={C[tinta.recheio]}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        );
      } else {
        // a estrela e a lua em três tons: a forma inteira no tom do fio
        // claro, com a borda grossa; e por cima, a forma encolhida no
        // recheio — o que sobra entre as duas é o fio
        const [fora, dentro] =
          p.peca === "lua"
            ? [lua(p.tam), lua(p.tam, FIO_CLARO)]
            : [estrelaFofa(p.tam, semente), estrelaFofa(p.tam - FIO_CLARO, semente)];
        desenho = (
          <>
            <path
              d={fora}
              fill={C[tinta.fio]}
              stroke={C[tinta.borda]}
              strokeWidth={BORDA_DO_CEU}
              strokeLinejoin="round"
            />
            <path d={dentro} fill={C[tinta.recheio]} />
          </>
        );
      }
      return (
        <g key={`${p.x} ${p.y}`} transform={onde}>
          {desenho}
        </g>
      );
    };
    // A luz da lua numa borda (ver "a luz da lua" no QUARTO): uma faixa
    // chapada, como pintura de célula, colada no contorno, só com o fio de
    // desfoque que tira o serrilhado. Quem chama recorta pela forma.
    const luar = (d, grossura) => (
      <path
        d={d}
        fill="none"
        stroke={C.luar}
        strokeWidth={grossura}
        strokeLinecap="round"
        strokeLinejoin="round"
        filter={`url(#${idFiltro}-luar)`}
      />
    );
    // O volume de uma forma de quem dorme (ver "o volume" na cabeça da
    // Kuromi e no diabrete): tudo o que fica fora da elipse `luz` é sombra,
    // e a borda do lado da lua ganha o fio de luar. Os dois recortados pela
    // própria forma, que quem chama pinta antes e contorna depois.
    const volume = (
      id,
      forma,
      { luz: [cx, cy, rx, ry], bordaDaLuz, sombra, luar: corDoLuar, grossura = 3.4 }
    ) => (
      <>
        <clipPath id={id}>
          <path d={forma} />
        </clipPath>
        <g clipPath={`url(#${id})`}>
          <path
            d={`M -60 -60 H 60 V 60 H -60 Z M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`}
            fill={sombra}
            fillRule="evenodd"
          />
          <path
            d={bordaDaLuz}
            fill="none"
            stroke={corDoLuar}
            strokeWidth={grossura}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </>
    );
    return (
      <>
        <defs>
          <filter id={`${idFiltro}-adesivo`} x="-15%" y="-15%" width="130%" height="130%">
            <feGaussianBlur in="SourceAlpha" stdDeviation={ADESIVO.desfoque} />
            <feComponentTransfer result="gordo">
              <feFuncA type="linear" slope={ADESIVO.corte} intercept={ADESIVO.nivel} />
            </feComponentTransfer>
            <feFlood floodColor="#fff" />
            <feComposite in2="gordo" operator="in" result="borda" />
            <feMerge>
              <feMergeNode in="borda" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id={`${idFiltro}-luar`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="0.35" />
          </filter>
          {/* o recorte da luz e das sombras da cama: elas só existem por
              dentro dela (em coordenadas do quarto, que é quem as usa). O
              travesseiro e as cabeças têm o recorte deles no `volume` */}
          <clipPath id={`${idFiltro}-pufe`}>
            <path d={QUARTO.tampo} />
            <path d={QUARTO.frenteEsquerda} />
            <path d={QUARTO.frenteDireita} />
          </clipPath>
        </defs>

        {/* o céu: as peças no quadro A e, viva, a segunda pose de cada
            uma no B */}
        {quadro(
          "A",
          <g key="ceu-A" data-ceu="A">
            {CEU_DO_QUARTO.map((p) => pecaDoCeu(p, false))}
          </g>
        )}
        {quadro(
          "B",
          <g key="ceu-B" data-ceu="B">
            {CEU_DO_QUARTO.map((p) => pecaDoCeu(p, true))}
          </g>
        )}

        {/* o quarto, com a borda branca de adesivo */}
        <g transform={QUARTO_NO_CANTO}>
          <g filter={`url(#${idFiltro}-adesivo)`}>
            <g transform={TRAVESSEIRO.lugar}>
              <path d={FORMA_DO_TRAVESSEIRO.d} fill={C.travesseiro} />
              <clipPath id={`${idFiltro}-fronha`}>
                <path d={FORMA_DO_TRAVESSEIRO.d} />
              </clipPath>
              <g clipPath={`url(#${idFiltro}-fronha)`}>
                {luar(FORMA_DO_TRAVESSEIRO.luz, LUAR_NO_TRAVESSEIRO)}
                {/* a cabeça afunda no travesseiro: a sombra dela, embaixo
                    e à direita, do lado longe da lua */}
                <ellipse {...SOMBRA_DA_CABECA} fill={C.sombraNoTravesseiro} />
              </g>
              <path
                d={FORMA_DO_TRAVESSEIRO.d}
                fill="none"
                stroke={C.costura}
                strokeWidth={TRACO.fino}
                strokeLinejoin="round"
              />
            </g>
            <g>
              {trocaDe("translate", `0 0;${CABECA_NO_B.sobe}`)}
              <g>
                {trocaDe("rotate", `0 ${CENTRO_DA_CABECA.join(" ")};${CABECA_NO_B.gira}`)}
                <g transform={DEITADA}>
                  {comPresente ? (
                    <Suspense fallback={null}>
                      <CabecaDePresente
                        cor={C}
                        contorno={contornoEscuro}
                        traco={T}
                        caveira={caveira}
                        quadro={quadro}
                        volume={volume}
                      />
                    </Suspense>
                  ) : (
                    <g data-quem="diabrete">
                      <path
                        d={DIABRETE.orelhas}
                        fill={C.pele}
                        {...contorno}
                        strokeWidth={T.silhueta}
                      />
                      <path
                        d={DIABRETE.dobraDasOrelhas}
                        fill="none"
                        stroke={C.sombraDaPele}
                        strokeWidth={T.olho}
                        strokeLinecap="round"
                      />
                      <path
                        d={DIABRETE.chifres}
                        fill={C.chifre}
                        {...contorno}
                        strokeWidth={T.silhueta}
                      />
                      <path
                        d={DIABRETE.brilhoDosChifres}
                        fill="none"
                        stroke={C.brilhoDoChifre}
                        strokeWidth={T.detalhe}
                        strokeLinecap="round"
                      />
                      <path d={DIABRETE.cabeca} fill={C.pele} />
                      {volume(`${idFiltro}-cabeca`, DIABRETE.cabeca, {
                        luz: DIABRETE.luz,
                        bordaDaLuz: DIABRETE.bordaDaLuz,
                        sombra: C.sombraDaPele,
                        luar: C.luarNaPele,
                      })}
                      {/* a sombra da franja na testa */}
                      <path
                        d={DIABRETE.franja}
                        clipPath={`url(#${idFiltro}-cabeca)`}
                        fill="none"
                        stroke={C.sombraDaPele}
                        strokeWidth="3.2"
                        strokeLinejoin="round"
                      />
                      <path
                        d={DIABRETE.cabeca}
                        fill="none"
                        {...contorno}
                        strokeWidth={T.silhueta}
                      />
                      <path d={DIABRETE.cabelo} fill={C.cabelo} />
                      {volume(`${idFiltro}-cabelo`, DIABRETE.cabelo, {
                        luz: DIABRETE.luzNoCabelo,
                        bordaDaLuz: DIABRETE.bordaDaLuzNoCabelo,
                        sombra: C.sombraDoCabelo,
                        luar: C.luarNoCabelo,
                      })}
                      <path
                        d={DIABRETE.brilhoDoCabelo}
                        fill="none"
                        stroke={C.brilhoDoCabelo}
                        strokeWidth="1.4"
                        strokeLinecap="round"
                      />
                      <path
                        d={DIABRETE.cabelo}
                        fill="none"
                        {...contorno}
                        strokeWidth={T.silhueta}
                      />
                      <path d={DIABRETE.antena} fill="none" {...contorno} strokeWidth={T.rosto} />
                      <g fill={C.rosaDoRosto} opacity="0.75">
                        {DIABRETE.bochechas.map(([x, y, rx, ry]) => (
                          <ellipse key={x} cx={x} cy={y} rx={rx} ry={ry} />
                        ))}
                      </g>
                      <path
                        d={DIABRETE.corada}
                        fill="none"
                        stroke={C.rosaBorda}
                        strokeWidth="0.45"
                        strokeLinecap="round"
                        opacity="0.8"
                      />
                      <path
                        d={DIABRETE.olhos}
                        fill={C.tinta}
                        {...contorno}
                        strokeWidth={T.detalhe}
                      />
                      {quadro(
                        "A",
                        <ellipse
                          cx={DIABRETE.bocaAberta[0]}
                          cy={DIABRETE.bocaAberta[1]}
                          rx={DIABRETE.bocaAberta[2]}
                          ry={DIABRETE.bocaAberta[3]}
                          fill={C.boca}
                          {...contorno}
                          strokeWidth={T.detalhe}
                        />
                      )}
                      {quadro(
                        "B",
                        <>
                          <path d={DIABRETE.boca} fill="none" {...contorno} strokeWidth={T.rosto} />
                          <path
                            d={DIABRETE.dente}
                            fill="#fff"
                            {...contorno}
                            strokeWidth={T.detalhe}
                          />
                        </>
                      )}
                    </g>
                  )}
                </g>
              </g>
            </g>
            {/* a cama, que cobre o corpo até o queixo — e que incha no
                quadro B, a partir do meio do fundo */}
            <g transform={`translate(${QUARTO.fundo.join(" ")})`}>
              <g>
                {trocaDe("scale", `1 1;${CAMA_NO_B}`)}
                <g transform={`translate(${QUARTO.fundo.map((n) => -n).join(" ")})`}>
                  <path d={QUARTO.frenteEsquerda} fill={C.frenteClara} />
                  <path d={QUARTO.frenteDireita} fill={C.frenteEscura} />
                  <path d={QUARTO.tampo} fill={C.tampo} />
                  <path d={QUARTO.luz} clipPath={`url(#${idFiltro}-pufe)`} fill={C.luar} />
                  {/* a costura, um fio azul médio como na referência, e o
                      contorno de fora por cima de tudo */}
                  <path
                    d={QUARTO.costuras}
                    fill="none"
                    stroke={C.costura}
                    strokeWidth={TRACO.fino}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path d={QUARTO.contorno} fill="none" {...contorno} strokeWidth={TRACO.grosso} />
                  {/* a mãozinha segurando a borda do cobertor */}
                  <g transform={MAOZINHA.lugar}>
                    <path
                      d={MAOZINHA.forma}
                      fill={comPresente ? "#fff" : C.pele}
                      {...(comPresente ? contornoEscuro : contorno)}
                      strokeWidth={TRACO.fino}
                    />
                    <path
                      d={MAOZINHA.dedos}
                      fill="none"
                      {...(comPresente ? contornoEscuro : contorno)}
                      strokeWidth={TRACO.fino}
                    />
                  </g>
                </g>
              </g>
            </g>
          </g>
        </g>

        {/* os Z, com a borda branca no próprio traço: dois no quadro A,
            três no B */}
        {[
          ["A", ZZ_A],
          ["B", ZZ_B],
        ].map(([qual, zs]) =>
          quadro(
            qual,
            <g key={qual}>
              {zs.map(([x, y, h, giro]) => (
                <g key={`${x} ${y}`} transform={`translate(${x} ${y}) rotate(${giro}) skewX(-8)`}>
                  <path
                    d={letraZ(h)}
                    fill={C.magenta}
                    stroke="#fff"
                    strokeWidth="2.6"
                    strokeLinejoin="round"
                    paintOrder="stroke"
                  />
                  {/* o mesmo Z de novo, só o traço na cor dele: arredonda
                      as quinas da letra por dentro da borda branca */}
                  <path
                    d={letraZ(h)}
                    fill="none"
                    stroke={C.magenta}
                    strokeWidth="0.8"
                    strokeLinejoin="round"
                  />
                </g>
              ))}
            </g>
          )
        )}
      </>
    );
  },

  // ---------- 12. Árvore ----------
  // Ver "a árvore" lá em cima. De trás para a frente: as pétalas no chão,
  // os dois troncos (sombra, casca, lado da luz, listras), os cachos de
  // flores (de baixo para cima, os do alto por último), o varal e, por
  // cima de tudo, as pétalas que caem.
  arvore: ({ idFiltro, vivo }) => {
    const id = (n) => `${idFiltro}-${n}`;
    const ref = (n) => `#${id(n)}`;
    const vento = (v) =>
      vivo &&
      v.balanco && (
        <animateTransform
          attributeName="transform"
          type="rotate"
          values={v.balanco}
          keyTimes="0;0.25;0.5;0.75;1"
          calcMode="spline"
          keySplines={BALANCO_SUAVE}
          dur={v.dur}
          begin={v.begin}
          repeatCount="indefinite"
          additive="sum"
        />
      );
    const { varal } = ARVORE;
    return (
      <>
        <defs>
          <path id={id("casca")} d={ARVORE.casca} />
          <path id={id("petala")} d={PETALA} />
          {/* nomes de uma letra: a flor é usada centenas de vezes por
              moldura. Dois tamanhos, cada um em dois giros. */}
          <g id={id("a")}>
            <path d={FLOR} />
            <circle r="0.34" fill={FLORADA.miolo} />
          </g>
          <use id={id("b")} href={ref("a")} transform="rotate(36)" />
          <use id={id("c")} href={ref("a")} transform="scale(1.32)" />
          <use id={id("d")} href={ref("a")} transform="scale(1.32) rotate(36)" />
          {/* o desfoque do fundo dos cachos: a borda macia da referência */}
          <filter id={id("macio")} x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="1.3" />
          </filter>
        </defs>
        {ARVORE.petalasNoChao.map(({ cor, petalas }, k) => (
          <g key={k} fill={cor}>
            {petalas.map((transform, i) => (
              <use key={i} href={ref("petala")} transform={transform} />
            ))}
          </g>
        ))}
        <use href={ref("casca")} fill={TRONCO.sombra} transform="translate(0.8 0.6)" />
        <use href={ref("casca")} fill={TRONCO.casca} />
        <path d={ARVORE.luz} fill={TRONCO.luz} opacity="0.7" />
        <path
          d={ARVORE.listras}
          fill="none"
          stroke={TRONCO.luz}
          strokeWidth="0.55"
          strokeLinecap="round"
        />
        {ARVORE.cachos.map((c, k) => (
          <g key={k}>
            {vento(c)}
            <path d={c.halo} fill={FLORADA.alto} opacity="0.45" filter={`url(${ref("macio")})`} />
            <path d={c.base} fill={FLORADA.vao} opacity="0.85" filter={`url(${ref("macio")})`} />
            {[FLORADA.vao, FLORADA.baixo, FLORADA.meio, FLORADA.alto].map((cor, j) => (
              <g key={j} fill={cor}>
                {c.flores[j].map(([x, y, v], i) => (
                  <use key={i} href={ref(v)} x={x} y={y} />
                ))}
              </g>
            ))}
          </g>
        ))}
        <path d={varal.fio} fill="none" stroke={TRONCO.sombra} strokeWidth="0.5" />
        {varal.bandeiras.map((b, i) => (
          <path key={i} d={BANDEIRA} fill={b.cor} transform={b.transform}>
            {vento(b)}
          </path>
        ))}
        {ARVORE.queda.map((f, i) =>
          vivo ? (
            <g key={i} fill={f.cor}>
              <animateMotion
                path={f.caminho}
                keyPoints="0;1;1"
                keyTimes="0;0.7;1"
                calcMode="linear"
                dur={f.dur}
                begin={f.begin}
                repeatCount="indefinite"
              />
              <animate
                attributeName="opacity"
                values="0;1;1;0;0"
                keyTimes="0;0.06;0.6;0.7;1"
                dur={f.dur}
                begin={f.begin}
                repeatCount="indefinite"
              />
              <use href={ref("petala")} transform={`scale(${f.escala})`}>
                <animateTransform
                  attributeName="transform"
                  type="rotate"
                  from="0"
                  to={f.sentido * 360}
                  dur={f.giro}
                  repeatCount="indefinite"
                  additive="sum"
                />
                <animateTransform
                  attributeName="transform"
                  type="scale"
                  values="1 1;0.15 1;-1 1;0.15 1;1 1"
                  dur={f.vira}
                  repeatCount="indefinite"
                  additive="sum"
                />
              </use>
            </g>
          ) : (
            f.parada && <use key={i} href={ref("petala")} fill={f.cor} transform={f.parada} />
          )
        )}
      </>
    );
  },

  // ---------- 13. Vampiro ----------
  // Ver "o vampiro" lá em cima. De trás para a frente: os cabelos dos
  // dois lados, os cachos e as caveiras dos cantos de baixo, o morcego de
  // baixo e, por último, o demônio do alto, que fica por cima das pontas
  // dos cabelos.
  vampiro: ({ idFiltro, vivo }) => {
    const id = (n) => `${idFiltro}-${n}`;
    const ref = (n) => `#${id(n)}`;
    const girar = (values, dur, begin = "0s", centro = "") =>
      vivo && (
        <animateTransform
          attributeName="transform"
          type="rotate"
          values={values
            .split(";")
            .map((v) => `${v}${centro}`)
            .join(";")}
          calcMode="spline"
          keySplines={Array(values.split(";").length - 1)
            .fill(".45 0 .55 1")
            .join(";")}
          dur={dur}
          begin={begin}
          repeatCount="indefinite"
          additive="sum"
        />
      );
    const asas = ({ ombro, escala }, bate) =>
      [1, -1].map((lado) => (
        <g key={lado} transform={`scale(${lado} 1) translate(${ombro} 0) scale(${escala})`}>
          <g>
            {bate}
            <use
              href={ref("asa")}
              {...NANQUIM}
              fill={`url(${ref("membrana")})`}
              strokeWidth={NANQUIM.strokeWidth / escala}
            />
            {/* a trama clara na membrana, mais densa perto do corpo, onde
                a asa dobra e escurece */}
            <g clipPath={`url(${ref("recorte-asa")})`} opacity="0.2">
              <ellipse cx="9" cy="0" rx="11" ry="9" fill={`url(${ref("trama-clara")})`} />
            </g>
            <use
              href={ref("dobras")}
              fill="none"
              stroke="#fff"
              strokeOpacity="0.14"
              strokeWidth={0.32 / escala}
              strokeLinecap="round"
            />
            {/* junto dos ossos a membrana escurece (é onde ela é mais
                grossa) — o que faz o resto dela parecer translúcido — e as
                veias saem dos ossos, finas */}
            <g clipPath={`url(${ref("recorte-asa")})`}>
              <use
                href={ref("dedos")}
                fill="none"
                stroke="#000"
                strokeOpacity="0.55"
                strokeWidth={2.6 / escala}
                strokeLinecap="round"
              />
              <use
                href={ref("veias")}
                fill="none"
                stroke={SANGUE.vivo}
                strokeOpacity="0.45"
                strokeWidth={0.28 / escala}
                strokeLinecap="round"
              />
            </g>
            {/* os ossos dos dedos: um traço preto grosso, com o fio claro
                por cima, e os nós */}
            <use
              href={ref("dedos")}
              fill="none"
              stroke="#000"
              strokeWidth={1.1 / escala}
              strokeLinecap="round"
            />
            <use
              href={ref("dedos")}
              fill="none"
              stroke="#fff"
              strokeOpacity="0.42"
              strokeWidth={0.45 / escala}
              strokeLinecap="round"
            />
            <use
              href={ref("nos")}
              fill="#000"
              stroke="#fff"
              strokeOpacity="0.4"
              strokeWidth={0.3 / escala}
            />
            <use
              href={ref("braco")}
              fill="none"
              stroke="#fff"
              strokeOpacity="0.5"
              strokeWidth={0.7 / escala}
              strokeLinecap="round"
            />
            <use href={ref("garra")} {...NANQUIM} strokeWidth={NANQUIM.strokeWidth / escala} />
          </g>
        </g>
      ));
    // ---------- o olho de fera ----------
    // Era uma amêndoa vermelha chapada. Agora é olho: o brilho em volta,
    // a íris em degradê de fogo (ouro no meio, sangue na borda), a pupila
    // em fenda, o reflexo e a pálpebra de cima marcada a nanquim. A
    // ponta de dentro do olho (o lado do nariz) fica no +x; o giro
    // inclina para a cara de brava, e `espelho` desenha o par.
    const olhoDeFera = (key, x, y, w, h, giro, espelho, pulsa = false) => {
      const amendoa = `M ${-w} ${r2(0.1 * h)} C ${r2(-0.5 * w)} ${r2(-1.15 * h)} ${r2(0.45 * w)} ${r2(-1.2 * h)} ${w} ${r2(0.15 * h)} C ${r2(0.4 * w)} ${r2(0.95 * h)} ${r2(-0.5 * w)} ${r2(0.9 * h)} ${-w} ${r2(0.1 * h)} Z`;
      const palpebra = `M ${r2(-1.08 * w)} ${r2(0.05 * h)} C ${r2(-0.5 * w)} ${r2(-1.28 * h)} ${r2(0.45 * w)} ${r2(-1.32 * h)} ${r2(1.08 * w)} ${r2(0.1 * h)}`;
      return (
        <g
          key={key}
          transform={`translate(${x} ${y})${espelho ? " scale(-1 1)" : ""} rotate(${giro})`}
        >
          <path d={amendoa} fill={SANGUE.vivo} filter={`url(${ref("brasa")})`} opacity="0.85">
            {pulsa && vivo && (
              <animate
                attributeName="opacity"
                values="0.5;1;0.5"
                dur="2.4s"
                repeatCount="indefinite"
              />
            )}
          </path>
          <path d={amendoa} fill={`url(${ref("iris")})`} />
          <ellipse
            cx={r2(0.12 * w)}
            cy={r2(-0.05 * h)}
            rx={r2(0.12 * w)}
            ry={r2(0.66 * h)}
            fill="#000"
          />
          <circle cx={r2(-0.2 * w)} cy={r2(-0.32 * h)} r={r2(0.2 * h)} fill="#fff" opacity="0.9" />
          <path
            d={palpebra}
            fill="none"
            stroke="#000"
            strokeWidth={r2(0.34 * h)}
            strokeLinecap="round"
          />
        </g>
      );
    };
    const lado = (
      <>
        {/* ---------- a aura ----------
            As mechas vermelhas de novo, borradas e por trás: o brilho
            que faz o cabelo parecer queimar em vez de estar só pintado.
            Viva, ela pulsa devagar. */}
        <g filter={`url(${ref("aura")})`} opacity="0.6">
          {vivo && (
            <animate
              attributeName="opacity"
              values="0.4;0.7;0.4"
              dur="4s"
              repeatCount="indefinite"
            />
          )}
          {MECHAS.filter(([cor]) => cor === "cor").map(([, d], i) => (
            <path key={i} d={d} fill={SANGUE.vivo} />
          ))}
        </g>
        {MECHAS.map(([cor, d], i) => (
          <path
            key={i}
            d={d}
            fill={cor === "cor" ? `url(${ref("mecha")})` : CABELO[cor]}
            // o contorno dá acabamento: o preto ganha o fio da tinta do
            // tema (senão some no fundo escuro), e o vermelho, um fio
            // mais escuro dele mesmo
            stroke={cor === "preto" ? "var(--ink)" : cor === "cor" ? CABELO.contorno : "none"}
            strokeWidth="0.3"
            strokeOpacity={cor === "preto" ? 0.45 : 1}
            strokeLinejoin="round"
          />
        ))}
        {ESPIOES.map(([x, y, giro, atraso]) => (
          <g key={y} transform={`translate(${x} ${y}) rotate(${giro}) scale(1.25)`}>
            {/* o escuro do rosto escondido no cabelo: sem ele, o olho
                vermelho sumia no fio vermelho que passa por baixo */}
            <ellipse rx="5.2" ry="2.3" fill="#000" filter={`url(${ref("sombra")})`} />
            <path
              d="M -5.4 0 Q -2.6 -2.6 0 -0.8 Q 2.6 -2.6 5.4 0 Q 2.6 2 0 0.7 Q -2.6 2 -5.4 0 Z"
              fill="#000"
            />
            <g>
              {vivo && (
                <animateTransform
                  attributeName="transform"
                  type="scale"
                  values="1 1;1 1;1 0.1;1 1;1 1"
                  keyTimes="0;0.86;0.9;0.94;1"
                  dur="5s"
                  begin={atraso}
                  repeatCount="indefinite"
                />
              )}
              {olhoDeFera("e", -2.55, -0.2, 1.65, 0.85, 12, false)}
              {olhoDeFera("d", 2.55, -0.2, 1.65, 0.85, 12, true)}
            </g>
          </g>
        ))}
        {/* as brasas: fagulhas que sobem da aura, por fora da foto. Só
            na moldura viva — paradas, eram pontinhos soltos que liam
            como sujeira */}
        {BRASAS.map(([x, y, sobe, dur, atraso], i) =>
          vivo ? (
            <circle key={i} cx={x} cy={y} r="0.55" fill={SANGUE.brilho}>
              <animate
                attributeName="cy"
                values={`${y};${y - sobe}`}
                dur={dur}
                begin={atraso}
                repeatCount="indefinite"
              />
              <animate
                attributeName="cx"
                values={`${x};${x - 2.5};${x + 0.5}`}
                dur={dur}
                begin={atraso}
                repeatCount="indefinite"
              />
              <animate
                attributeName="opacity"
                values="0;1;0.8;0"
                keyTimes="0;0.15;0.7;1"
                dur={dur}
                begin={atraso}
                repeatCount="indefinite"
              />
            </circle>
          ) : null
        )}
      </>
    );
    const [cx, cy, esc, giro] = CAVEIRA_DO_CANTO;
    const canto = (
      <>
        {CACHOS.map(([cor, pts], i) => (
          <path
            key={i}
            d={galho(pts, 8)}
            fill={cor === "cor" ? `url(${ref("mecha")})` : CABELO[cor]}
            stroke={cor === "preto" ? "var(--ink)" : CABELO.contorno}
            strokeWidth="0.3"
            strokeOpacity={cor === "preto" ? 0.45 : 1}
          />
        ))}
        <g transform={`translate(${cx} ${cy}) rotate(${giro}) scale(${esc})`}>
          {/* o vão escuro da boca, por trás de tudo */}
          <path d={CRANIO.boca} fill="#000" />
          {/* a mandíbula fica atrás do crânio e um pouco caída */}
          <path
            d={CRANIO.mandibula}
            fill={`url(${ref("osso")})`}
            stroke="#000"
            strokeWidth={0.28 / esc}
          />
          <g clipPath={`url(${ref("osso-mandibula")})`}>
            <path d={RISCOS_DO_OSSO.a} stroke="#000" strokeOpacity="0.7" strokeWidth="0.032" />
          </g>
          {CRANIO.dentesDeBaixo.map((d, i) => (
            <path
              key={i}
              d={d}
              fill={`url(${ref("dente")})`}
              stroke="#000"
              strokeWidth={0.16 / esc}
              strokeLinejoin="round"
            />
          ))}
          <path
            d={CRANIO.cabeca}
            fill={`url(${ref("osso")})`}
            stroke="#000"
            strokeWidth={0.3 / esc}
          />
          {/* a sombra em hachura, recortada no crânio: uma direção no lado
              longe da luz, as duas nas partes fundas, e as duas em volta
              das órbitas e do nariz (o preto deles cobre o miolo, e sobra
              o anel riscado que dá a profundidade) */}
          <g clipPath={`url(${ref("cranio")})`}>
            <g clipPath={`url(${ref("osso-sombra")})`}>
              <path d={RISCOS_DO_OSSO.a} stroke="#000" strokeOpacity="0.7" strokeWidth="0.032" />
            </g>
            <g clipPath={`url(${ref("osso-funda")})`}>
              <path d={RISCOS_DO_OSSO.b} stroke="#000" strokeOpacity="0.7" strokeWidth="0.032" />
            </g>
          </g>
          <path
            d={CRANIO.relevo}
            fill="none"
            stroke={OSSO.linha}
            strokeWidth={0.34 / esc}
            strokeLinecap="round"
          />
          <path
            d={CRANIO.sutura}
            fill="none"
            stroke={OSSO.linha}
            strokeWidth={0.24 / esc}
            strokeLinejoin="round"
          />
          <path
            d={CRANIO.rachadura}
            fill="none"
            stroke="#000"
            strokeWidth={0.3 / esc}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {/* órbitas fundas: o halo de sombra em volta, o preto, a borda
              de baixo pegando a luz, e o brilho de fogo lá no fundo */}
          <path d={CRANIO.orbitas} fill={OSSO.sombra} transform="translate(0 0.02) scale(1.1)" />
          <path d={CRANIO.orbitas} fill="#000" />
          <path
            d={CRANIO.bordaDasOrbitas}
            fill="none"
            stroke="#fff"
            strokeOpacity="0.55"
            strokeWidth={0.3 / esc}
            strokeLinecap="round"
          />
          {/* o brilho de fogo bem no fundo, menor e mais para cima: a
              brasa lá dentro, e não um farol */}
          <g filter={`url(${ref("brasa")})`}>
            <circle cx="-0.6" cy="-0.1" r="0.085" fill={`url(${ref("iris")})`} />
            <circle cx="0.6" cy="-0.1" r="0.085" fill={`url(${ref("iris")})`} />
          </g>
          <path d={CRANIO.nariz} fill="#000" />
          <path d={CRANIO.septo} stroke={OSSO.sombra} strokeWidth={0.22 / esc} />
          {/* os dentes de cima, um a um, e as presas por cima deles */}
          {[...CRANIO.dentesDeCima, ...CRANIO.presas].map((d, i) => (
            <path
              key={i}
              d={d}
              fill={`url(${ref("dente")})`}
              stroke="#000"
              strokeWidth={0.17 / esc}
              strokeLinejoin="round"
            />
          ))}
          <path
            d={CRANIO.gengiva}
            fill="none"
            stroke={OSSO.linha}
            strokeWidth={0.22 / esc}
            strokeLinecap="round"
          />
          {/* as lágrimas de sangue: o rastro que escorre das órbitas */}
          <path d={CRANIO.lagrimas} fill={SANGUE.vivo} />
        </g>
        {vivo &&
          CRANIO.pingos.map(([ox, oy, atraso]) => {
            // a gota sai da ponta do rastro e cai PARA FORA, embaixo
            const rad = (giro * Math.PI) / 180;
            const px = cx + esc * (ox * Math.cos(rad) - oy * Math.sin(rad));
            const py = cy + esc * (ox * Math.sin(rad) + oy * Math.cos(rad));
            return (
              <circle key={ox} r="0.75" fill={SANGUE.vivo} cx={r1(px)} cy={r1(py)}>
                <animate
                  attributeName="cy"
                  values={`${r1(py)};${r1(py)};${r1(py + 12)}`}
                  keyTimes="0;0.35;1"
                  calcMode="spline"
                  keySplines="0 0 1 1;.5 0 1 1"
                  dur="2.8s"
                  begin={atraso}
                  repeatCount="indefinite"
                />
                <animate
                  attributeName="opacity"
                  values="0;1;1;0"
                  keyTimes="0;0.2;0.8;1"
                  dur="2.8s"
                  begin={atraso}
                  repeatCount="indefinite"
                />
              </circle>
            );
          })}
      </>
    );
    return (
      <>
        <defs>
          <path id={id("asa")} d={ASA.forma} />
          <path id={id("dedos")} d={ASA.dedos} />
          <path id={id("braco")} d={ASA.braco} />
          <path id={id("dobras")} d={ASA.dobras} />
          <path id={id("garra")} d={ASA.garra} />
          <path id={id("nos")} d={ASA.nos} />
          <path id={id("veias")} d={ASA.veias} />
          {/* o volume das mechas vermelhas: escuras na borda de fora,
              acesas no meio, como um fio redondo */}
          <linearGradient id={id("mecha")} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor={CABELO.escuro} />
            <stop offset="0.3" stopColor={CABELO.fundo} />
            <stop offset="0.58" stopColor={CABELO.cor} />
            <stop offset="0.8" stopColor={CABELO.luz} />
            <stop offset="1" stopColor={CABELO.fundo} />
          </linearGradient>
          {/* o osso: claro onde bate a luz (alto e esquerda), cinza nas
              bordas — é o que tira a caveira do recorte chapado */}
          <radialGradient id={id("osso")} cx="0.36" cy="0.3" r="0.8">
            <stop offset="0" stopColor="#fff" />
            <stop offset="0.55" stopColor={OSSO.claro} />
            <stop offset="1" stopColor={OSSO.sombra} />
          </radialGradient>
          {/* a membrana da asa: quase translúcida perto do punho, com o
              vermelho do sangue passando por ela, e preta nas bordas */}
          <radialGradient id={id("membrana")} gradientUnits="userSpaceOnUse" cx="20" cy="-6" r="24">
            <stop offset="0" stopColor={SANGUE.membrana} />
            <stop offset="0.55" stopColor={SANGUE.membranaFunda} />
            <stop offset="1" stopColor="#000" />
          </radialGradient>
          {/* ---------- a sombra projetada ----------
              Morcegos, caveiras e broches soltam uma sombra curta para
              baixo e para a direita (a luz vem do alto e da esquerda):
              é ela que tira as peças do chapado e as põe POR CIMA da
              foto e do fundo. */}
          <filter id={id("relevo")} x="-20%" y="-20%" width="140%" height="150%">
            <feDropShadow dx="0.5" dy="1" stdDeviation="0.7" floodColor="#000" floodOpacity="0.5" />
          </filter>
          {/* o dente: claro onde bate a luz, acinzentando para a borda e
              para a ponta — cada dente com o seu */}
          <linearGradient id={id("dente")} x1="0" y1="0" x2="1" y2="0.4">
            <stop offset="0" stopColor={OSSO.claro} />
            <stop offset="0.35" stopColor="#fff" />
            <stop offset="1" stopColor={OSSO.sombra} />
          </linearGradient>
          {/* a íris: ouro no meio, sangue na borda */}
          <radialGradient id={id("iris")} cx="0.55" cy="0.5" r="0.62">
            <stop offset="0" stopColor={SANGUE.ouro} />
            <stop offset="0.35" stopColor={SANGUE.brilho} />
            <stop offset="0.7" stopColor={SANGUE.vivo} />
            <stop offset="1" stopColor={SANGUE.escuro} />
          </radialGradient>
          {/* ---------- a hachura ----------
              O acabamento da referência, que é desenho a pena: a sombra
              não é cinza chapado, é risco. Esta é a trama clara, para o
              pelo e a membrana dos morcegos (o risco claro sobre o preto
              é o que dá o volume); a das caveiras é desenhada risco a
              risco — ver `linhas`. */}
          <pattern
            id={id("trama-clara")}
            width="0.85"
            height="0.85"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(40)"
          >
            <line x1="0" y1="0" x2="0" y2="0.85" stroke="#fff" strokeWidth="0.2" />
          </pattern>
          {/* o pelo dos morcegos: um cinza-chumbo onde bate a luz, sumindo
              no preto — sem ele, a cabeça era um recorte chapado */}
          <radialGradient id={id("pelagem")} cx="0.36" cy="0.3" r="0.75">
            <stop offset="0" stopColor={PELO.luz} />
            <stop offset="0.55" stopColor={PELO.meio} />
            <stop offset="1" stopColor="#000" />
          </radialGradient>
          <clipPath id={id("cranio")}>
            <path d={CRANIO.cabeca} />
          </clipPath>
          {/* as regiões da hachura da caveira */}
          <clipPath id={id("osso-sombra")}>
            <path d={CRANIO.sombra} />
            <path d={CRANIO.orbitas} transform="scale(1.28)" />
            <path d={CRANIO.nariz} transform="translate(0 0.32) scale(1.6) translate(0 -0.32)" />
          </clipPath>
          <clipPath id={id("osso-funda")}>
            <path d={CRANIO.funda} />
            <path d={CRANIO.orbitas} transform="scale(1.16)" />
          </clipPath>
          <clipPath id={id("osso-mandibula")}>
            <path d={CRANIO.sombraDaMandibula} />
          </clipPath>
          <clipPath id={id("cabeca-demonio")}>
            <path d={DEMONIO.cabeca} />
          </clipPath>
          <clipPath id={id("recorte-asa")}>
            <path d={ASA.forma} />
          </clipPath>
          {/* o metal do broche: prata velha, clara no alto */}
          <linearGradient id={id("prata")} x1="0.2" y1="0" x2="0.8" y2="1">
            <stop offset="0" stopColor={METAL.claro} />
            <stop offset="0.5" stopColor={METAL.meio} />
            <stop offset="1" stopColor={METAL.escuro} />
          </linearGradient>
          {/* a pedra: acesa no alto e à esquerda, funda embaixo */}
          <radialGradient id={id("pedra")} cx="0.35" cy="0.3" r="0.75">
            <stop offset="0" stopColor={SANGUE.brilho} />
            <stop offset="0.45" stopColor={SANGUE.vivo} />
            <stop offset="1" stopColor={SANGUE.escuro} />
          </radialGradient>
          {/* o halo: a aura dos cabelos e o contraluz atrás do demônio */}
          <filter id={id("aura")} x="-60%" y="-20%" width="220%" height="140%">
            <feGaussianBlur stdDeviation="2.4" />
          </filter>
          <filter id={id("sombra")} x="-40%" y="-80%" width="180%" height="260%">
            <feGaussianBlur stdDeviation="0.8" />
          </filter>
          {/* o brilho em volta dos olhos vermelhos */}
          <filter id={id("brasa")} x="-80%" y="-200%" width="260%" height="500%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="0.7" result="halo" />
            <feMerge>
              <feMergeNode in="halo" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* ---------- o fio da moldura ----------
            Uma borda fina em volta da foto, preta com um fio de sangue
            por dentro: é ela que amarra as peças (os morcegos em cima e
            embaixo, os cabelos e as caveiras dos lados) numa moldura só,
            em vez de enfeites soltos em volta de um quadrado. */}
        <path d={quadro(1.6)} fill="none" stroke="#000" strokeWidth="2.6" />
        <path d={quadro(1.6)} fill="none" stroke={SANGUE.vivo} strokeWidth="0.7" />
        <path
          d={quadro(3.2)}
          fill="none"
          stroke="var(--ink)"
          strokeWidth="0.35"
          strokeOpacity="0.5"
        />

        {/* os cabelos: o esquerdo, e o direito espelhado. Vivos, balançam
            devagar em volta do alto de cada lado */}
        <g>
          {girar("0;1;0;-0.6;0", "7s", "0s", " -2 -4")}
          {lado}
        </g>
        <g transform="translate(100 0) scale(-1 1)">
          <g>
            {girar("0;1;0;-0.6;0", "7s", "-3.5s", " -2 -4")}
            {lado}
          </g>
        </g>

        {/* os cantos de baixo */}
        <g filter={`url(${ref("relevo")})`}>
          <g>{canto}</g>
          <g transform="translate(100 0) scale(-1 1)">{canto}</g>
        </g>

        {/* o morcego de baixo: bate as asas e sobe e desce */}
        <g transform={MORCEGO.lugar} filter={`url(${ref("relevo")})`}>
          {/* o contraluz, como o do demônio, menor */}
          <circle cy="-2" r="5.5" fill={SANGUE.vivo} opacity="0.4" filter={`url(${ref("aura")})`} />
          <g>
            {vivo && (
              <animateTransform
                attributeName="transform"
                type="translate"
                values="0 0;0 -1.6;0 0"
                dur="0.9s"
                repeatCount="indefinite"
                additive="sum"
              />
            )}
            {asas(MORCEGO.asas, girar("-14;22;-14", "0.45s"))}
            <path
              d={MORCEGO.pes}
              fill="none"
              stroke="var(--ink)"
              strokeWidth="0.35"
              strokeLinecap="round"
            />
            <path d={MORCEGO.corpo} {...NANQUIM} fill={`url(${ref("pelagem")})`} />
            {/* a barriga, um tom acima do preto, e o pelo dela */}
            <ellipse cy="1.2" rx="1.4" ry="2.8" fill={SANGUE.membranaFunda} />
            <path
              d="M -0.8 -0.6 l 0.4 0.5 M 0.8 -0.6 l -0.4 0.5 M -0.9 1.2 l 0.4 0.4 M 0.9 1.2 l -0.4 0.4 M 0 2.4 l 0 0.6"
              fill="none"
              stroke="var(--ink)"
              strokeOpacity="0.4"
              strokeWidth="0.22"
              strokeLinecap="round"
            />
            <path d={MORCEGO.cabeca} {...NANQUIM} fill={`url(${ref("pelagem")})`} />
            <path d={MORCEGO.orelhas} fill={SANGUE.escuro} />
            <path
              d="M -1.6 -4.6 C -1.9 -5.2 -1.8 -5.9 -1.45 -6.2 C -1.3 -5.7 -1.3 -5.1 -1.6 -4.6 Z M 1.6 -4.6 C 1.9 -5.2 1.8 -5.9 1.45 -6.2 C 1.3 -5.7 1.3 -5.1 1.6 -4.6 Z"
              {...NANQUIM}
              strokeWidth="0.2"
            />
            <path d={MORCEGO.presas} fill="#fff" />
            {olhoDeFera("e", -0.9, -3.95, 0.62, 0.42, 14, false)}
            {olhoDeFera("d", 0.9, -3.95, 0.62, 0.42, 14, true)}
          </g>
        </g>

        {/* o demônio do alto */}
        <g transform={DEMONIO.lugar} filter={`url(${ref("relevo")})`}>
          {asas(DEMONIO.asas, girar("0;-5;0", "3.2s"))}
          <g transform={`scale(${DEMONIO.escala})`}>
            {/* o contraluz vermelho atrás da cabeça */}
            <circle cy="-1" r="10" fill={SANGUE.vivo} opacity="0.55" filter={`url(${ref("aura")})`}>
              {vivo && (
                <animate
                  attributeName="opacity"
                  values="0.35;0.65;0.35"
                  dur="3.2s"
                  repeatCount="indefinite"
                />
              )}
            </circle>
            <path d={DEMONIO.gola} {...NANQUIM} strokeOpacity="0.55" />
            <path d={DEMONIO.cabeca} {...NANQUIM} fill={`url(${ref("pelagem")})`} />
            {/* a trama clara do lado da luz, recortada na cabeça */}
            <g clipPath={`url(${ref("cabeca-demonio")})`} opacity="0.28">
              <ellipse cx="-3.6" cy="-6" rx="5.5" ry="4.5" fill={`url(${ref("trama-clara")})`} />
            </g>
            <path d={DEMONIO.orelhas} fill={SANGUE.escuro} />
            <path d={DEMONIO.tragos} {...NANQUIM} />
            {/* o pelo: riscos curtos de tinta na testa e nas bochechas */}
            <path
              d={DEMONIO.pelo}
              fill="none"
              stroke="var(--ink)"
              strokeOpacity="0.4"
              strokeWidth="0.28"
              strokeLinecap="round"
            />
            <path
              d={DEMONIO.dobrasDasOrelhas}
              fill="none"
              stroke="#000"
              strokeWidth="0.45"
              strokeLinecap="round"
            />
            <path
              d={DEMONIO.topete}
              fill="none"
              stroke="var(--ink)"
              strokeWidth="0.35"
              strokeLinejoin="round"
              strokeOpacity="0.7"
            />
            <path
              d={DEMONIO.sobrancelhas}
              fill="none"
              stroke="var(--ink)"
              strokeWidth="0.7"
              strokeLinecap="round"
            />
            {olhoDeFera("e", -3.35, -2.05, 2.3, 1.05, 16, false, true)}
            {olhoDeFera("d", 3.35, -2.05, 2.3, 1.05, 16, true, true)}
            <path d={DEMONIO.folha} {...NANQUIM} fill={`url(${ref("pelagem")})`} />
            <path d={DEMONIO.focinho} {...NANQUIM} strokeWidth="0.35" />
            <path d={DEMONIO.boca} fill={SANGUE.escuro} stroke="#000" strokeWidth="0.4" />
            <ellipse
              cx={DEMONIO.lingua[0]}
              cy={DEMONIO.lingua[1]}
              rx={DEMONIO.lingua[2]}
              ry={DEMONIO.lingua[3]}
              fill={SANGUE.vivo}
              opacity="0.7"
            />
            <path d={DEMONIO.presas} fill="#fff" />
            <circle cx={DEMONIO.gota[0]} cy={DEMONIO.gota[1]} r="0.7" fill={SANGUE.vivo}>
              {vivo && (
                <animate
                  attributeName="r"
                  values="0.4;0.95;0.4"
                  dur="2.6s"
                  repeatCount="indefinite"
                />
              )}
            </circle>
          </g>
        </g>

        {/* os broches, por cima da ponta das asas e do alto do cabelo */}
        {[undefined, "translate(100 0) scale(-1 1)"].map((t, i) => (
          <g key={i} transform={t}>
            <g transform={BROCHE.lugar} filter={`url(${ref("relevo")})`}>
              {/* a gota balança devagar na correntinha */}
              <g>
                {girar("-8;8;-8", "2.6s", i ? "-1.3s" : "0s", " 0 3.4")}
                <path
                  d={BROCHE.corrente}
                  fill="none"
                  stroke={METAL.meio}
                  strokeWidth="0.45"
                  strokeLinecap="round"
                />
                <path
                  d={BROCHE.gota}
                  fill={`url(${ref("pedra")})`}
                  stroke="#000"
                  strokeWidth="0.35"
                />
              </g>
              {/* os arabescos: o preto por baixo e a prata por cima */}
              <path
                d={BROCHE.arabescos}
                fill="none"
                stroke="#000"
                strokeWidth="1.3"
                strokeLinecap="round"
              />
              <path
                d={BROCHE.arabescos}
                fill="none"
                stroke={`url(${ref("prata")})`}
                strokeWidth="0.6"
                strokeLinecap="round"
              />
              <ellipse
                rx="3"
                ry="3.7"
                fill={`url(${ref("prata")})`}
                stroke="#000"
                strokeWidth="0.35"
              />
              {/* o aro de contas: um tracejado de traço zero e ponta
                  redonda vira uma fileira de bolinhas */}
              <ellipse
                rx="2.62"
                ry="3.3"
                fill="none"
                stroke={METAL.escuro}
                strokeWidth="0.42"
                strokeDasharray="0 0.78"
                strokeLinecap="round"
              />
              <ellipse
                rx="2.1"
                ry="2.75"
                fill={`url(${ref("pedra")})`}
                stroke="#000"
                strokeWidth="0.3"
              />
              {/* o reflexo da pedra: uma faixa curva de janela, e um ponto */}
              <path
                d="M -1.3 -1.2 Q -1 -2.2 0 -2.3 Q -0.7 -1.9 -0.9 -1 Z"
                fill="#fff"
                opacity="0.8"
              />
              <circle cx="0.9" cy="1.3" r="0.25" fill="#fff" opacity="0.45" />
            </g>
          </g>
        ))}
      </>
    );
  },
  // ---------- 14. Inverno ----------
  // O céu de neve e alguém enrolado no cobertor — ver "o inverno" lá em
  // cima. Como na Soneca, `comPresente` é quem OLHA ter a cortesia
  // (`inverno`): com ela, quem se enrola é a Beatrice; sem ela, o ursinho.
  // Enquanto o pedaço da Beatrice desce, o cobertor fica sem ninguém.
  //
  // Viva, as estrelas, as cruzinhas e os brilhos pulsam cada um na sua
  // hora, os pontinhos piscam, os flocos giram devagar (um sexto de volta,
  // que no floco é o desenho de novo) e a cabeça de quem se enrola tomba
  // de um lado para o outro.
  inverno: ({ idFiltro, vivo, comPresente }) => {
    const C = COR_DO_INVERNO;
    const contorno = { stroke: C.tinta, strokeLinejoin: "round", strokeLinecap: "round" };
    const T = { silhueta: 1.1, rosto: 0.85, detalhe: 0.55 };
    const pulso = (p) =>
      vivo && (
        <animateTransform
          attributeName="transform"
          type="scale"
          values="1;0.78;1"
          keyTimes="0;0.5;1"
          calcMode="spline"
          keySplines=".45 0 .55 1;.45 0 .55 1"
          dur={CICLO_DO_CEU}
          begin={`-${p.atraso}s`}
          repeatCount="indefinite"
        />
      );
    const pecaDoCeu = (p) => {
      const [borda, fio, recheio] = TINTA_DO_INVERNO[p.cor].map((k) => C[k]);
      let desenho;
      if (p.peca === "estrela") {
        const grossa = r1(Math.min(2.2, p.tam * 0.3));
        const dentro = r1(Math.min(1.7, p.tam * 0.22));
        desenho = (
          <>
            <path
              d={estrelaFofa(p.tam, p.semente)}
              fill={fio}
              stroke={borda}
              strokeWidth={grossa}
              strokeLinejoin="round"
            />
            <path d={estrelaFofa(p.tam - dentro, p.semente)} fill={recheio} />
            {pulso(p)}
          </>
        );
      } else if (p.peca === "floco") {
        const d = flocoDeNeve(p.tam);
        desenho = (
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d={d} stroke={borda} strokeWidth={r1(Math.min(2.8, p.tam * 0.27))} />
            <path d={d} stroke={recheio} strokeWidth={r1(Math.min(1.3, p.tam * 0.12))} />
            {vivo && (
              <animateTransform
                attributeName="transform"
                type="rotate"
                values="0;60"
                dur="9s"
                repeatCount="indefinite"
              />
            )}
          </g>
        );
      } else if (p.peca === "ponto") {
        desenho = (
          <circle r={p.tam} fill={recheio} stroke={borda} strokeWidth="0.45">
            {vivo && (
              <animate
                attributeName="opacity"
                values="1;0.2;1"
                dur={CICLO_DO_CEU}
                begin={`-${p.atraso}s`}
                repeatCount="indefinite"
              />
            )}
          </circle>
        );
      } else {
        desenho = (
          <>
            <path
              d={p.peca === "cruzinha" ? cruzinha(...p.tam) : brilho(...p.tam)}
              fill={recheio}
              stroke={borda}
              strokeWidth="0.7"
              strokeLinejoin="round"
            />
            {pulso(p)}
          </>
        );
      }
      return (
        <g key={`${p.x} ${p.y}`} transform={`translate(${p.x} ${p.y}) rotate(${p.giro})`}>
          <g>{desenho}</g>
        </g>
      );
    };
    // a cabeça (e o que vai com ela) tomba em volta do pescoço
    const balanca = (desenho, chave) => (
      <g key={chave}>
        {vivo && (
          <animateTransform
            attributeName="transform"
            type="rotate"
            values={BALANCO_DO_INVERNO.valores}
            dur={BALANCO_DO_INVERNO.dur}
            calcMode="spline"
            keyTimes="0;0.25;0.5;0.75;1"
            keySplines=".45 0 .55 1;.45 0 .55 1;.45 0 .55 1;.45 0 .55 1"
            repeatCount="indefinite"
          />
        )}
        {desenho}
      </g>
    );
    const E = EMBRULHO;
    // O capuz é desenhado por quem se enrola, ANTES da cabeça (ele fica
    // atrás dela), e no tamanho da cabeça de cada um.
    const capuz = (escala) => (
      <g key="capuz" transform={escala === 1 ? undefined : `scale(${escala})`}>
        <path d={E.capuz} fill={C.cobertor} {...contorno} strokeWidth={T.silhueta / escala} />
        <path
          d={E.bordaDoCapuz}
          fill="none"
          stroke={C.tinta}
          strokeWidth={3.6 / escala}
          strokeLinecap="round"
        />
        <path
          d={E.bordaDoCapuz}
          fill="none"
          stroke={C.forro}
          strokeWidth={2.3 / escala}
          strokeLinecap="round"
        />
      </g>
    );
    const cobertor = (
      <g key="cobertor">
        <path d={E.cobertor} fill={C.cobertor} />
        <clipPath id={`${idFiltro}-cobertor`}>
          <path d={E.cobertor} />
        </clipPath>
        <g clipPath={`url(#${idFiltro}-cobertor)`}>
          <path d={E.sombraDaAba} fill={C.sombraDoCobertor} />
          <path d={E.abaDeCima} fill={C.cobertor} />
          <path d={E.sombra} fill={C.sombraDoCobertor} />
          <path
            d={E.luz}
            fill="none"
            stroke={C.luzDoCobertor}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          {E.estampa.map(([x, y, r]) => (
            <path
              key={`${x} ${y}`}
              d={ESTRELINHA(r)}
              transform={`translate(${x} ${y})`}
              fill={C.amarelo}
              stroke={C.amareloBorda}
              strokeWidth="0.3"
            />
          ))}
          <path
            d={E.dobras}
            fill="none"
            stroke={C.sombraDoCobertor}
            strokeWidth="0.8"
            strokeLinecap="round"
          />
          {/* o forro: o barrado claro na borda da aba e na barra */}
          <g fill="none" strokeLinecap="round">
            <path d={`${E.aba} ${E.barra}`} stroke={C.tinta} strokeWidth="3.6" />
            <path d={`${E.aba} ${E.barra}`} stroke={C.forro} strokeWidth="2.3" />
          </g>
        </g>
        <path d={E.cobertor} fill="none" {...contorno} strokeWidth={T.silhueta} />
        {/* as mangas: um tubo do próprio pano (o traço por baixo, gordo, faz
            o contorno), a dobra do cotovelo e a boca clara de cada uma */}
        <g fill="none" strokeLinecap="round">
          <path d={E.mangas} stroke={C.tinta} strokeWidth="7.8" />
          <path d={E.mangas} stroke={C.cobertor} strokeWidth="5.8" />
          <path d={E.cotovelos} stroke={C.sombraDoCobertor} strokeWidth="0.8" />
        </g>
        {E.bocas.map(([x, y, giro]) => (
          <ellipse
            key={x}
            cx={x}
            cy={y}
            rx="1.5"
            ry="3.2"
            transform={`rotate(${giro} ${x} ${y})`}
            fill={C.forro}
            {...contorno}
            strokeWidth={T.detalhe}
          />
        ))}
      </g>
    );
    const livro = (corDasMaos) => (
      <g key="livro" transform={E.livro}>
        {/* as páginas aparecem na borda de cima e na da direita */}
        <rect
          x="-5.4"
          y="-6.6"
          width="11.8"
          height="13"
          rx="1"
          fill={C.paginas}
          {...contorno}
          strokeWidth={T.detalhe}
        />
        <rect
          x="-6.4"
          y="-6"
          width="12"
          height="13"
          rx="1.2"
          fill={C.capa}
          {...contorno}
          strokeWidth={T.rosto}
        />
        <rect x="-6.4" y="-6" width="2.4" height="13" rx="1" fill={C.sombraDaCapa} />
        <g fill="none" stroke={C.ouro} strokeWidth="0.45">
          <path d="M -5.6 -4.4 H -4.4 M -5.6 5.4 H -4.4" />
          <circle cx="0.8" cy="0.5" r="3.4" />
          <circle cx="0.8" cy="0.5" r="1.8" />
          <path d="M 0.8 -3.6 V 4.6" />
        </g>
        {E.maos.map(([x, y]) => (
          <g key={x} transform={`translate(${x} ${y})`}>
            <ellipse rx="2.1" ry="2.5" fill={corDasMaos} {...contorno} strokeWidth={T.detalhe} />
            <path
              d={x < 0 ? "M 0.2 -0.8 H 2 M 0.2 0.6 H 2" : "M -0.2 -0.8 H -2 M -0.2 0.6 H -2"}
              fill="none"
              {...contorno}
              strokeWidth="0.35"
            />
          </g>
        ))}
      </g>
    );
    const U = URSINHO;
    return (
      <>
        <defs>
          <filter id={`${idFiltro}-adesivo`} x="-15%" y="-15%" width="130%" height="130%">
            <feGaussianBlur in="SourceAlpha" stdDeviation={ADESIVO.desfoque} />
            <feComponentTransfer result="gordo">
              <feFuncA type="linear" slope={ADESIVO.corte} intercept={ADESIVO.nivel} />
            </feComponentTransfer>
            <feFlood floodColor="#fff" />
            <feComposite in2="gordo" operator="in" result="borda" />
            <feMerge>
              <feMergeNode in="borda" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <g data-ceu="inverno">{CEU_DO_INVERNO.map(pecaDoCeu)}</g>

        <g transform={EMBRULHO_NO_CANTO} filter={`url(#${idFiltro}-adesivo)`}>
          {comPresente ? (
            <Suspense fallback={null}>
              <PresenteDoInverno
                cor={C}
                contorno={contorno}
                traco={T}
                vivo={vivo}
                balanca={balanca}
                capuz={capuz}
                cobertor={cobertor}
                livro={livro}
              />
            </Suspense>
          ) : (
            <g data-quem="ursinho">
              {capuz(0.8)}
              {balanca(
                <>
                  {U.orelhas.map(([x, y]) => (
                    <g key={x}>
                      <circle
                        cx={x}
                        cy={y}
                        r="4.6"
                        fill={C.pelo}
                        {...contorno}
                        strokeWidth={T.silhueta}
                      />
                      <circle cx={x} cy={y + 0.4} r="2.4" fill={C.miolo} />
                    </g>
                  ))}
                  <path d={U.cabeca} fill={C.pelo} />
                  <clipPath id={`${idFiltro}-urso`}>
                    <path d={U.cabeca} />
                  </clipPath>
                  <g clipPath={`url(#${idFiltro}-urso)`}>
                    <path
                      d={`M -60 -60 H 60 V 60 H -60 Z M ${U.luz[0] - U.luz[2]} ${U.luz[1]} A ${U.luz[2]} ${U.luz[3]} 0 1 0 ${U.luz[0] + U.luz[2]} ${U.luz[1]} A ${U.luz[2]} ${U.luz[3]} 0 1 0 ${U.luz[0] - U.luz[2]} ${U.luz[1]} Z`}
                      fill={C.sombraDoPelo}
                      fillRule="evenodd"
                    />
                  </g>
                  <path d={U.cabeca} fill="none" {...contorno} strokeWidth={T.silhueta} />
                  <ellipse
                    cx={U.focinho[0]}
                    cy={U.focinho[1]}
                    rx={U.focinho[2]}
                    ry={U.focinho[3]}
                    fill={C.focinho}
                    {...contorno}
                    strokeWidth={T.detalhe}
                  />
                  <g fill={C.bochecha} opacity="0.75">
                    {U.bochechas.map(([x, y]) => (
                      <ellipse key={x} cx={x} cy={y} rx="2" ry="1.2" />
                    ))}
                  </g>
                  <ellipse
                    cx={U.nariz[0]}
                    cy={U.nariz[1]}
                    rx={U.nariz[2]}
                    ry={U.nariz[3]}
                    fill={C.tinta}
                  />
                  <path d={U.boca} fill="none" {...contorno} strokeWidth={T.detalhe} />
                  <path d={U.olhos} fill="none" {...contorno} strokeWidth={T.rosto} />
                </>,
                "cabeca"
              )}
              {cobertor}
              {livro(C.pelo)}
            </g>
          )}
        </g>
      </>
    );
  },
};

// As molduras que se mexem dentro do próprio SVG (as outras vivas são
// canvas). A classe `moldura-viva` marca que a animação está ligada.
const VIVAS_EM_SVG = new Set([
  "pontilhada",
  "orelhas",
  "tracejada",
  "serrilha",
  "cantos",
  "soneca",
  "arvore",
  "vampiro",
  "inverno",
]);

/** Quem pediu menos movimento no sistema vê a moldura parada. */
const menosMovimento = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * A arte de uma moldura, pronta para entrar dentro do avatar.
 *
 * `aria-hidden` porque ela é enfeite: quem ouve a tela já recebe o nome
 * da pessoa, e "moldura de chama" não é informação sobre ela. E
 * `pointer-events: none` no CSS, senão o desenho roubaria o clique do
 * botão que troca a foto.
 *
 * `animar` liga o movimento: a Chama e a Sombra trocam o SVG parado por
 * um canvas redesenhado a cada quadro (MolduraChamaViva.jsx,
 * MolduraSombraViva.jsx), e a Orelhas reveza os quatro quadros da
 * pichação. As outras molduras não se mexem.
 * Quem passa é a superfície grande — o avatar do perfil, o do perfil de
 * um amigo, a amostra escolhida nas Configurações. Nos avatares pequenos
 * (feed, rail, chat) dezenas de molduras se mexendo seriam ruído, e cada
 * uma seria um canvas redesenhado 30 vezes por segundo.
 *
 * @param {{ id: string|null, animar?: boolean }} props
 */
export default function MolduraArte({ id, animar = false }) {
  // Um id por instância: dois avatares com Neon na mesma tela
  // compartilhariam o `<filter>` do primeiro, e o segundo herdaria um
  // desfoque que não é dele quando o primeiro saísse da árvore.
  const idFiltro = useId().replace(/:/g, "");
  // Quem OLHA tem a cortesia DESTA moldura? É o que decide quem dorme na
  // Soneca e quem se enrola no Inverno (ver "o quarto" e "o inverno"). A
  // loja guarda as cedidas da conta que está no aparelho; sem conta, a
  // lista é vazia e ninguém vê a Kuromi nem a Beatrice. As outras
  // molduras não leem isto.
  const comPresente = useStore(
    (s) => Array.isArray(s.moldurasCedidas) && s.moldurasCedidas.includes(id)
  );
  const desenhar = id ? ARTE[id] : null;
  if (!desenhar) return null;
  const vivo = animar && !menosMovimento();
  // As molduras vivas não são SVG: são fogo e fumaça redesenhados a cada
  // quadro num canvas (MolduraChamaViva.jsx, MolduraSombraViva.jsx).
  // Paradas, elas são o desenho abaixo.
  if (vivo && id === "chama") return <MolduraChamaViva />;
  if (vivo && id === "sombra") return <MolduraSombraViva />;

  return (
    <svg
      className={vivo && VIVAS_EM_SVG.has(id) ? "moldura-arte moldura-viva" : "moldura-arte"}
      data-moldura={id}
      viewBox="-25 -25 150 150"
      aria-hidden="true"
      focusable="false"
    >
      {desenhar({ idFiltro, vivo, comPresente })}
    </svg>
  );
}
