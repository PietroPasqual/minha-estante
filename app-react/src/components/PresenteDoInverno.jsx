// ---------- A Beatrice, que só se enrola para quem tem a cortesia ----------
// O Inverno (ver "o inverno" em MolduraArte.jsx) é o mesmo céu para todo
// mundo, e quem fica no canto depende de quem OLHA: quem tem a cortesia
// `inverno` no painel vê a Beatrice de moletom com o Puck no colo;
// qualquer outra pessoa — um amigo, o feed, o link público — vê o
// ursinho original enrolado no cobertor.
//
// A Beatrice é personagem registrada (Re:Zero). Como a Kuromi da Soneca
// (CabecaDePresente.jsx), ela mora num arquivo à parte, baixado com
// `lazy()`: o navegador de quem não tem a cortesia nunca pede este
// pedaço. O nome do arquivo é neutro pelo mesmo motivo — ele vira o nome
// do pedaço, que aparece no JavaScript que todo mundo baixa.
//
// ---------- o que faz dela a Beatrice ----------
// A 84px, o que se lê é a silhueta, e a dela são os CACHOS: dois cachos
// em parafuso, enormes, creme e rosa na ponta, saindo de baixo de dois
// laços rosa de listra branca. Por isso eles descem por cima do moletom,
// dos dois lados, quase até a barra.
//
// ---------- as passadas ----------
// A primeira tinha cara de mangá (olho em risco, sorriso torto). A
// segunda seguiu as fotos da pelúcia oficial que o dono mandou, e a
// terceira trocou os cachos por mola e tirou a pose dura. Na quarta o
// dono disse, com razão, que ela ainda não parecia a Beatrice. O que
// estava errado, olhando lado a lado com a pelúcia:
//
//   o rosto era COMPRIDO — a franja e as mechas comiam os lados e sobrava
//     uma testa enorme num rosto estreito. A pelúcia tem o rosto mais
//     largo que alto, de bochecha redonda, e a franja abre em arco;
//   os olhos eram pequenos e a pálpebra uma barra grossa, que lia como
//     óculos escuros. Na pelúcia os olhos ocupam quase metade do rosto: a
//     íris alta em degradê (azul em cima, verde-água embaixo), a borboleta
//     no meio, dois brilhos, e a pálpebra é um traço fino e reto, mais
//     grosso só no canto de fora;
//   o cabelo era chapado. Agora tem o anel de brilho no alto da cabeça e a
//     sombra por dentro das mechas, que é o que faz cabelo de anime ler
//     como cabelo;
//   os cachos tinham traço em cada borda de cada volta, e a 84px virava
//     um rabisco. Agora o contorno é um só, por fora da silhueta inteira
//     do cacho, e entre as voltas fica só a costura fina;
//   e ela estava enrolada numa bolha.
//
// ---------- o moletom e o Puck ----------
// Depois o dono mandou uma ilustração dela num moletom rosa e pediu ela
// assim, no lugar do cobertor (o cobertor continua sendo do ursinho); e,
// no lugar do livro, o Puck — o gatinho espírito de Re:Zero — no colo.
// O moletom tem o que a ilustração tem: largo, a barra canelada, o capuz
// caído virando gola em volta do pescoço, os cordões com pompom branco, o
// bolso canguru e as mangas compridas de punho branco, que aqui abraçam o
// Puck. O Puck é pequeno e cinza, de máscara branca no rosto, as duas
// manchinhas ovais na testa, uma orelha em pé e a outra dobrada com a
// argolinha dourada, olhos verde-água, a boquinha ":3", o peito de pelo
// branco e o rabo comprido de ponta branca. Ele também é personagem
// registrado, e mora aqui pelo mesmo motivo que ela.
//
// Desenhada no sistema do embrulho: o pescoço em (0,0) e o centro da
// cabeça em (0,-16).

// ---------- os cachos: uma mola, e não uma pilha ----------
// Um cacho de verdade (o da pelúcia, que é de tecido enrolado) é uma FITA
// enrolada em hélice: na frente de cada volta a fita aparece clara e
// curvada para baixo; entre uma volta e a outra, do lado de trás, aparece
// o avesso, mais escuro — é esse vão que faz o parafuso ler como parafuso.
//
// Então ele é gerado, e não desenhado: uma hélice em volta de um EIXO
// curvo (sai de baixo do laço, puxa para fora e cai, como a pelúcia), com
// o raio afinando até a ponta. Cada ponto da fita é projetado com a
// câmera um pouco acima: a profundidade vira um tico de altura, e por
// isso a frente de cada volta desce e o avesso sobe. A fita é cortada nos
// trechos de frente e de avesso; os de avesso são pintados primeiro.
//
// Desenhado para o cacho da direita; o da esquerda é o mesmo, espelhado.
const CACHO = {
  // o eixo: uma curva de Bézier quadrática — de onde sai, o puxão para
  // fora e onde acaba
  eixo: [
    [19.6, -24.4],
    [31, -17],
    [23.6, 20.4],
  ],
  voltas: 5,
  // o raio no alto e na ponta; os últimos 12% afinam até a pontinha
  raio: [6.6, 4.6],
  // quanto da profundidade vira altura (a câmera um pouco acima)
  elevacao: 0.7,
  // a fita é mais estreita que o passo: entre uma volta e a outra
  // sobra o vão onde aparece o avesso
  largura: 0.8,
  passosPorVolta: 28,
};

const n1 = (v) => Math.round(v * 10) / 10;
const ponto = ([x, y]) => `${n1(x)} ${n1(y)}`;
const linha = (pts) => `M ${pts.map(ponto).join(" L ")}`;

/** O ponto e a direção de um eixo (Bézier quadrática) em `t`. */
function noEixo(eixo, t) {
  const [[ax, ay], [bx, by], [cx, cy]] = eixo;
  const u = 1 - t;
  const p = [u * u * ax + 2 * u * t * bx + t * t * cx, u * u * ay + 2 * u * t * by + t * t * cy];
  const d = [2 * u * (bx - ax) + 2 * t * (cx - bx), 2 * u * (by - ay) + 2 * t * (cy - by)];
  const n = Math.hypot(d[0], d[1]);
  return { p, tan: [d[0] / n, d[1] / n] };
}

/**
 * A fita de uma mola em trechos: `{ frente, t, d, costura, brilho }` — se
 * o trecho é da frente ou do avesso, onde ele fica na mola (para a cor ir
 * do creme ao rosa), o contorno fechado, a borda de baixo (a costura entre
 * uma volta e a próxima) e a faixa do lado da luz, onde bate o brilho.
 */
function fitaDe(mola) {
  // o comprimento do eixo, para o passo da hélice
  let comprimento = 0;
  for (let i = 0; i < 40; i++) {
    const [a, b] = [noEixo(mola.eixo, i / 40).p, noEixo(mola.eixo, (i + 1) / 40).p];
    comprimento += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const passo = comprimento / mola.voltas;
  const total = Math.round(mola.voltas * mola.passosPorVolta);
  const pts = Array.from({ length: total + 1 }, (_, i) => {
    const t = i / total;
    const { p, tan } = noEixo(mola.eixo, t);
    // o normal aponta para fora (para longe do rosto)
    const nor = [-tan[1], tan[0]][0] > 0 ? [-tan[1], tan[0]] : [tan[1], -tan[0]];
    const afina = t > 0.88 ? 1 - ((t - 0.88) / 0.12) * 0.75 : 1;
    const r = (mola.raio[0] + (mola.raio[1] - mola.raio[0]) * t) * afina;
    const ang = 2 * Math.PI * mola.voltas * t + Math.PI;
    const [cos, sen] = [Math.cos(ang), Math.sin(ang)];
    const desce = r * sen * mola.elevacao;
    const c = [p[0] + nor[0] * r * cos + tan[0] * desce, p[1] + nor[1] * r * cos + tan[1] * desce];
    const meia = ((passo * mola.largura) / 2) * Math.max(0.35, afina);
    return {
      t,
      cos,
      frente: sen > 0,
      c,
      cima: [c[0] - tan[0] * meia, c[1] - tan[1] * meia],
      baixo: [c[0] + tan[0] * meia, c[1] + tan[1] * meia],
    };
  });
  // corta a fita onde ela passa da frente para o avesso
  const trechos = [];
  let atual = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    atual.push(pts[i]);
    if (pts[i].frente !== pts[i - 1].frente || i === pts.length - 1) {
      trechos.push(atual);
      atual = [pts[i]];
    }
  }
  return trechos.map((tr) => {
    const meio = tr[Math.floor(tr.length / 2)];
    // o brilho: a parte do trecho virada para o rosto, num terço da fita
    // logo abaixo da borda de cima
    const lado = tr.filter((q) => q.cos < -0.15);
    return {
      frente: meio.frente,
      t: meio.t,
      d: `${linha(tr.map((q) => q.cima))} L ${[...tr]
        .reverse()
        .map((q) => ponto(q.baixo))
        .join(" L ")} Z`,
      costura: linha(tr.map((q) => q.baixo)),
      brilho:
        lado.length > 2
          ? linha(
              lado.map((q) => [
                q.cima[0] * 0.62 + q.baixo[0] * 0.38,
                q.cima[1] * 0.62 + q.baixo[1] * 0.38,
              ])
            )
          : null,
    };
  });
}
const FITA = fitaDe(CACHO);

// ---------- os cachinhos do rosto ----------
// Na figura de moletom que o dono mandou, as duas mechas que emolduram o
// rosto não descem lisas: terminam num cacho enrolado na altura do queixo.
// A primeira tentativa foi a mesma mola dos cachos grandes, em miniatura,
// e a 84px ela virou uma bolota dourada na bochecha. Aqui é a ponta da
// mecha que continua descendo, afina e se enrola para dentro num gancho —
// o cacho de anime que se lê de longe. Desenhado para o lado da direita;
// o da esquerda é o mesmo, espelhado.
const CACHINHO = {
  forma:
    "M 16.4 -7.8 C 17.8 -4.2 19 -0.6 18 2.4 C 17.2 4.8 14.4 5.4 13.2 3.6 C 12.4 2.4 13.2 0.8 14.6 1.2 C 15.4 1.4 15.6 2.4 15 3 C 16.4 2.6 16.8 1.2 16.4 -0.2 C 15.8 -2.6 13.6 -5.2 12.2 -7.6 Z",
  // a sombra por dentro da volta, e o brilho do lado de fora
  sombra: "M 16.6 -0.4 C 16.8 1.4 16.2 2.8 15 3.2",
  brilho: "M 16.6 -5.4 C 17.4 -3.4 17.8 -1.4 17.6 0.4",
};

// A cabeça tomba um pouco para o lado, em volta do pescoço — em pé e reta
// ela parecia boneca de vitrine, parada. Os cachos e os laços tombam
// junto; o moletom e o Puck não.
const INCLINADA = "rotate(-6 0 -2)";

const BEATRICE = {
  // o cabelo de trás: a cúpula larga, e as mechas descendo atrás do rosto
  cabeloAtras:
    "M -17.4 -15 C -18 -29.6 -9.8 -36 0 -36 C 9.8 -36 18 -29.6 17.4 -15 C 17.2 -9 17 -4 16.4 -0.6 L -16.4 -0.6 C -17 -4 -17.2 -9 -17.4 -15 Z",
  // o rosto: mais largo que alto, de bochecha redonda
  rosto:
    "M -14 -16.4 C -14 -25.6 -7.8 -29 0 -29 C 7.8 -29 14 -25.6 14 -16.4 C 14 -9 9 -3.6 0 -3.6 C -9 -3.6 -14 -9 -14 -16.4 Z",
  // a franja: da risca no meio, abrindo em arco largo em volta da testa, e
  // as mechas descendo pelos lados até o meio da bochecha, onde viram
  // cachinho (ver CACHINHO)
  mechas:
    "M -0.3 -36 C -10.4 -35.8 -17.8 -29.4 -17.8 -18.4 C -17.8 -13.4 -17.2 -9.8 -16.2 -7.2 C -15.2 -5.8 -13.2 -5.8 -12.2 -7.2 C -12.4 -10 -12.4 -12.6 -12.2 -15.4 C -11.6 -22.8 -7.4 -28.4 -0.3 -30 Z M 0.3 -36 C 10.4 -35.8 17.8 -29.4 17.8 -18.4 C 17.8 -13.4 17.2 -9.8 16.2 -7.2 C 15.2 -5.8 13.2 -5.8 12.2 -7.2 C 12.4 -10 12.4 -12.6 12.2 -15.4 C 11.6 -22.8 7.4 -28.4 0.3 -30 Z",
  // a sombra por dentro das mechas, junto do rosto, e a risca
  sombraDasMechas:
    "M -1.6 -30.4 C -7.6 -29 -11.4 -23.6 -12.2 -16.6 C -12.5 -12.6 -12.5 -9.6 -12.3 -7.4 M 1.6 -30.4 C 7.6 -29 11.4 -23.6 12.2 -16.6 C 12.5 -12.6 12.5 -9.6 12.3 -7.4",
  risca: "M 0 -35.6 V -30.4",
  // o anel de brilho no alto da cabeça, que o cabelo de anime tem
  brilhoDoCabelo:
    "M -12.6 -29 C -9.6 -32.6 -5.6 -34 -2 -34.2 M 2.4 -34.2 C 6 -34 9.8 -32.6 12.8 -29",
  // a sombra que a franja faz na testa
  sombraNaTesta:
    "M -12.2 -15.4 C -11.6 -22.8 -7.4 -28.4 -0.3 -30 M 0.3 -30 C 7.4 -28.4 11.6 -22.8 12.2 -15.4",
  // os olhos: o centro de cada um, e o olho em (0,0), desenhado para o da
  // direita (o da esquerda é o mesmo, espelhado)
  olhos: [
    [-6, -12.8],
    [6, -12.8],
  ],
  // a íris: alta, com o alto reto, cortado pela pálpebra
  iris: "M -3.6 -2.2 Q -0.6 -3.9 3.6 -2.6 C 3.9 1 2.3 4.4 0 4.4 C -2.3 4.4 -3.9 1 -3.6 -2.2 Z",
  // a faixa escura logo abaixo da pálpebra, e o verde-água do fundo
  sombraDaIris: "M -3.6 -2.2 Q -0.6 -3.9 3.6 -2.6 L 3.7 -1.2 Q -0.4 -2.6 -3.7 -0.8 Z",
  fundoDaIris: "M -3.4 1.3 C -2.6 3.5 -1.2 4.2 0 4.2 C 1.2 4.2 2.6 3.5 3.4 1.3 Q 0 2.4 -3.4 1.3 Z",
  // a borboleta no meio da pupila
  borboleta:
    "M 0 0.7 C -0.5 -0.6 -1.8 -1 -1.8 -0.1 C -1.8 0.6 -0.9 0.8 0 0.7 C -0.9 0.8 -1.5 1.8 -0.7 2 C -0.1 2.1 0 1.4 0 0.7 C 0 1.4 0.1 2.1 0.7 2 C 1.5 1.8 0.9 0.8 0 0.7 C 0.9 0.8 1.8 0.6 1.8 -0.1 C 1.8 -1 0.5 -0.6 0 0.7 Z",
  brilhos: [
    [-1.9, -0.9, 1, 0.75],
    [1.9, 2.6, 0.5, 0.4],
  ],
  // a pálpebra: o traço dos cílios, em arco (a figura de moletom tem o
  // olho mais aberto que a pelúcia), fino no meio e mais grosso no canto
  // de fora, terminando num bico
  palpebra:
    "M -4 -2.2 Q -0.8 -4.6 3 -3.6 Q 4.4 -3.4 5.4 -4.2 Q 5.1 -2.6 3.8 -2 Q -0.6 -3.4 -4 -1.6 Z",
  // o cílio de baixo, no canto de fora
  cilioDeBaixo: "M 2.4 4.1 Q 3.5 3.8 4.1 2.8",
  // as sobrancelhas finas, e a boquinha emburrada
  sobrancelhas: "M -8.6 -19.8 Q -6.6 -20.5 -4.4 -20 M 4.4 -20 Q 6.6 -20.5 8.6 -19.8",
  boca: "M -1 -6 Q 0 -6.8 1 -6",
  bochechas: [
    [-9.4, -8.2],
    [9.4, -8.2],
  ],
  corada:
    "M -10.2 -7.8 L -9.8 -8.8 M -9.2 -7.8 L -8.8 -8.8 M 8.8 -7.8 L 9.2 -8.8 M 9.8 -7.8 L 10.2 -8.8",
  // os laços de fita, como os da figura: [x, y, giro]; e o laço em (0,0):
  // duas alças redondas, uma para cada lado, as duas pontas caindo, o nó, e
  // as listras brancas em cada alça
  lacos: [
    [-15.2, -27.4, 14],
    [15.2, -27.4, -14],
  ],
  alcas:
    "M 0 0 C 0.6 -4.8 7.4 -6.8 9.2 -3 C 10.2 -0.6 7.6 2.2 0 0 Z M 0 0 C -0.6 -4.8 -7.4 -6.8 -9.2 -3 C -10.2 -0.6 -7.6 2.2 0 0 Z",
  dobraDasAlcas: "M 1.6 -0.8 C 3.8 -1 6 -1.6 7.8 -2.8 M -1.6 -0.8 C -3.8 -1 -6 -1.6 -7.8 -2.8",
  pontas:
    "M 0.6 0.8 C 1.6 3 2.8 5 4.4 6.6 L 2.6 6.8 L 2.4 8.4 C 1 6.4 0 3.6 -0.2 0.8 Z M -0.6 0.8 C -1.6 3 -2.8 5 -4.4 6.6 L -2.6 6.8 L -2.4 8.4 C -1 6.4 0 3.6 0.2 0.8 Z",
  listras: "M 2 -2 C 3.8 -4.2 6.6 -4.8 8 -3.4 M -2 -2 C -3.8 -4.2 -6.6 -4.8 -8 -3.4",
  // a coroinha: creme de faixas vinho, o friso dourado e a estrela
  coroa: "translate(-7 -36) rotate(-16)",
  estrela:
    "M 0 -6.6 L 0.6 -5.2 L 2 -5.1 L 0.9 -4.2 L 1.3 -2.8 L 0 -3.6 L -1.3 -2.8 L -0.9 -4.2 L -2 -5.1 L -0.6 -5.2 Z",
};

// ---------- o moletom ----------
// No sistema do embrulho, como ela: o pescoço em (0,0).
//
// As três primeiras versões eram um moletom genérico — tubos, um morro,
// placas nos lados —, e o dono achou sem sentido. Depois ele mandou a
// figura dela de moletom (a do Ichiban Kuji), e este é aquele: o casaco
// de tricô MAGENTA em forma de balão — estreito nos ombros, estufado no
// meio e franzido na barra, com um babado —, a faixa ROXA de borda
// ondulada descendo pelo meio com o zíper branco, o forro branco do capuz
// virando gola, o laço lilás com os dois pompons, os bolsos de debrum
// branco inclinado, as mangas bufantes de punho listrado, e embaixo as
// meias listradas de roxo e rosa e o tênis de cano alto. As mangas
// abraçam o Puck, que fica mais embaixo, para o laço, os pompons e a
// faixa aparecerem.
//
// A manga da esquerda é desenhada; a da direita é a mesma, espelhada em
// volta do meio do Puck (BRACO_DA_DIREITA).
const MOLETOM = {
  corpo:
    "M -7.4 -5 C -10.2 -4.4 -12.4 -2.6 -13.6 0.4 C -16 5.6 -17.6 11.4 -17.6 16.6 C -17.6 21.8 -16.2 25.2 -13.2 26.6 C -6 27.6 6 27.6 13.2 26.6 C 16.2 25.2 17.6 21.8 17.6 16.6 C 17.6 11.4 16 5.6 13.6 0.4 C 12.4 -2.6 10.2 -4.4 7.4 -5 Z",
  // o babado da barra: dez ondinhas
  babado: (() => {
    let d = "M -13.2 25.8";
    for (let i = 0; i < 10; i++) {
      const x = -13.2 + i * 2.64;
      d += ` Q ${n1(x + 1.32)} 29.8 ${n1(x + 2.64)} 26.6`;
    }
    return `${d} L 13.2 25.6 C 6 26.8 -6 26.8 -13.2 25.6 Z`;
  })(),
  // o tricô: fileiras de pontinhos em V, bem de leve
  trico: (() => {
    let d = "";
    for (let y = -2.4; y < 26; y += 2.2) {
      for (let x = -17 + (Math.round(y / 2.2) % 2) * 1.2; x < 17; x += 2.4) {
        d += `M ${n1(x)} ${n1(y)} l 0.6 0.6 l 0.6 -0.6 `;
      }
    }
    return d.trim();
  })(),
  // a sombra do lado longe da luz, a luz no ombro da esquerda, e o franzido
  // da barra
  sombra:
    "M 9 -4.6 C 13 -2.6 15.6 2 16.8 8 C 17.8 13 17.8 19.6 16.4 23.6 C 15.4 25.6 14.4 26.2 13.2 26.6 L 10.4 26.9 C 14.6 18 14.4 6 9 -4.6 Z",
  luz: "M -14.6 4 C -15.8 7 -16.4 10.4 -16.4 13.6",
  franzido:
    "M -11.4 23.8 C -11 24.8 -10.8 25.6 -10.8 26.6 M -7.6 24.6 C -7.4 25.4 -7.3 26.2 -7.3 27 M 7.6 24.6 C 7.4 25.4 7.3 26.2 7.3 27 M 11.4 23.8 C 11 24.8 10.8 25.6 10.8 26.6",
  // a faixa roxa do meio, de borda ondulada, e o zíper
  faixa: (() => {
    const ondas = 11;
    const [y0, y1] = [-1, 26.8];
    const h = (y1 - y0) / ondas;
    let esq = `M -2.2 ${y0}`;
    for (let i = 0; i < ondas; i++) {
      esq += ` Q -4 ${n1(y0 + h * (i + 0.5))} -2.2 ${n1(y0 + h * (i + 1))}`;
    }
    let dir = ` L 2.2 ${y1}`;
    for (let i = ondas - 1; i >= 0; i--) {
      dir += ` Q 4 ${n1(y0 + h * (i + 0.5))} 2.2 ${n1(y0 + h * i)}`;
    }
    return `${esq}${dir} Z`;
  })(),
  ziper: "M 0 -0.4 V 26.8",
  // os bolsos: o debrum branco inclinado de cada lado
  bolsos: "M -15 12.6 C -14.2 15.4 -13.6 17.8 -13.4 20.4 M 15 12.6 C 14.2 15.4 13.6 17.8 13.4 20.4",
  // o forro branco do capuz, virando gola em volta do pescoço
  gola: "M -10.6 -5.8 C -8.6 -0.6 -4 1.2 0 1.2 C 4 1.2 8.6 -0.6 10.6 -5.8 L 8.4 -6 C 6.6 -2.4 3.6 -1 0 -1 C -3.6 -1 -6.6 -2.4 -8.4 -6 Z",
  // o laço lilás da gola, os cordões e os pompons
  laco: "M 0 1.4 C -1.2 -1.2 -4.4 -1.4 -4.6 0.8 C -4.6 2.8 -1.6 2.6 0 1.4 Z M 0 1.4 C 1.2 -1.2 4.4 -1.4 4.6 0.8 C 4.6 2.8 1.6 2.6 0 1.4 Z",
  cordoes: "M -0.6 2 C -1.6 3 -2.4 4 -3 5 M 0.6 2 C 1.6 3 2.4 4 3 5",
  pompons: [
    [-3.1, 5.6],
    [3.1, 5.6],
  ],
  // a manga da esquerda, bufante: do ombro, estufando no cotovelo, e o
  // antebraço voltando para a frente até o punho, rente ao Puck
  manga:
    "M -11.8 -3 C -15.8 -1.6 -19.4 3.4 -20.2 10 C -21 17 -19.4 25.4 -15 28.4 C -13.4 29.4 -11.6 29.2 -10.4 28.6 L -10.8 22.8 C -12.8 22.4 -14.2 20.6 -14.6 17.6 C -15 12.6 -14.6 6.4 -13.6 3 C -13 1 -12.6 -1.2 -11.8 -3 Z",
  sombraDaManga:
    "M -14.6 17.6 C -14.2 20.6 -12.8 22.4 -10.8 22.8 L -10.4 28.6 C -12.6 29.4 -15 28.6 -16.6 27 C -15.6 24.4 -15 21 -14.6 17.6 Z",
  luzDaManga: "M -17.6 2.6 C -19 5 -19.6 8 -19.8 11",
  dobrinhas:
    "M -20.2 14.4 C -18.8 15.4 -18 16.6 -17.8 18.2 M -19.4 19.6 C -18.2 20.4 -17.4 21.6 -17.2 23",
  // o punho listrado (x, y, giro) e a mãozinha segurando o Puck
  punho: [-9.8, 25.7, -6],
  mao: [-7.6, 25.6],
  // as pernas: as meias listradas e o tênis de cano alto, com a ponta
  // para fora
  pernas: [
    [-8.4, 1],
    [9.6, -1],
  ],
};
// a manga da direita: a da esquerda espelhada em volta do meio do Puck
const BRACO_DA_DIREITA = "translate(1.2 0) scale(-1 1)";

// ---------- o Puck, de pelúcia ----------
// A primeira versão era o Puck do desenho, de tufos e pontas, e a 84px
// virou um gato despedaçado. O dono pediu ele como boneco, de olhos de
// botão: tudo é forma redonda e lisa de pelúcia, a máscara branca é um
// retalho costurado (com o pesponto em volta), as manchinhas da testa e
// as bochechas são feltro, a boca é bordada, e os olhos são dois botões
// verde-água, com os quatro furinhos e a linha cruzada.
//
// Depois o dono pediu ele maior e com o rabo à mostra: ele cresceu 20%, e
// o rabo deixou de sair por trás do braço — agora desce pela frente do
// moletom e sobe por fora do braço da direita, por cima de tudo (ver
// RABO).
//
// Com o centro da cabeça em (0,0), e posto no colo dela (PUCK_NO_COLO).
const ESCALA_DO_PUCK = 1.2;
const PUCK_NO_COLO = `translate(0.6 16.4) scale(${ESCALA_DO_PUCK})`;
const PUCK = {
  // a orelha em pé, à esquerda, e o miolo rosa dela
  orelha: "M -5.6 -3.8 C -6.8 -6.8 -6.8 -9.6 -5.6 -11.2 C -3.8 -9.6 -2.4 -7.6 -1.6 -5.8 Z",
  mioloDaOrelha: "M -5 -5 C -5.6 -7 -5.6 -8.8 -5.2 -9.8 C -4.2 -8.8 -3.4 -7.6 -2.8 -6.4 Z",
  // a orelha dobrada, à direita, caindo para a frente, e a argolinha
  dobrada:
    "M 1.8 -6 C 4.4 -9 8.8 -9 10 -6.2 C 10.6 -4.6 9.6 -3 8.2 -3.2 C 7.2 -4.8 5 -5.6 1.8 -6 Z",
  argola: [8.8, -2.8, 0.9],
  // a cabeça de pelúcia: redonda e lisa, um tico mais larga embaixo
  cabeca:
    "M -7.4 -0.6 C -7.4 -5.2 -4 -7.2 0 -7.2 C 4 -7.2 7.4 -5.2 7.4 -0.6 C 7.4 3.6 4.2 5.8 0 5.8 C -4.2 5.8 -7.4 3.6 -7.4 -0.6 Z",
  // o retalho branco: a faixa da testa e o focinho com as bochechas
  mascara:
    "M -1.1 -6.9 C -0.6 -7.1 0.6 -7.1 1.1 -6.9 L 1.4 -2.8 C 3.8 -2.4 5.6 -0.8 5.4 1.4 C 4.6 3.8 2.4 4.9 0 4.9 C -2.4 4.9 -4.6 3.8 -5.4 1.4 C -5.6 -0.8 -3.8 -2.4 -1.4 -2.8 Z",
  manchas: [
    [-2, -5],
    [2, -5],
  ],
  // os botões dos olhos: [x, y]
  olhos: [
    [-3.2, -0.9],
    [3.2, -0.9],
  ],
  bochechas: [
    [-5, 2],
    [5, 2],
  ],
  nariz: "M -0.5 1 L 0.5 1 L 0 1.6 Z",
  boca: "M -1.3 2.2 Q -0.65 3.1 0 2.2 Q 0.65 3.1 1.3 2.2",
  // o corpo de pelúcia, a barriga de retalho branco e a costura do pescoço
  corpo:
    "M -5.8 9.6 C -6.2 6 -3.4 4.6 0 4.6 C 3.4 4.6 6.2 6 5.8 9.6 C 5.6 12.6 3.2 14 0 14 C -3.2 14 -5.6 12.6 -5.8 9.6 Z",
  barriga: [0, 9.8, 3.2, 3.2],
};

// O rabo do Puck, já no sistema dela (e não no dele): sai da barriga dele
// pela direita, desce pela frente do moletom, passa a barra e sobe por
// fora do braço da direita, terminando na ponta branca — antes de chegar
// no cacho, que a cobriria.
const RABO = {
  todo: "M 7.4 29.6 C 12.4 31.2 18.6 30.4 22.6 26.8 C 24.6 25 25.4 22.2 24.8 19.6",
  ponta: "M 25.4 22.6 C 25.4 21.6 25.2 20.6 24.8 19.6",
};

// as cores que só ela e o Puck usam: o rosa do moletom, o cinza do Puck e o
// verde-água dos olhos dele — tiradas do roxo e do ouro do app, como todas
const COR_DELA = {
  // o tricô magenta da figura, a faixa roxa e o lilás do laço
  moletom: "oklch(from var(--purple) 0.6 0.19 calc(h + 50))",
  sombraDoMoletom: "oklch(from var(--purple) 0.5 0.18 calc(h + 50))",
  luzDoMoletom: "oklch(from var(--purple) 0.7 0.16 calc(h + 50))",
  canelado: "oklch(from var(--purple) 0.54 0.18 calc(h + 50))",
  faixa: "oklch(from var(--purple) 0.5 0.14 h)",
  bordaDaFaixa: "oklch(from var(--purple) 0.78 0.09 h)",
  lilas: "oklch(from var(--purple) 0.8 0.08 calc(h + 30))",
  cinza: "oklch(from var(--purple) 0.8 0.012 h)",
  sombraDoCinza: "oklch(from var(--purple) 0.68 0.02 h)",
  branco: "oklch(from var(--purple) 0.98 0.006 h)",
  botao: "oklch(from var(--purple) 0.62 0.11 calc(h - 112))",
  bordaDoBotao: "oklch(from var(--purple) 0.42 0.08 calc(h - 112))",
  narizDoPuck: "oklch(from var(--purple) 0.76 0.11 calc(h + 55))",
  // as meias listradas e o tênis
  meia: "oklch(from var(--purple) 0.87 0.06 calc(h + 30))",
  listraDaMeia: "oklch(from var(--purple) 0.56 0.15 h)",
  tenis: "oklch(from var(--purple) 0.62 0.14 h)",
};

/**
 * As cores, o contorno e as grossuras do traço vêm do `MolduraArte` (as
 * que só ela e o Puck usam estão em COR_DELA). `balanca` é o tombo da
 * cabeça, viva (ver "o inverno" lá) — os cachos e os laços tombam junto.
 *
 * @param {{
 *   cor: Record<string, string>,
 *   contorno: Record<string, string>,
 *   traco: { silhueta: number, rosto: number, detalhe: number },
 *   vivo: boolean,
 *   balanca: (desenho: import("react").ReactNode, chave: string) => import("react").ReactNode,
 * }} props
 */
export default function PresenteDoInverno({ cor, contorno, traco, vivo, balanca }) {
  const B = BEATRICE;
  // a cor de um ponto do cacho: creme até a metade, e dali ao rosa da
  // ponta, passando pelo pêssego
  const tom = (t, creme, rosa) => {
    const k = Math.round(Math.min(1, Math.max(0, (t - 0.48) / 0.36)) * 10) * 10;
    return k === 0 ? creme : k === 100 ? rosa : `color-mix(in oklch, ${rosa} ${k}%, ${creme})`;
  };
  // Uma mola de cabelo (ver "os cachos: uma mola"): `fita` são os trechos
  // dela, `ancora` o ponto em volta do qual ela balança viva, e as cores
  // vão de `creme` a `rosa` ao longo dela (nos cachinhos do rosto, as duas
  // são o mesmo dourado).
  const mola = (lado, { fita, ancora, creme, sombra, rosa, sombraDaPonta, dur, giro }) => {
    const [x, y] = ancora;
    const frente = fita.filter((f) => f.frente).reverse();
    const avesso = fita.filter((f) => !f.frente);
    return (
      <g key={lado} transform={lado < 0 ? "scale(-1 1)" : undefined}>
        <g>
          {/* viva, cada mola balança em volta de onde nasce, no seu tempo —
              num grupo de dentro, porque a animação troca o `transform`
              inteiro do grupo dela, e o de fora é o espelho da esquerda */}
          {vivo && (
            <animateTransform
              attributeName="transform"
              type="rotate"
              values={`0 ${x} ${y};${-lado * giro} ${x} ${y};0 ${x} ${y};${(lado * giro) / 2} ${x} ${y};0 ${x} ${y}`}
              keyTimes="0;0.3;0.55;0.8;1"
              calcMode="spline"
              keySplines=".45 0 .55 1;.45 0 .55 1;.45 0 .55 1;.45 0 .55 1"
              dur={lado < 0 ? dur[0] : dur[1]}
              repeatCount="indefinite"
            />
          )}
          {/* o contorno é UM, por fora da silhueta inteira: a fita toda
              pintada na tinta, um tico mais gorda, por baixo de tudo */}
          <g fill={contorno.stroke} stroke={contorno.stroke} strokeWidth={traco.silhueta * 2}>
            {fita.map((f, i) => (
              <path key={i} d={f.d} strokeLinejoin="round" />
            ))}
          </g>
          {/* o avesso primeiro, e depois a frente, de baixo para cima: a
              volta de cima cobre a borda da de baixo */}
          {avesso.map((f, i) => (
            <path
              key={`a${i}`}
              d={f.d}
              fill={tom(f.t, sombra, sombraDaPonta)}
              stroke={tom(f.t, sombra, sombraDaPonta)}
              strokeWidth="0.3"
            />
          ))}
          {frente.map((f, i) => (
            <g key={`f${i}`}>
              <path
                d={f.d}
                fill={tom(f.t, creme, rosa)}
                stroke={tom(f.t, creme, rosa)}
                strokeWidth="0.3"
              />
              {f.brilho && (
                <path
                  d={f.brilho}
                  fill="none"
                  stroke={cor.luzDoCabelo}
                  strokeWidth="1.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              <path
                d={f.costura}
                fill="none"
                stroke={contorno.stroke}
                strokeWidth="0.45"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          ))}
        </g>
      </g>
    );
  };
  const cacho = (lado) =>
    mola(lado, {
      fita: FITA,
      ancora: CACHO.eixo[0],
      creme: cor.cabelo,
      sombra: cor.sombraDoCabelo,
      rosa: cor.pontaDoCabelo,
      sombraDaPonta: cor.sombraDaPonta,
      dur: ["3.1s", "3.7s"],
      giro: 4,
    });
  const cachinho = (lado) => (
    <g key={lado} transform={lado < 0 ? "scale(-1 1)" : undefined}>
      <path d={CACHINHO.forma} fill={cor.dourado} {...contorno} strokeWidth={traco.rosto} />
      <path
        d={CACHINHO.sombra}
        fill="none"
        stroke={cor.sombraDoDourado}
        strokeWidth="1"
        strokeLinecap="round"
      />
      <path
        d={CACHINHO.brilho}
        fill="none"
        stroke={cor.luzDoCabelo}
        strokeWidth="0.9"
        strokeLinecap="round"
      />
    </g>
  );
  const olho = ([x, y], i) => (
    <g key={x} transform={`translate(${x} ${y})${i ? "" : " scale(-1 1)"}`}>
      <g>
        {/* viva, ela pisca: o olho fecha na pálpebra e abre de novo */}
        {vivo && (
          <animateTransform
            attributeName="transform"
            type="scale"
            values="1 1;1 1;1 0.12;1 1"
            keyTimes="0;0.9;0.95;1"
            dur="4.6s"
            repeatCount="indefinite"
          />
        )}
        <path d={B.iris} fill={cor.olho} stroke={cor.olhoEscuro} strokeWidth="0.45" />
        <path d={B.fundoDaIris} fill={cor.olhoClaro} />
        <path d={B.sombraDaIris} fill={cor.olhoEscuro} />
        <path d={B.borboleta} fill={cor.borboleta} />
        {B.brilhos.map(([bx, by, rx, ry]) => (
          <ellipse key={bx} cx={bx} cy={by} rx={rx} ry={ry} fill="#fff" />
        ))}
        <path d={B.palpebra} fill={cor.palpebra} />
        <path
          d={B.cilioDeBaixo}
          fill="none"
          stroke={cor.palpebra}
          strokeWidth="0.35"
          strokeLinecap="round"
        />
      </g>
    </g>
  );
  const M = MOLETOM;
  const P = PUCK;
  const K = COR_DELA;
  // o pesponto: a linha tracejada de costura das peças de pelúcia
  const pesponto = {
    fill: "none",
    stroke: K.sombraDoCinza,
    strokeWidth: 0.3,
    strokeDasharray: "0.55 0.45",
  };
  // os traços de dentro do Puck são divididos pela escala dele, senão ele
  // sairia com o contorno mais grosso que o dela
  const noPuck = (t) => n1(t / ESCALA_DO_PUCK);
  const moletom = (
    <g key="moletom">
      {/* as pernas, por baixo do babado: a meia listrada e o tênis */}
      {M.pernas.map(([x, lado]) => (
        <g key={x} transform={`translate(${x} 0)`}>
          <rect
            x="-1.7"
            y="25"
            width="3.4"
            height="7"
            fill={K.meia}
            {...contorno}
            strokeWidth={traco.detalhe}
          />
          <path d="M -1.7 28.4 H 1.7 M -1.7 30.8 H 1.7" stroke={K.listraDaMeia} strokeWidth="1.2" />
          <g transform={`translate(0 32.4)${lado < 0 ? " scale(-1 1)" : ""}`}>
            <path
              d="M -2 -3 L 1.9 -3 L 1.9 0.4 C 1.9 1.2 1.4 1.6 0.4 1.6 L -3.8 1.6 C -4.6 1.6 -4.8 0.6 -4 0.1 C -3.2 -0.4 -2.2 -0.8 -2 -1.6 Z"
              fill={K.tenis}
              {...contorno}
              strokeWidth={traco.detalhe}
            />
            <path
              d="M -4.4 1.2 L 1.9 1.2 L 1.9 2.4 L -4.2 2.4 C -4.9 2.4 -4.9 1.2 -4.4 1.2 Z"
              fill={cor.neve}
              {...contorno}
              strokeWidth={traco.detalhe}
            />
            <path d="M -1.2 -2.2 H 0.6 M -1.4 -1 H 0.4" stroke={cor.neve} strokeWidth="0.45" />
          </g>
        </g>
      ))}
      <path d={M.babado} fill={K.canelado} {...contorno} strokeWidth={traco.detalhe} />
      <path d={M.corpo} fill={K.moletom} />
      <path d={M.sombra} fill={K.sombraDoMoletom} />
      <path d={M.trico} fill="none" stroke={K.sombraDoMoletom} strokeWidth="0.3" opacity="0.6" />
      <path d={M.luz} fill="none" stroke={K.luzDoMoletom} strokeWidth="2" strokeLinecap="round" />
      <path
        d={M.franzido}
        fill="none"
        stroke={K.sombraDoMoletom}
        strokeWidth="0.6"
        strokeLinecap="round"
      />
      <g fill="none" strokeLinecap="round">
        <path d={M.bolsos} stroke={contorno.stroke} strokeWidth="2.2" />
        <path d={M.bolsos} stroke={cor.neve} strokeWidth="1.2" />
      </g>
      <path d={M.corpo} fill="none" {...contorno} strokeWidth={traco.silhueta} />
      {/* a faixa roxa de borda ondulada, com o fio lilás e o zíper */}
      <path d={M.faixa} fill={K.faixa} stroke={K.bordaDaFaixa} strokeWidth="0.7" />
      <path d={M.faixa} fill="none" {...contorno} strokeWidth="0.3" />
      <path d={M.ziper} stroke={cor.neve} strokeWidth="0.6" />
      {/* a gola: o forro branco do capuz */}
      <path d={M.gola} fill={cor.neve} {...contorno} strokeWidth={traco.detalhe} />
      {/* o laço lilás, os cordões e os pompons */}
      <path d={M.cordoes} fill="none" stroke={K.lilas} strokeWidth="0.7" strokeLinecap="round" />
      <path d={M.laco} fill={K.lilas} {...contorno} strokeWidth="0.35" />
      <circle cy="1.4" r="0.8" fill={K.lilas} {...contorno} strokeWidth="0.3" />
      {M.pompons.map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="1.5" fill={cor.neve} {...contorno} strokeWidth="0.35" />
      ))}
    </g>
  );
  const puck = (
    <g key="puck" data-quem="puck" transform={PUCK_NO_COLO}>
      <path d={P.corpo} fill={K.cinza} {...contorno} strokeWidth={noPuck(traco.detalhe)} />
      <circle cx={P.barriga[0]} cy={P.barriga[1]} r={P.barriga[2]} fill={K.branco} />
      <circle cx={P.barriga[0]} cy={P.barriga[1]} r={P.barriga[2] - 0.5} {...pesponto} />
      <path d={P.orelha} fill={K.cinza} {...contorno} strokeWidth={noPuck(traco.detalhe)} />
      <path d={P.mioloDaOrelha} fill={cor.bochecha} />
      <path d={P.cabeca} fill={K.cinza} />
      <path d={P.mascara} fill={K.branco} />
      <path d={P.mascara} {...pesponto} transform="translate(0 0.1) scale(0.9)" />
      <path d={P.cabeca} fill="none" {...contorno} strokeWidth={noPuck(traco.detalhe)} />
      <path d={P.dobrada} fill={K.cinza} {...contorno} strokeWidth={noPuck(traco.detalhe)} />
      <path d={P.dobrada} {...pesponto} transform="translate(0.6 -0.5) scale(0.9)" />
      <circle
        cx={P.argola[0]}
        cy={P.argola[1]}
        r={P.argola[2]}
        fill="none"
        stroke={cor.ouro}
        strokeWidth="0.6"
      />
      {P.manchas.map(([x, y]) => (
        <ellipse
          key={x}
          cx={x}
          cy={y}
          rx="0.95"
          ry="0.6"
          fill={K.branco}
          {...contorno}
          strokeWidth="0.25"
        />
      ))}
      {/* os olhos de botão: o disco, a borda, os quatro furinhos, a linha
          cruzada que prende o botão, e o brilho */}
      {P.olhos.map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <circle r="1.55" fill={K.botao} stroke={K.bordaDoBotao} strokeWidth="0.45" />
          <path
            d="M -0.45 -0.45 L 0.45 0.45 M 0.45 -0.45 L -0.45 0.45"
            stroke={K.bordaDoBotao}
            strokeWidth="0.3"
            strokeLinecap="round"
          />
          <path
            d="M -0.9 -0.9 A 1.25 1.25 0 0 1 0.2 -1.2"
            fill="none"
            stroke="#fff"
            strokeWidth="0.35"
            strokeLinecap="round"
            opacity="0.9"
          />
        </g>
      ))}
      <g fill={cor.bochecha} opacity="0.7">
        {P.bochechas.map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="1" />
        ))}
      </g>
      <path d={P.nariz} fill={K.narizDoPuck} />
      <path d={P.boca} fill="none" {...contorno} strokeWidth="0.35" />
    </g>
  );
  // uma manga bufante: o tecido, a sombra de dentro, a luz no ombro, as
  // dobrinhas do cotovelo, o punho listrado e a mãozinha segurando o Puck
  const braco = (lado) => (
    <g key={lado} transform={lado > 0 ? BRACO_DA_DIREITA : undefined}>
      <g transform={`translate(${M.mao[0]} ${M.mao[1]})`}>
        <ellipse rx="2" ry="2.3" fill={cor.pele} {...contorno} strokeWidth={traco.detalhe} />
        <path d="M 0.4 -0.9 H 1.8 M 0.4 0.5 H 1.8" fill="none" {...contorno} strokeWidth="0.3" />
      </g>
      <path d={M.manga} fill={K.moletom} />
      <path d={M.sombraDaManga} fill={K.sombraDoMoletom} />
      <path
        d={M.luzDaManga}
        fill="none"
        stroke={K.luzDoMoletom}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d={M.dobrinhas}
        fill="none"
        stroke={K.sombraDoMoletom}
        strokeWidth="0.7"
        strokeLinecap="round"
      />
      <path d={M.manga} fill="none" {...contorno} strokeWidth={traco.rosto} />
      <g transform={`translate(${M.punho[0]} ${M.punho[1]}) rotate(${M.punho[2]})`}>
        <rect
          x="-1.3"
          y="-3.3"
          width="2.6"
          height="6.6"
          rx="1"
          fill={K.canelado}
          {...contorno}
          strokeWidth={traco.detalhe}
        />
        <path d="M 0 -2.8 V 2.8" fill="none" stroke={cor.neve} strokeWidth="0.6" />
      </g>
    </g>
  );
  // o rabo do Puck, por cima de tudo: o traço gordo é o contorno
  const rabo = (
    <g key="rabo" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={RABO.todo} stroke={contorno.stroke} strokeWidth="4.6" />
      <path d={RABO.todo} stroke={K.cinza} strokeWidth="3.2" />
      <path d={RABO.ponta} stroke={K.branco} strokeWidth="3.2" />
      <path d={RABO.todo} {...pesponto} />
    </g>
  );
  return (
    <g data-quem="beatrice">
      {/* os cachos grandes ficam atrás de tudo — como as marias-chiquinhas
          da figura, que caem por trás dos ombros —, e o moletom aparece
          inteiro na frente deles */}
      {balanca(
        <g transform={INCLINADA}>
          {cacho(-1)}
          {cacho(1)}
        </g>,
        "cachos"
      )}
      {balanca(
        <g transform={INCLINADA}>
          <path d={B.cabeloAtras} fill={cor.dourado} {...contorno} strokeWidth={traco.silhueta} />
          <path d={B.rosto} fill={cor.pele} />
          <path
            d={B.sombraNaTesta}
            fill="none"
            stroke={cor.sombraDaPele}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path d={B.rosto} fill="none" {...contorno} strokeWidth={traco.rosto} />
          <path d={B.mechas} fill={cor.dourado} />
          <path
            d={B.sombraDasMechas}
            fill="none"
            stroke={cor.sombraDoDourado}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d={B.brilhoDoCabelo}
            fill="none"
            stroke={cor.luzDoCabelo}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path d={B.mechas} fill="none" {...contorno} strokeWidth={traco.rosto} />
          <path d={B.risca} fill="none" {...contorno} strokeWidth={traco.detalhe} />
          <g fill={cor.bochecha} opacity="0.6">
            {B.bochechas.map(([bx, by]) => (
              <ellipse key={bx} cx={bx} cy={by} rx="2.3" ry="1.25" />
            ))}
          </g>
          <path
            d={B.corada}
            fill="none"
            stroke={cor.sombraDoLaco}
            strokeWidth="0.35"
            strokeLinecap="round"
          />
          {B.olhos.map(olho)}
          <path
            d={B.sobrancelhas}
            fill="none"
            stroke={cor.sobrancelha}
            strokeWidth="0.55"
            strokeLinecap="round"
          />
          <path d={B.boca} fill="none" {...contorno} strokeWidth={traco.detalhe} />
          <g transform={B.coroa}>
            <path d={B.estrela} fill={cor.amarelo} {...contorno} strokeWidth="0.35" />
            <circle r="3" fill={cor.cabelo} {...contorno} strokeWidth={traco.detalhe} />
            <path
              d="M 0 -3 V 2.6 M -2.9 -0.6 Q 0 0.4 2.9 -0.6"
              fill="none"
              stroke={cor.vestido}
              strokeWidth="1"
            />
            <path
              d="M -2.8 1.4 Q 0 3.2 2.8 1.4"
              fill="none"
              stroke={cor.ouro}
              strokeWidth="1"
              strokeLinecap="round"
            />
          </g>
        </g>,
        "cabeca"
      )}
      {moletom}
      {puck}
      {braco(-1)}
      {braco(1)}
      {rabo}
      {balanca(
        <g transform={INCLINADA}>
          {cachinho(-1)}
          {cachinho(1)}
        </g>,
        "cachinhos"
      )}
      {balanca(
        <>
          <g transform={INCLINADA}>
            {B.lacos.map(([lx, ly, giro]) => (
              <g key={lx} transform={`translate(${lx} ${ly}) rotate(${giro})`}>
                <path
                  d={B.pontas}
                  fill={cor.sombraDoLaco}
                  {...contorno}
                  strokeWidth={traco.detalhe}
                />
                <path d={B.alcas} fill={cor.laco} {...contorno} strokeWidth={traco.detalhe} />
                <path
                  d={B.dobraDasAlcas}
                  fill="none"
                  stroke={cor.sombraDoLaco}
                  strokeWidth="1"
                  strokeLinecap="round"
                />
                <path
                  d={B.listras}
                  fill="none"
                  stroke={cor.neve}
                  strokeWidth="0.8"
                  strokeLinecap="round"
                />
                <rect
                  x="-1.4"
                  y="-1.8"
                  width="2.8"
                  height="3.4"
                  rx="0.9"
                  fill={cor.sombraDoLaco}
                  {...contorno}
                  strokeWidth={traco.detalhe}
                />
              </g>
            ))}
          </g>
        </>,
        "lacos"
      )}
    </g>
  );
}
