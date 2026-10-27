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

/** O ponto e a direção do eixo do cacho em `t` (0 no laço, 1 na ponta). */
function noEixo(t) {
  const [[ax, ay], [bx, by], [cx, cy]] = CACHO.eixo;
  const u = 1 - t;
  const p = [u * u * ax + 2 * u * t * bx + t * t * cx, u * u * ay + 2 * u * t * by + t * t * cy];
  const d = [2 * u * (bx - ax) + 2 * t * (cx - bx), 2 * u * (by - ay) + 2 * t * (cy - by)];
  const n = Math.hypot(d[0], d[1]);
  return { p, tan: [d[0] / n, d[1] / n] };
}

/**
 * A fita do cacho em trechos: `{ frente, t, d, costura, brilho }` — se o
 * trecho é da frente ou do avesso, onde ele fica no cacho (para a cor ir
 * do creme ao rosa), o contorno fechado, a borda de baixo (a costura entre
 * uma volta e a próxima) e a faixa do lado da luz, onde bate o brilho.
 */
const FITA = (() => {
  // o comprimento do eixo, para o passo da hélice
  let comprimento = 0;
  for (let i = 0; i < 40; i++) {
    const [a, b] = [noEixo(i / 40).p, noEixo((i + 1) / 40).p];
    comprimento += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const passo = comprimento / CACHO.voltas;
  const total = Math.round(CACHO.voltas * CACHO.passosPorVolta);
  const pts = Array.from({ length: total + 1 }, (_, i) => {
    const t = i / total;
    const { p, tan } = noEixo(t);
    // o normal aponta para fora (para longe do rosto)
    const nor = [-tan[1], tan[0]][0] > 0 ? [-tan[1], tan[0]] : [tan[1], -tan[0]];
    const afina = t > 0.88 ? 1 - ((t - 0.88) / 0.12) * 0.75 : 1;
    const r = (CACHO.raio[0] + (CACHO.raio[1] - CACHO.raio[0]) * t) * afina;
    const ang = 2 * Math.PI * CACHO.voltas * t + Math.PI;
    const [cos, sen] = [Math.cos(ang), Math.sin(ang)];
    const desce = r * sen * CACHO.elevacao;
    const c = [p[0] + nor[0] * r * cos + tan[0] * desce, p[1] + nor[1] * r * cos + tan[1] * desce];
    const meia = ((passo * CACHO.largura) / 2) * Math.max(0.35, afina);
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
})();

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
  // as mechas descendo pelos lados até a gola, com a ponta virando para
  // dentro
  mechas:
    "M -0.3 -36 C -10.4 -35.8 -17.8 -29.4 -17.8 -18.4 C -17.8 -10.6 -17.4 -4.6 -16.6 0.4 C -15.6 1.8 -13 1.8 -12 0.2 C -12.4 -5 -12.4 -10.4 -12.2 -15.4 C -11.6 -22.8 -7.4 -28.4 -0.3 -30 Z M 0.3 -36 C 10.4 -35.8 17.8 -29.4 17.8 -18.4 C 17.8 -10.6 17.4 -4.6 16.6 0.4 C 15.6 1.8 13 1.8 12 0.2 C 12.4 -5 12.4 -10.4 12.2 -15.4 C 11.6 -22.8 7.4 -28.4 0.3 -30 Z",
  // a sombra por dentro das mechas, junto do rosto, e a risca
  sombraDasMechas:
    "M -1.6 -30.4 C -7.6 -29 -11.4 -23.6 -12.2 -16.6 C -12.6 -10.6 -12.6 -5 -12.2 0 M 1.6 -30.4 C 7.6 -29 11.4 -23.6 12.2 -16.6 C 12.6 -10.6 12.6 -5 12.2 0",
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
  iris: "M -3.6 -2.6 Q 0 -3.3 3.6 -2.6 C 3.9 1 2.3 4.4 0 4.4 C -2.3 4.4 -3.9 1 -3.6 -2.6 Z",
  // a faixa escura logo abaixo da pálpebra, e o verde-água do fundo
  sombraDaIris: "M -3.6 -2.6 Q 0 -3.3 3.6 -2.6 L 3.7 -1.1 Q 0 -2.1 -3.7 -1.1 Z",
  fundoDaIris: "M -3.4 1.3 C -2.6 3.5 -1.2 4.2 0 4.2 C 1.2 4.2 2.6 3.5 3.4 1.3 Q 0 2.4 -3.4 1.3 Z",
  // a borboleta no meio da pupila
  borboleta:
    "M 0 0.7 C -0.5 -0.6 -1.8 -1 -1.8 -0.1 C -1.8 0.6 -0.9 0.8 0 0.7 C -0.9 0.8 -1.5 1.8 -0.7 2 C -0.1 2.1 0 1.4 0 0.7 C 0 1.4 0.1 2.1 0.7 2 C 1.5 1.8 0.9 0.8 0 0.7 C 0.9 0.8 1.8 0.6 1.8 -0.1 C 1.8 -1 0.5 -0.6 0 0.7 Z",
  brilhos: [
    [-1.9, -0.9, 1, 0.75],
    [1.9, 2.6, 0.5, 0.4],
  ],
  // a pálpebra: um traço fino e reto, que engrossa no canto de fora e
  // termina num bico
  palpebra: "M -3.9 -2.7 Q 0 -3.6 3.8 -2.9 L 5.2 -3.7 Q 4.9 -2.2 3.8 -2 Q 0 -2.6 -3.9 -2 Z",
  // as sobrancelhas finas, e a boquinha emburrada
  sobrancelhas: "M -8.6 -19.8 Q -6.6 -20.5 -4.4 -20 M 4.4 -20 Q 6.6 -20.5 8.6 -19.8",
  boca: "M -1 -6 Q 0 -6.8 1 -6",
  bochechas: [
    [-9.4, -8.2],
    [9.4, -8.2],
  ],
  corada:
    "M -10.2 -7.8 L -9.8 -8.8 M -9.2 -7.8 L -8.8 -8.8 M 8.8 -7.8 L 9.2 -8.8 M 9.8 -7.8 L 10.2 -8.8",
  // os laços de leque: [x, y, giro], desenhados para o lado de fora (+x)
  lacos: [
    [-15.6, -26.4, 4],
    [15.6, -26.4, -4],
  ],
  abas: "M -1 -2.6 Q 1.4 -7.4 3.6 -10.6 Q 7.4 -9.4 10.8 -6.8 Q 6 -3 1.2 1 Z M -0.2 -1.6 Q 5.8 -2.6 11.4 -3.2 Q 11.8 0.8 11.4 4.8 Q 5.8 3.6 -0.2 2.8 Z",
  // as duas listras brancas de cada aba, e a renda na ponta
  listras: "M 0.4 -2.2 L 4.6 -9.4 M 1.6 -0.2 L 9.8 -5.2 M 1 -0.6 L 11 -1.8 M 1 1.8 L 11 3.2",
  renda: "M 3.6 -10.6 Q 7.4 -9.4 10.8 -6.8 M 11.4 -3.2 Q 11.8 0.8 11.4 4.8",
  // a coroinha: creme de faixas vinho, o friso dourado e a estrela
  coroa: "translate(-7 -36) rotate(-16)",
  estrela:
    "M 0 -6.6 L 0.6 -5.2 L 2 -5.1 L 0.9 -4.2 L 1.3 -2.8 L 0 -3.6 L -1.3 -2.8 L -0.9 -4.2 L -2 -5.1 L -0.6 -5.2 Z",
};

// ---------- o moletom ----------
// No sistema do embrulho, como ela: o pescoço em (0,0).
//
// A primeira versão tinha as mangas como dois tubos grossos por cima de
// um corpo quadrado. A segunda acertou o tecido, mas o corpo era um morro
// de 54 de largura, e o dono viu: "parece que ela é uma bola". A terceira
// estreitou o tronco, mas os braços eram duas placas largas coladas nos
// lados, que se fundiam com o corpo e davam cara de mochila, e as mãos
// seguravam o Puck pelas laterais, de um jeito que ninguém segura.
//
// Esta é um ABRAÇO: cada braço é uma manga de verdade, um tubo de largura
// constante que sai do ombro, desce até o cotovelo e volta pela frente,
// cruzando a barriga do Puck — com o contorno próprio, separado do corpo,
// a sombra embaixo e as dobrinhas do cotovelo. As mãos pousam na barriga
// dele, e a cabeça dele fica por cima dos braços. Embaixo da barra, os
// pezinhos, de sapato vinho e meia listrada, como os dela.
//
// O braço da esquerda é desenhado; o da direita é o mesmo, espelhado em
// volta do meio do Puck e um tico mais baixo (BRACO_DA_DIREITA).
const MOLETOM = {
  corpo:
    "M -13.4 26.4 C -14.4 20 -14.6 12 -14.4 6 C -14.2 1.6 -13.2 -2 -10.4 -3.8 C -7.4 -5.2 -4 -5.6 0 -5.6 C 4 -5.6 7.4 -5.2 10.4 -3.8 C 13.2 -2 14.2 1.6 14.4 6 C 14.6 12 14.4 20 13.4 26.4 C 6 27.6 -6 27.6 -13.4 26.4 Z",
  // a barra canelada, um tico mais estreita, por baixo do tecido estufado
  barra: "M -12.8 25.6 L 12.8 25.6 L 13 29.4 C 6 30.2 -6 30.2 -13 29.4 Z",
  frisos: Array.from({ length: 13 }, (_, i) => {
    const x = -12 + i * 2;
    return `M ${x} 27 V ${n1(29.8 - (x * x) / 400)}`;
  }).join(" "),
  // a sombra do lado longe da luz
  sombra:
    "M 9.4 -4.4 C 12.8 -2.4 14.2 1.6 14.4 6 C 14.6 12 14.4 20 13.4 26.4 L 10.4 26.8 C 12.2 18 12.2 6 9.4 -4.4 Z",
  // o bolso canguru: só a barra dele aparece embaixo do Puck
  bolso: "M -9 19.6 C -4 18.8 4 18.8 9 19.6 L 10.6 26 C 4 26.8 -4 26.8 -10.6 26 Z",
  // a gola redonda canelada, e os cordões do capuz caindo dela
  gola: "M -9.6 -4.8 C -6.2 -1.4 6.2 -1.4 9.6 -4.8",
  cordoes: "M -2.6 -2.4 C -3 -0.6 -3.2 1 -3.2 2.6 M 2.6 -2.4 C 3 -0.6 3.2 1 3.2 2.6",
  // o braço da esquerda: a linha do meio da manga, do ombro ao punho —
  // ela é desenhada como um traço gordo, e por isso tem a largura igual
  // do começo ao fim, como um braço
  braco:
    "M -13 -1 C -16.2 2.6 -17.6 8.2 -17.2 13.4 C -16.6 18.4 -13 21.4 -8 21.6 C -6.8 21.7 -5.8 21.6 -5 21.4",
  // a grossura da manga: o contorno, o tecido, e o tecido mais claro de
  // cima (o que sobra embaixo é a sombra)
  manga: { contorno: 7.8, tecido: 6, luz: 4.4, desvio: "translate(-0.5 -0.7)" },
  // as dobrinhas: a do cotovelo, por dentro, e duas no antebraço
  dobrinhas:
    "M -14.6 11.6 C -13.8 12.8 -13.6 14.2 -14 15.4 M -14.4 18 C -13.6 19 -13.2 20.2 -13.4 21.4 M -10.6 19.4 C -10 20.4 -10 21.8 -10.4 23",
  // o punho canelado (x, y, giro) e a mãozinha pousada na barriga do Puck
  punho: [-4.8, 21.4, -4],
  mao: [-2.2, 21.4],
  // os pezinhos: o sapato vinho e a meia listrada, embaixo da barra
  pes: [
    [-5.4, 31.6],
    [6.4, 31.6],
  ],
};
// o braço da direita: o da esquerda espelhado em volta do meio do Puck, e
// um tico mais baixo, para as duas mãos não ficarem de régua
const BRACO_DA_DIREITA = "translate(1.2 0.8) scale(-1 1)";

// ---------- o Puck, de pelúcia ----------
// A primeira versão era o Puck do desenho, de tufos e pontas, e a 84px
// virou um gato despedaçado. O dono pediu ele como boneco, de olhos de
// botão: tudo é forma redonda e lisa de pelúcia, a máscara branca é um
// retalho costurado (com o pesponto em volta), as manchinhas da testa e
// as bochechas são feltro, a boca é bordada, e os olhos são dois botões
// verde-água, com os quatro furinhos e a linha cruzada.
//
// Depois o dono pediu ele maior e com o rabo à mostra: ele cresceu 30%, e
// o rabo deixou de sair por trás do braço — agora desce pela frente do
// moletom e sobe por fora do braço da direita, por cima de tudo (ver
// RABO).
//
// Com o centro da cabeça em (0,0), e posto no colo dela (PUCK_NO_COLO).
const ESCALA_DO_PUCK = 1.3;
const PUCK_NO_COLO = `translate(0.6 10.6) scale(${ESCALA_DO_PUCK})`;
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
  todo: "M 7.6 24.6 C 10.6 29.6 18 31 21.6 28 C 23.8 26 24.2 23.6 23.4 21.4",
  ponta: "M 24 24.6 C 24 23.4 23.8 22.4 23.4 21.4",
};

// as cores que só ela e o Puck usam: o rosa do moletom, o cinza do Puck e o
// verde-água dos olhos dele — tiradas do roxo e do ouro do app, como todas
const COR_DELA = {
  moletom: "oklch(from var(--purple) 0.83 0.08 calc(h + 52))",
  sombraDoMoletom: "oklch(from var(--purple) 0.74 0.1 calc(h + 52))",
  luzDoMoletom: "oklch(from var(--purple) 0.92 0.045 calc(h + 52))",
  canelado: "oklch(from var(--purple) 0.78 0.095 calc(h + 52))",
  cinza: "oklch(from var(--purple) 0.8 0.012 h)",
  sombraDoCinza: "oklch(from var(--purple) 0.68 0.02 h)",
  branco: "oklch(from var(--purple) 0.98 0.006 h)",
  botao: "oklch(from var(--purple) 0.62 0.11 calc(h - 112))",
  bordaDoBotao: "oklch(from var(--purple) 0.42 0.08 calc(h - 112))",
  narizDoPuck: "oklch(from var(--purple) 0.76 0.11 calc(h + 55))",
  // a meia listrada dela: rosa e roxo-escuro
  meia: "oklch(from var(--purple) 0.8 0.1 calc(h + 40))",
  listraDaMeia: "oklch(from var(--purple) 0.4 0.09 h)",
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
  const cacho = (lado) => {
    const [x, y] = CACHO.eixo[0];
    const frente = FITA.filter((f) => f.frente).reverse();
    const avesso = FITA.filter((f) => !f.frente);
    return (
      <g key={lado} transform={lado < 0 ? "scale(-1 1)" : undefined}>
        <g>
          {/* viva, cada cacho balança em volta do laço, no seu tempo — num
              grupo de dentro, porque a animação troca o `transform` inteiro
              do grupo dela, e o de fora é o espelho do cacho da esquerda */}
          {vivo && (
            <animateTransform
              attributeName="transform"
              type="rotate"
              values={`0 ${x} ${y};${lado < 0 ? 4 : -4} ${x} ${y};0 ${x} ${y};${lado < 0 ? -2 : 2} ${x} ${y};0 ${x} ${y}`}
              keyTimes="0;0.3;0.55;0.8;1"
              calcMode="spline"
              keySplines=".45 0 .55 1;.45 0 .55 1;.45 0 .55 1;.45 0 .55 1"
              dur={lado < 0 ? "3.1s" : "3.7s"}
              repeatCount="indefinite"
            />
          )}
          {/* o contorno é UM, por fora da silhueta inteira: a fita toda
              pintada na tinta, um tico mais gorda, por baixo de tudo */}
          <g fill={contorno.stroke} stroke={contorno.stroke} strokeWidth={traco.silhueta * 2}>
            {FITA.map((f, i) => (
              <path key={i} d={f.d} strokeLinejoin="round" />
            ))}
          </g>
          {/* o avesso primeiro, e depois a frente, de baixo para cima: a
              volta de cima cobre a borda da de baixo */}
          {avesso.map((f, i) => (
            <path
              key={`a${i}`}
              d={f.d}
              fill={tom(f.t, cor.sombraDoCabelo, cor.sombraDaPonta)}
              stroke={tom(f.t, cor.sombraDoCabelo, cor.sombraDaPonta)}
              strokeWidth="0.3"
            />
          ))}
          {frente.map((f, i) => (
            <g key={`f${i}`}>
              <path
                d={f.d}
                fill={tom(f.t, cor.cabelo, cor.pontaDoCabelo)}
                stroke={tom(f.t, cor.cabelo, cor.pontaDoCabelo)}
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
      {/* os pezinhos, por baixo da barra: a meia listrada e o sapato */}
      {M.pes.map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <rect
            x="-2.2"
            y="-3.8"
            width="4.4"
            height="3.6"
            fill={K.meia}
            {...contorno}
            strokeWidth={traco.detalhe}
          />
          <path d="M -2.2 -2.4 H 2.2" stroke={K.listraDaMeia} strokeWidth="1.1" />
          <ellipse rx="3.6" ry="2.3" fill={cor.vestido} {...contorno} strokeWidth={traco.rosto} />
          <ellipse cx="-0.9" cy="-0.7" rx="1.2" ry="0.6" fill="#fff" opacity="0.35" />
        </g>
      ))}
      <path d={M.barra} fill={K.canelado} {...contorno} strokeWidth={traco.rosto} />
      <path d={M.frisos} fill="none" stroke={K.sombraDoMoletom} strokeWidth="0.45" />
      <path d={M.corpo} fill={K.moletom} />
      <path d={M.sombra} fill={K.sombraDoMoletom} />
      <path d={M.bolso} fill={K.moletom} {...contorno} strokeWidth={traco.detalhe} />
      <path d={M.corpo} fill="none" {...contorno} strokeWidth={traco.silhueta} />
      {/* a gola canelada: o traço gordo é o contorno, e por cima a faixa */}
      <g fill="none" strokeLinecap="round">
        <path d={M.gola} stroke={contorno.stroke} strokeWidth="3.4" />
        <path d={M.gola} stroke={K.canelado} strokeWidth="2.1" />
      </g>
      <g fill="none" strokeLinecap="round">
        <path d={M.cordoes} stroke={contorno.stroke} strokeWidth="1.3" />
        <path d={M.cordoes} stroke={cor.neve} strokeWidth="0.7" />
      </g>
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
  // um braço: a manga (o contorno gordo por baixo, o tecido na sombra e,
  // por cima, um tico deslocado para a luz, o tecido claro), as dobrinhas,
  // o punho canelado e a mãozinha
  const braco = (lado) => (
    <g key={lado} transform={lado > 0 ? BRACO_DA_DIREITA : undefined}>
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={M.braco} stroke={contorno.stroke} strokeWidth={M.manga.contorno} />
        <path d={M.braco} stroke={K.sombraDoMoletom} strokeWidth={M.manga.tecido} />
        <path d={M.braco} transform={M.manga.desvio} stroke={K.moletom} strokeWidth={M.manga.luz} />
        <path d={M.dobrinhas} stroke={K.sombraDoMoletom} strokeWidth="0.7" />
      </g>
      <g transform={`translate(${M.mao[0]} ${M.mao[1]})`}>
        <ellipse rx="2.2" ry="1.9" fill={cor.pele} {...contorno} strokeWidth={traco.detalhe} />
        <path d="M 0.4 -0.9 V 0.9 M 1.4 -0.7 V 0.7" fill="none" {...contorno} strokeWidth="0.3" />
      </g>
      <g transform={`translate(${M.punho[0]} ${M.punho[1]}) rotate(${M.punho[2]})`}>
        <rect
          x="-1.4"
          y="-3.6"
          width="2.8"
          height="7.2"
          rx="1.2"
          fill={K.canelado}
          {...contorno}
          strokeWidth={traco.detalhe}
        />
        <path
          d="M -0.45 -3 V 3 M 0.45 -3 V 3"
          fill="none"
          stroke={K.sombraDoMoletom}
          strokeWidth="0.35"
        />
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
        <>
          <g transform={INCLINADA}>
            {cacho(-1)}
            {cacho(1)}
            {B.lacos.map(([lx, ly, giro]) => (
              <g
                key={lx}
                transform={`translate(${lx} ${ly}) rotate(${giro})${lx < 0 ? " scale(-1 1)" : ""}`}
              >
                <path d={B.abas} fill={cor.laco} {...contorno} strokeWidth={traco.detalhe} />
                <path
                  d={B.listras}
                  fill="none"
                  stroke={cor.neve}
                  strokeWidth="0.6"
                  strokeLinecap="round"
                />
                <path
                  d={B.renda}
                  fill="none"
                  stroke={cor.neve}
                  strokeWidth="1.5"
                  strokeDasharray="0 1.25"
                  strokeLinecap="round"
                />
                <rect
                  x="-1.3"
                  y="-1.6"
                  width="2.6"
                  height="3.2"
                  rx="0.8"
                  fill={cor.sombraDoLaco}
                  {...contorno}
                  strokeWidth={traco.detalhe}
                />
              </g>
            ))}
          </g>
        </>,
        "cachos"
      )}
    </g>
  );
}
