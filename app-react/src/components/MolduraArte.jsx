import { useId } from "react";
import MolduraChamaViva from "./MolduraChamaViva";
import MolduraSombraViva from "./MolduraSombraViva";
import { CHAMA as FOGO_DA_CHAMA, labaredas, SOMBRA as FOGO_DA_SOMBRA } from "../lib/molduraViva";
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

// ---------- a Chama e a Sombra paradas ----------
// São o MESMO fogo das vivas — a Chama é a "Fire" da Steam, a Sombra a
// "Shadow Fire" (ver lib/molduraViva.js) —, num instante fixo e com a
// fervura sorteada de semente fixa. Antes cada uma tinha um desenho
// parado próprio, e nem se parecia com a viva.
//
// Os fiapos e as brasas são partículas e precisam de tempo para nascer,
// então o instante é o fim de um segundo de quadros: o que nasceu nesse
// segundo fica no ar (só os fiapos ainda firmes — os que já estão
// sumindo, parados, pareceriam manchas).
function fogoParado({ receita, linha, mascaras }) {
  const quadro = labaredas(receita);
  const rnd = sorteio(receita.semente * 101);
  let geo = quadro(1, rnd);
  for (let i = 1; i < 30; i++) geo = quadro(1 + i * 0.033, rnd);
  const poli = (pts) => `M ${pts.map(([x, y]) => `${r1(x)} ${r1(y)}`).join(" L ")} Z`;
  const fiapos = geo.fiapos
    .filter(([, alfa]) => alfa > 0.6)
    .map(([pts]) => poli(pts))
    .join(" ");
  // Uma máscara da receita (as mesmas opções de pintarLabaredas): o corpo
  // estreitado (`escala`) ou só onde engorda (`menos`), as lascas (ou
  // os miolos delas, se `estreitas`) e os fiapos. Cada tipo num caminho
  // próprio: os círculos do corpo e os polígonos das lascas giram em
  // sentidos opostos, e no mesmo caminho a sobra de um FURAVA o outro (a
  // regra de preenchimento soma as voltas) — a faixa saía pintada de
  // pontinhos.
  const mascara = ({ estreitas = false, lascas = true, fiapos: comFiapos = true, corpo = {} }) => {
    const { escala = estreitas ? 0.45 : 1, menos = 0 } = corpo;
    return [
      geo.corpo
        .filter(([, , r]) => r * escala - menos > 0)
        .map(([x, y, r]) => pingo(x, y, r * escala - menos))
        .join(" "),
      lascas ? (estreitas ? geo.miolos : geo.lascas).map(poli).join(" ") : "",
      comFiapos ? fiapos : "",
    ].filter(Boolean);
  };
  return {
    linha: poli(geo.linha),
    grossura: linha,
    tudo: mascara({}),
    ...Object.fromEntries(Object.entries(mascaras).map(([nome, m]) => [nome, mascara(m)])),
    brasas: geo.brasas.map(([x, y, r]) => pingo(x, y, r)).join(" "),
  };
}
const CHAMA_PARADA = fogoParado(FOGO_DA_CHAMA);
const SOMBRA_PARADA = fogoParado(FOGO_DA_SOMBRA);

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
  // lib/molduraViva.js. De trás para a frente, como na viva: um brilho
  // quente curto, o coral por fora (o fogo inteiro, engrossado pelo
  // contorno), o laranja e o amarelo por dentro. Esta é a Chama PARADA
  // (feed, rail, chat, e quem pediu menos movimento); a viva é o mesmo
  // desenho num canvas, em MolduraChamaViva.jsx.
  chama: ({ idFiltro }) => {
    const f = CHAMA_PARADA;
    const c = FOGO_DA_CHAMA.cores;
    const tudo = `#${idFiltro}-tudo`;
    const linha = `#${idFiltro}-linha`;
    return (
      <>
        <defs>
          <g id={`${idFiltro}-tudo`}>
            {f.tudo.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>
          <path id={`${idFiltro}-linha`} d={f.linha} fill="none" />
          <filter id={`${idFiltro}-brilho`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2.4" />
          </filter>
          <filter id={`${idFiltro}-suave`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="0.35" />
          </filter>
        </defs>
        <g
          opacity="0.35"
          filter={`url(#${idFiltro}-brilho)`}
          fill={c.borda}
          stroke={c.borda}
          strokeWidth="2.4"
          strokeLinejoin="round"
        >
          <use href={tudo} />
          <use href={linha} strokeWidth={f.grossura + 2.4} />
        </g>
        {/* as três faixas da referência: o coral por fora, o laranja e o
            amarelo por dentro */}
        <g filter={`url(#${idFiltro}-suave)`} strokeLinejoin="round">
          <g fill={c.borda} stroke={c.borda} strokeWidth="1">
            <use href={tudo} />
            <use href={linha} strokeWidth={f.grossura + 1} />
          </g>
          <g fill={c.corpo}>
            {f.meio.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>
          <g fill={c.miolo}>
            {f.nucleo.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>
        </g>
        <path d={f.brasas} fill={c.borda} />
      </>
    );
  },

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
  // As labaredas negras da "Shadow Fire" — ver "a Chama e a Sombra
  // paradas" lá em cima e lib/molduraViva.js. De trás para a frente, como
  // na viva: o brilho violeta largo (com um pouco da cor da pessoa), a
  // beirada violeta (tudo engrossado pelo contorno — onde não há lasca,
  // sobra a linha violeta) e as lascas quase pretas, puxadas para o roxo.
  // Esta é a Sombra PARADA (feed, rail, chat, e quem pediu menos
  // movimento); a viva é o mesmo desenho num canvas, em
  // MolduraSombraViva.jsx.
  sombra: ({ idFiltro }) => {
    const f = SOMBRA_PARADA;
    const c = FOGO_DA_SOMBRA.cores;
    const tudo = `#${idFiltro}-tudo`;
    const linha = `#${idFiltro}-linha`;
    return (
      <>
        <defs>
          <g id={`${idFiltro}-tudo`}>
            {f.tudo.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>
          <path id={`${idFiltro}-linha`} d={f.linha} fill="none" />
          <filter id={`${idFiltro}-brilho`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2.4" />
          </filter>
          <filter id={`${idFiltro}-suave`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="0.4" />
          </filter>
        </defs>
        <g
          opacity="0.5"
          filter={`url(#${idFiltro}-brilho)`}
          fill={c.brilho}
          stroke={c.brilho}
          strokeWidth="3"
          strokeLinejoin="round"
        >
          <use href={tudo} />
          <use href={linha} strokeWidth={f.grossura + 3} />
        </g>
        {/* o degradê, como na viva: o fio claro da beirada (o contorno
            engrossa tudo), o corpo, o violeta fundo e o quase preto nos
            calombos */}
        <g filter={`url(#${idFiltro}-suave)`} strokeLinejoin="round">
          <g fill={c.fio} stroke={c.fio} strokeWidth="1.3">
            <use href={tudo} />
            <use href={linha} strokeWidth={f.grossura + 1.3} />
          </g>
          <g fill={c.violeta} stroke={c.violeta} strokeWidth="0.7">
            <use href={tudo} />
            <use href={linha} strokeWidth={f.grossura + 0.7} />
          </g>
          <use href={tudo} fill={c.corpo} />
          <use href={linha} stroke={c.corpo} strokeWidth={f.grossura} />
          <g fill={c.fundo}>
            {f.meio.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>
          <g fill={c.lasca}>
            {f.calombos.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>
        </g>
      </>
    );
  },
};

// As molduras que se mexem dentro do próprio SVG (as outras vivas são
// canvas). A classe `moldura-viva` marca que a animação está ligada.
const VIVAS_EM_SVG = new Set(["pontilhada", "orelhas", "tracejada", "serrilha", "cantos"]);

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
      {desenhar({ idFiltro, vivo })}
    </svg>
  );
}
