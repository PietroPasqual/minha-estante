import { useId } from "react";

// ---------- A Beatrice, que só aparece para quem tem a cortesia ----------
// O Inverno (ver "o inverno" em MolduraArte.jsx) é o mesmo céu para todo
// mundo, e quem fica no canto depende de quem OLHA: quem tem a cortesia
// `inverno` no painel vê a Beatrice abraçando um Puck de pelúcia;
// qualquer outra pessoa — um amigo, o feed, o link público — vê o
// ursinho original enrolado no cobertor.
//
// A Beatrice e o Puck são personagens registrados (Re:Zero). Como a
// Kuromi da Soneca (CabecaDePresente.jsx), eles moram num arquivo à
// parte, baixado com `lazy()`: o navegador de quem não tem a cortesia
// nunca pede este pedaço. O nome do arquivo é neutro pelo mesmo motivo —
// ele vira o nome do pedaço, que aparece no JavaScript que todo mundo
// baixa. E as cores dela também moram aqui (COR_DELA), e não no
// MolduraArte.
//
// ---------- refeita do zero ----------
// Depois de várias passadas por cima da mesma base, o dono pediu ela do
// zero. O que deixava as anteriores feias não era uma peça, era o jeito
// de desenhar:
//
//   o traço   TUDO tinha o contorno escuro grosso, até os fios do cabelo e
//             as costuras: o desenho ficava pesado e sujo. Agora a tinta
//             escura é só da silhueta de cada peça; o que fica por dentro
//             (fios, dobras, costuras, listras) é desenhado na cor da
//             própria peça, mais escura ou mais clara;
//   o cabelo  era uma cúpula lisa com uma risca escura no meio — um
//             capacete. Agora a franja abre do meio em duas, com pontinhas
//             de mecha na linha do cabelo, os fios na cor da sombra e o
//             anel de brilho; as mechas do rosto descem até o ombro e
//             terminam no cachinho enrolado da figura;
//   o rosto   redondo de chibi, com os olhos grandes e BAIXOS (a testa
//             grande dela fica, mas a cara não fica comprida);
//   a cena    as pernas, os tênis e os cachões na frente carregavam o
//             canto. Agora é como a referência da Kuromi que começou tudo:
//             ela do peito para cima, abraçando o Puck, com o moletom de
//             balão da figura aparecendo nos ombros, nas mangas e na barra,
//             e os cachões caindo por trás.
//
// Desenhada no sistema do embrulho do MolduraArte: o pescoço em (0,0) e o
// centro da cabeça em (0,-15).

// ---------- os cachos: uma mola, e não uma pilha ----------
// Um cacho de verdade é uma FITA enrolada em hélice: na frente de cada
// volta a fita aparece clara e curvada para baixo; entre uma volta e a
// outra, do lado de trás, aparece o avesso, mais escuro — é esse vão que
// faz o parafuso ler como parafuso. Então ele é gerado: uma hélice em
// volta de um EIXO curvo (sai de trás do laço, puxa para fora e cai), com
// o raio afinando até a ponta, projetada com a câmera um pouco acima.
// Desenhado para o cacho da direita; o da esquerda é o mesmo, espelhado.
const CACHO = {
  eixo: [
    [15.6, -26.4],
    [26.6, -20],
    [21.4, 13.6],
  ],
  voltas: 4.6,
  // o raio no alto e na ponta; os últimos 12% afinam até a pontinha
  raio: [6.2, 4.4],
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

// A cabeça tomba um pouco para o lado, em volta do pescoço — em pé e reta
// ela parece boneca de vitrine. O cabelo, os laços e a coroa tombam junto.
const INCLINADA = "rotate(-5 0 -2)";

// ---------- a cabeça ----------
const CABECA = {
  // o cabelo de trás, que aparece em volta do rosto e desce até o ombro
  atras:
    "M -16 -15 C -16.8 -28.6 -9.2 -34.4 0 -34.4 C 9.2 -34.4 16.8 -28.6 16 -15 C 15.8 -9.6 15.6 -5.4 14.6 -2.4 L -14.6 -2.4 C -15.6 -5.4 -15.8 -9.6 -16 -15 Z",
  // o rosto: redondo de chibi, mais largo que alto
  rosto:
    "M -13.2 -15.4 C -13.2 -23.6 -7.6 -27.6 0 -27.6 C 7.6 -27.6 13.2 -23.6 13.2 -15.4 C 13.2 -8.4 8.2 -3 0 -3 C -8.2 -3 -13.2 -8.4 -13.2 -15.4 Z",
  // a franja: abre do meio em duas, num arco largo e macio (com um bico no
  // meio ela virava capuz), com uma pontinha de mecha de cada lado, e cada
  // lado desce pela face como mecha até o ombro
  franja:
    "M 0 -34.4 C -9.2 -34.4 -16.6 -28.8 -16.4 -18 C -16.2 -12.4 -16 -7.6 -15.4 -3.8 C -14.2 -3.2 -12.8 -3.4 -12 -4.2 C -12.2 -8 -12.4 -11.4 -12.2 -14.6 L -11 -17.6 L -10.2 -16.2 C -9.6 -20.6 -7 -24.6 -3 -26.4 C -1.8 -26.9 -0.8 -26.7 0 -25.8 C 0.8 -26.7 1.8 -26.9 3 -26.4 C 7 -24.6 9.6 -20.6 10.2 -16.2 L 11 -17.6 L 12.2 -14.6 C 12.4 -11.4 12.2 -8 12 -4.2 C 12.8 -3.4 14.2 -3.2 15.4 -3.8 C 16 -7.6 16.2 -12.4 16.4 -18 C 16.6 -28.8 9.2 -34.4 0 -34.4 Z",
  // os fios: na cor da sombra, e não na tinta
  fios: "M -3.4 -33.2 C -9 -31.6 -12.8 -27 -14 -20.4 M -7.4 -32.6 C -11.6 -30 -14.4 -25.4 -15 -19.6 M -14.2 -14 C -14.4 -10.4 -14.2 -7.2 -13.8 -4.6 M 3.4 -33.2 C 9 -31.6 12.8 -27 14 -20.4 M 7.4 -32.6 C 11.6 -30 14.4 -25.4 15 -19.6 M 14.2 -14 C 14.4 -10.4 14.2 -7.2 13.8 -4.6",
  // o anel de brilho, dos dois lados da risca
  brilho:
    "M -12.8 -25.6 C -10.4 -29.4 -6.8 -31.4 -2.6 -32 M 2.6 -32 C 6.8 -31.4 10.4 -29.4 12.8 -25.6",
  // a sombra da franja na testa
  sombraNaTesta:
    "M -12 -15 L -11 -17.6 L -10.2 -16.2 C -9.6 -20.6 -7 -24.6 -3 -26.4 C -1.8 -26.9 -0.8 -26.7 0 -25.8 C 0.8 -26.7 1.8 -26.9 3 -26.4 C 7 -24.6 9.6 -20.6 10.2 -16.2 L 11 -17.6 L 12 -15",
  // o cachinho na ponta de cada mecha, enrolado para dentro (desenhado
  // para o lado da direita; o da esquerda é o mesmo, espelhado)
  cachinho:
    "M 15.4 -4.4 C 16.8 -1.6 16.6 1.6 14.6 2.8 C 13 3.8 11 2.8 11.4 1.2 C 11.8 0 13.4 0 13.4 1.2 C 14.2 0.4 14.2 -1.6 12 -4.4 Z",
  sombraDoCachinho: "M 14.6 -1.6 C 14.8 0 14.4 1.2 13.6 1.8",
  // os olhos: o centro de cada um, e o olho em (0,0), desenhado para o da
  // direita (o da esquerda é o mesmo, espelhado)
  olhos: [
    [-5.4, -11.8],
    [5.4, -11.8],
  ],
  iris: "M -3.3 -2.2 Q -0.4 -4 3.3 -2.6 C 3.6 0.8 2.1 4 0 4 C -2.1 4 -3.6 0.8 -3.3 -2.2 Z",
  sombraDaIris: "M -3.3 -2.2 Q -0.4 -4 3.3 -2.6 L 3.4 -1 Q -0.2 -2.4 -3.4 -0.6 Z",
  fundoDaIris: "M -3 1.4 C -2.2 3.3 -1 3.8 0 3.8 C 1 3.8 2.2 3.3 3 1.4 Q 0 2.4 -3 1.4 Z",
  borboleta:
    "M 0 0.7 C -0.5 -0.5 -1.6 -0.9 -1.6 -0.1 C -1.6 0.5 -0.8 0.7 0 0.7 C -0.8 0.7 -1.3 1.6 -0.6 1.8 C -0.1 1.9 0 1.3 0 0.7 C 0 1.3 0.1 1.9 0.6 1.8 C 1.3 1.6 0.8 0.7 0 0.7 C 0.8 0.7 1.6 0.5 1.6 -0.1 C 1.6 -0.9 0.5 -0.5 0 0.7 Z",
  brilhos: [
    [-1.6, -0.9, 0.95, 0.75],
    [1.7, 2.3, 0.45, 0.38],
  ],
  // os cílios de cima, em arco e mais grossos no canto, e o de baixo
  cilios:
    "M -3.8 -2 Q -0.6 -4.8 3.2 -3.6 Q 4.4 -3.4 5.2 -4.4 Q 5 -2.8 3.8 -2.2 Q -0.4 -3.6 -3.8 -1.4 Z",
  cilioDeBaixo: "M 2.2 3.8 Q 3.2 3.6 3.7 2.8",
  sobrancelhas: "M -7.6 -18.6 Q -5.6 -19.3 -3.6 -18.8 M 3.6 -18.8 Q 5.6 -19.3 7.6 -18.6",
  bochechas: [
    [-8.4, -7.6],
    [8.4, -7.6],
  ],
  boca: "M -0.8 -5.8 Q 0 -6.4 0.8 -5.8",
  // os laços de fita: [x, y, giro], e o laço em (0,0) — duas alças
  // redondas, as pontas caindo, o nó e as listras brancas
  lacos: [
    [-13.8, -29.4, 12],
    [13.8, -29.4, -12],
  ],
  alcas:
    "M 0 0 C 0.6 -4.8 7.4 -6.8 9.2 -3 C 10.2 -0.6 7.6 2.2 0 0 Z M 0 0 C -0.6 -4.8 -7.4 -6.8 -9.2 -3 C -10.2 -0.6 -7.6 2.2 0 0 Z",
  dobraDasAlcas: "M 1.6 -0.8 C 3.8 -1 6 -1.6 7.8 -2.8 M -1.6 -0.8 C -3.8 -1 -6 -1.6 -7.8 -2.8",
  pontas:
    "M 0.6 0.8 C 1.6 3 2.8 5 4.4 6.6 L 2.6 6.8 L 2.4 8.4 C 1 6.4 0 3.6 -0.2 0.8 Z M -0.6 0.8 C -1.6 3 -2.8 5 -4.4 6.6 L -2.6 6.8 L -2.4 8.4 C -1 6.4 0 3.6 0.2 0.8 Z",
  listras: "M 2 -2 C 3.8 -4.2 6.6 -4.8 8 -3.4 M -2 -2 C -3.8 -4.2 -6.6 -4.8 -8 -3.4",
  // a coroinha: creme de faixas vinho, o friso dourado e a estrela
  coroa: "translate(-5 -35.4) rotate(-14)",
  estrela:
    "M 0 -6.6 L 0.6 -5.2 L 2 -5.1 L 0.9 -4.2 L 1.3 -2.8 L 0 -3.6 L -1.3 -2.8 L -0.9 -4.2 L -2 -5.1 L -0.6 -5.2 Z",
};

// ---------- o moletom ----------
// O da figura dela (a do Ichiban Kuji que o dono mandou): tricô MAGENTA
// largo, a faixa ROXA de borda ondulada com o zíper branco descendo pelo
// meio, o capuz caído com o forro branco emoldurando o queixo, o laço
// lilás com os dois pompons, e as mangas bufantes de punho listrado, que
// abraçam o Puck.
//
// ---------- os braços são do casaco ----------
// Nas versões anteriores cada manga era uma peça à parte — um tubo ou um
// arco ao lado do corpo —, e o dono viu: "parece um espaguete, não conecta
// ao corpo". Aqui o casaco é UMA silhueta só, com os braços dentro dela:
// dos ombros caídos, a manga bufante desce pelo lado de fora até o
// cotovelo, e dali o casaco fecha na barra. (Na primeira versão assim, a
// silhueta era um círculo de 42 de largura, e o dono: "parece uma bola".
// Agora os ombros são estreitos, há uma cintura logo abaixo do cotovelo, e
// o casaco abre em A até a barra, mais comprida.) A costura do ombro e a sombra
// por dentro da manga dizem onde acaba o braço. O antebraço sai do
// cotovelo dessa mesma silhueta e vem para a frente, por cima do Puck — na
// mesma cor, emendado no cotovelo, com a dobra aparecendo por onde ele
// passa. O antebraço da esquerda é desenhado; o da direita é o mesmo,
// espelhado.
const MOLETOM = {
  // o casaco inteiro, com os braços de cima: os ombros, as mangas
  // estufando até o cotovelo, e a barra
  corpo:
    "M -6.6 -4.6 C -9 -4 -11 -3 -12.4 -1.4 C -15.6 1 -17.6 6 -18.2 11.4 C -18.6 15.4 -18 18.4 -16.4 19.6 C -15.4 20.2 -14.4 20.2 -13.8 19.8 C -14.4 22.4 -15.2 25 -15.4 27.2 C -8 28.4 8 28.4 15.4 27.2 C 15.2 25 14.4 22.4 13.8 19.8 C 14.4 20.2 15.4 20.2 16.4 19.6 C 18 18.4 18.6 15.4 18.2 11.4 C 17.6 6 15.6 1 12.4 -1.4 C 11 -3 9 -4 6.6 -4.6 Z",
  // a costura de cada ombro, descendo por dentro da manga, e a sombra
  // entre a manga e o corpo
  costuras: "M -12.2 -1 C -11.4 2.6 -11.4 6.6 -12.2 10.8 M 12.2 -1 C 11.4 2.6 11.4 6.6 12.2 10.8",
  sombraDasMangas:
    "M -12.2 -1 C -11.4 2.6 -11.4 6.6 -12.2 10.8 C -13.4 10 -14 7.6 -13.8 4.8 C -13.6 2.6 -13 0.6 -12.2 -1 Z M 12.2 -1 C 11.4 2.6 11.4 6.6 12.2 10.8 C 13.4 10 14 7.6 13.8 4.8 C 13.6 2.6 13 0.6 12.2 -1 Z",
  // a sombra do lado longe da luz, e a luz no ombro da esquerda
  sombra:
    "M 14.6 0.6 C 16.8 3.6 18 7.4 18.2 11.4 C 18.6 15.4 18 18.4 16.4 19.6 L 15.2 20 C 16.6 13.6 16.6 6.4 14.6 0.6 Z M 13.8 19.8 C 14.4 22.4 15.2 25 15.4 27.2 L 12.6 27.6 C 13.4 24.6 13.6 22 13.8 19.8 Z",
  luz: "M -15.4 2 C -16.8 4.6 -17.4 7.6 -17.4 10.6",
  // o franzido da barra, perto do babado
  franzido:
    "M -12.4 24.8 C -12 25.8 -11.8 26.6 -11.8 27.6 M 12.4 24.8 C 12 25.8 11.8 26.6 11.8 27.6",
  // o babado da barra: nove ondinhas, por baixo do casaco
  babado: (() => {
    let d = "M -14.6 26.8";
    for (let i = 0; i < 11; i++) {
      const x = -14.6 + (i * 29.2) / 11;
      d += ` Q ${n1(x + 14.6 / 11)} 30.6 ${n1(x + 29.2 / 11)} 27.6`;
    }
    return `${d} L 14.6 26.6 C 8 27.6 -8 27.6 -14.6 26.6 Z`;
  })(),
  // o tricô: fileiras de pontinhos em V, bem de leve
  trico: (() => {
    let d = "";
    for (let y = -2.2; y < 27; y += 2.2) {
      const desvio = Math.round(y / 2.2) % 2 ? 1.2 : 0;
      for (let x = -18.4 + desvio; x < 18.4; x += 2.4) {
        d += `M ${n1(x)} ${n1(y)} l 0.6 0.6 l 0.6 -0.6 `;
      }
    }
    return d.trim();
  })(),
  // a faixa roxa do meio, de borda ondulada, e o zíper
  faixa: (() => {
    const ondas = 10;
    const [y0, y1] = [-0.6, 27.6];
    const h = (y1 - y0) / ondas;
    let d = `M -2 ${y0}`;
    for (let i = 0; i < ondas; i++) {
      d += ` Q -3.6 ${n1(y0 + h * (i + 0.5))} -2 ${n1(y0 + h * (i + 1))}`;
    }
    d += ` L 2 ${y1}`;
    for (let i = ondas - 1; i >= 0; i--) {
      d += ` Q 3.6 ${n1(y0 + h * (i + 0.5))} 2 ${n1(y0 + h * i)}`;
    }
    return `${d} Z`;
  })(),
  ziper: "M 0 0 V 27.6",
  // o capuz caído atrás do pescoço: a borda magenta e o forro branco,
  // que emoldura o queixo
  capuz:
    "M -13.2 -5.6 C -12 2.6 -6 5.6 0 5.6 C 6 5.6 12 2.6 13.2 -5.6 C 10.2 -8.8 -10.2 -8.8 -13.2 -5.6 Z",
  forro:
    "M -11.4 -5.4 C -10.2 1.4 -5 4 0 4 C 5 4 10.2 1.4 11.4 -5.4 C 8.6 -7.8 -8.6 -7.8 -11.4 -5.4 Z",
  // o laço lilás, os cordões e os pompons
  laco: "M 0 4.6 C -1.2 2 -4.2 1.8 -4.4 4 C -4.4 6 -1.6 5.8 0 4.6 Z M 0 4.6 C 1.2 2 4.2 1.8 4.4 4 C 4.4 6 1.6 5.8 0 4.6 Z",
  cordoes: "M -0.6 5.2 C -1.8 6 -2.6 6.6 -3.4 7.4 M 0.6 5.2 C 1.8 6 2.6 6.6 3.4 7.4",
  pompons: [
    [-3.6, 7.8],
    [3.6, 7.8],
  ],
  // o antebraço da esquerda: sai do cotovelo (emendado na silhueta do
  // casaco) e vem para a frente até o punho, por cima do Puck
  antebraco:
    "M -18.4 11.2 C -15.8 12 -13.2 13.8 -10.9 15.8 L -10.3 22 C -12.6 23 -15.6 22.6 -17.4 20.6 C -18.6 19 -18.9 15.2 -18.4 11.2 Z",
  // a dobra por onde o antebraço passa por cima do braço de cima, e a
  // sombra embaixo dele
  dobraDoCotovelo: "M -18.4 11.2 C -15.8 12 -13.2 13.8 -10.9 15.8",
  sombraDoAntebraco:
    "M -10.5 19.8 C -13 20.8 -15.6 20.4 -17.8 18.8 C -17.7 19.6 -17.6 20.1 -17.4 20.6 C -15.6 22.6 -12.6 23 -10.3 22 Z",
  rugas:
    "M -16 13.4 C -15.4 14.8 -15.2 16.2 -15.6 17.6 M -13.2 14.6 C -12.6 15.8 -12.4 17 -12.8 18.2",
  // o punho listrado (x, y, giro) e a mãozinha segurando o Puck
  punho: [-10, 18.9, -8],
  mao: [-7.8, 18.9],
};
// o antebraço da direita: o da esquerda espelhado
const ANTEBRACO_DA_DIREITA = "scale(-1 1)";

// ---------- o Puck, de pelúcia ----------
// Um boneco de olhos de botão (o dono pediu assim, depois que o Puck do
// desenho, de tufos e pontas, virou um gato despedaçado a 84px): formas
// redondas e lisas, a máscara branca como retalho costurado, as
// manchinhas da testa de feltro, a boca bordada, os olhos de botão
// verde-água com a linha cruzada, e o rabo de tecido à mostra. Com o
// centro da cabeça em (0,0), e posto no colo dela (PUCK_NO_COLO).
const ESCALA_DO_PUCK = 1.1;
const PUCK_NO_COLO = `translate(0.4 12.4) scale(${ESCALA_DO_PUCK})`;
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
// pela direita, passa pela barra do moletom e sobe por fora da manga da
// direita, terminando na ponta branca.
const RABO = {
  todo: "M 6.4 24.6 C 11 27.4 17.6 26.8 21 23.4 C 22.8 21.6 23.4 18.8 22.8 16.4",
  ponta: "M 23.4 19.4 C 23.4 18.4 23.2 17.4 22.8 16.4",
};

// As cores dela e do Puck — tiradas do roxo e do ouro do app, como todas.
const COR_DELA = {
  // a pele, as bochechas e a sombra da franja na testa
  pele: "oklch(from var(--gold) 0.97 0.025 calc(h - 15))",
  sombraDaPele: "oklch(from var(--purple) 0.9 0.035 calc(h + 40))",
  // o cabelo: loiro claro, com a sombra e o brilho; os cachões passam do
  // creme ao rosa pelo pêssego
  cabelo: "oklch(from var(--gold) 0.92 0.095 calc(h + 22))",
  sombraDoCabelo: "oklch(from var(--gold) 0.8 0.11 calc(h + 10))",
  luzDoCabelo: "oklch(from var(--gold) 0.99 0.03 calc(h + 30))",
  cacho: "oklch(from var(--gold) 0.95 0.075 calc(h + 28))",
  sombraDoCacho: "oklch(from var(--gold) 0.86 0.095 calc(h + 16))",
  pontaDoCacho: "oklch(from var(--purple) 0.85 0.085 calc(h + 50))",
  sombraDaPonta: "oklch(from var(--purple) 0.75 0.12 calc(h + 50))",
  // os olhos: o azul, o escuro de cima, o verde-água de baixo, a
  // borboleta e os cílios marrons
  olho: "oklch(from var(--purple) 0.62 0.14 calc(h - 60))",
  olhoEscuro: "oklch(from var(--purple) 0.45 0.13 calc(h - 55))",
  olhoClaro: "oklch(from var(--purple) 0.82 0.1 calc(h - 105))",
  borboleta: "oklch(from var(--purple) 0.92 0.06 calc(h + 50))",
  cilios: "oklch(from var(--gold) 0.3 0.05 calc(h - 20))",
  sobrancelha: "oklch(from var(--gold) 0.6 0.08 calc(h - 15))",
  // os laços do cabelo, a coroa
  laco: "oklch(from var(--purple) 0.74 0.16 calc(h + 45))",
  sombraDoLaco: "oklch(from var(--purple) 0.62 0.17 calc(h + 45))",
  vinho: "oklch(from var(--purple) 0.48 0.17 calc(h + 50))",
  // o tricô magenta da figura, a faixa roxa e o lilás do laço
  moletom: "oklch(from var(--purple) 0.6 0.19 calc(h + 50))",
  sombraDoMoletom: "oklch(from var(--purple) 0.5 0.18 calc(h + 50))",
  luzDoMoletom: "oklch(from var(--purple) 0.7 0.16 calc(h + 50))",
  canelado: "oklch(from var(--purple) 0.54 0.18 calc(h + 50))",
  faixa: "oklch(from var(--purple) 0.5 0.14 h)",
  bordaDaFaixa: "oklch(from var(--purple) 0.78 0.09 h)",
  lilas: "oklch(from var(--purple) 0.8 0.08 calc(h + 30))",
  // o Puck
  cinza: "oklch(from var(--purple) 0.8 0.012 h)",
  sombraDoCinza: "oklch(from var(--purple) 0.68 0.02 h)",
  branco: "oklch(from var(--purple) 0.98 0.006 h)",
  botao: "oklch(from var(--purple) 0.62 0.11 calc(h - 112))",
  bordaDoBotao: "oklch(from var(--purple) 0.42 0.08 calc(h - 112))",
  narizDoPuck: "oklch(from var(--purple) 0.76 0.11 calc(h + 55))",
};

/**
 * As cores do traço e as grossuras vêm do `MolduraArte` (as dela, de
 * COR_DELA). `balanca` é o tombo da cabeça, viva (ver "o inverno" lá).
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
  // o recorte do tricô pela silhueta do casaco: um id por avatar, senão o
  // segundo avatar com o Inverno na tela usaria o recorte do primeiro
  const id = useId().replace(/:/g, "");
  const H = CABECA;
  const M = MOLETOM;
  const P = PUCK;
  const K = COR_DELA;
  // o traço de dentro: na cor da peça, fino e de ponta redonda — a tinta
  // escura é só da silhueta (ver "refeita do zero")
  const fio = (corDoFio, grossura = 0.6) => ({
    fill: "none",
    stroke: corDoFio,
    strokeWidth: grossura,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  });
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
  const tom = (t, creme, rosa) => {
    const k = Math.round(Math.min(1, Math.max(0, (t - 0.48) / 0.36)) * 10) * 10;
    return k === 0 ? creme : k === 100 ? rosa : `color-mix(in oklch, ${rosa} ${k}%, ${creme})`;
  };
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
                  stroke={K.luzDoCabelo}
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
      creme: K.cacho,
      sombra: K.sombraDoCacho,
      rosa: K.pontaDoCacho,
      sombraDaPonta: K.sombraDaPonta,
      dur: ["3.1s", "3.7s"],
      giro: 4,
    });
  const olho = ([x, y], i) => (
    <g key={x} transform={`translate(${x} ${y})${i ? "" : " scale(-1 1)"}`}>
      <g>
        {/* viva, ela pisca: o olho fecha nos cílios e abre de novo */}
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
        <path d={H.iris} fill={K.olho} stroke={K.olhoEscuro} strokeWidth="0.4" />
        <path d={H.fundoDaIris} fill={K.olhoClaro} />
        <path d={H.sombraDaIris} fill={K.olhoEscuro} />
        <path d={H.borboleta} fill={K.borboleta} />
        {H.brilhos.map(([bx, by, rx, ry]) => (
          <ellipse key={bx} cx={bx} cy={by} rx={rx} ry={ry} fill="#fff" />
        ))}
        <path d={H.cilios} fill={K.cilios} />
        <path d={H.cilioDeBaixo} {...fio(K.cilios, 0.35)} />
      </g>
    </g>
  );
  const laco = ([x, y, giro]) => (
    <g key={x} transform={`translate(${x} ${y}) rotate(${giro})`}>
      <path d={H.pontas} fill={K.sombraDoLaco} {...contorno} strokeWidth={traco.detalhe} />
      <path d={H.alcas} fill={K.laco} {...contorno} strokeWidth={traco.detalhe} />
      <path d={H.dobraDasAlcas} {...fio(K.sombraDoLaco, 1)} />
      <path d={H.listras} {...fio(cor.neve, 0.8)} />
      <rect
        x="-1.4"
        y="-1.8"
        width="2.8"
        height="3.4"
        rx="0.9"
        fill={K.sombraDoLaco}
        {...contorno}
        strokeWidth={traco.detalhe}
      />
    </g>
  );
  const cachinho = (lado) => (
    <g key={lado} transform={lado < 0 ? "scale(-1 1)" : undefined}>
      <path d={H.cachinho} fill={K.cabelo} {...contorno} strokeWidth={traco.detalhe} />
      <path d={H.sombraDoCachinho} {...fio(K.sombraDoCabelo, 0.8)} />
    </g>
  );
  // a cabeça inteira, tombada: o cabelo de trás, o rosto, a franja com os
  // fios e o brilho, o rosto (olhos, sobrancelhas,
  // bochechas, boca), os laços e a coroa
  const cabeca = (
    <g transform={INCLINADA}>
      <path d={H.rosto} fill={K.pele} />
      <path d={H.sombraNaTesta} {...fio(K.sombraDaPele, 2.4)} />
      <path d={H.rosto} fill="none" {...contorno} strokeWidth={traco.rosto} />
      <path d={H.franja} fill={K.cabelo} />
      <path d={H.fios} {...fio(K.sombraDoCabelo, 0.6)} />
      <path d={H.brilho} {...fio(K.luzDoCabelo, 1.6)} />
      <path d={H.franja} fill="none" {...contorno} strokeWidth={traco.rosto} />
      <g fill={cor.bochecha} opacity="0.55">
        {H.bochechas.map(([x, y]) => (
          <ellipse key={x} cx={x} cy={y} rx="2.2" ry="1.1" />
        ))}
      </g>
      {H.olhos.map(olho)}
      <path d={H.sobrancelhas} {...fio(K.sobrancelha, 0.5)} />
      <path d={H.boca} {...fio(contorno.stroke, 0.45)} />
      {H.lacos.map(laco)}
      <g transform={H.coroa}>
        <path d={H.estrela} fill={cor.amarelo} {...contorno} strokeWidth="0.35" />
        <circle r="3" fill={K.cacho} {...contorno} strokeWidth={traco.detalhe} />
        <path d="M 0 -3 V 2.6 M -2.9 -0.6 Q 0 0.4 2.9 -0.6" {...fio(K.vinho, 1)} />
        <path d="M -2.8 1.4 Q 0 3.2 2.8 1.4" {...fio(cor.ouro, 1)} />
      </g>
    </g>
  );
  const moletom = (
    <g key="moletom">
      <path d={M.babado} fill={K.canelado} {...contorno} strokeWidth={traco.detalhe} />
      <path d={M.corpo} fill={K.moletom} />
      <path d={M.sombra} fill={K.sombraDoMoletom} />
      <path d={M.sombraDasMangas} fill={K.sombraDoMoletom} />
      <clipPath id={`${id}-casaco`}>
        <path d={M.corpo} />
      </clipPath>
      <path
        d={M.trico}
        {...fio(K.sombraDoMoletom, 0.3)}
        opacity="0.6"
        clipPath={`url(#${id}-casaco)`}
      />
      <path d={M.luz} {...fio(K.luzDoMoletom, 1.8)} />
      <path d={M.costuras} {...fio(K.sombraDoMoletom, 0.7)} />
      <path d={M.franzido} {...fio(K.sombraDoMoletom, 0.6)} />
      <path d={M.corpo} fill="none" {...contorno} strokeWidth={traco.silhueta} />
      {/* a faixa roxa de borda ondulada, com o fio lilás e o zíper */}
      <path d={M.faixa} fill={K.faixa} stroke={K.bordaDaFaixa} strokeWidth="0.6" />
      <path d={M.ziper} {...fio(cor.neve, 0.5)} />
      {/* o capuz caído: a borda magenta e o forro branco */}
      <path d={M.capuz} fill={K.moletom} {...contorno} strokeWidth={traco.detalhe} />
      <path d={M.forro} fill={cor.neve} stroke={K.sombraDoCinza} strokeWidth="0.4" />
      {/* o laço lilás, os cordões e os pompons */}
      <path d={M.cordoes} {...fio(K.lilas, 0.7)} />
      <path d={M.laco} fill={K.lilas} {...contorno} strokeWidth="0.35" />
      <circle cy="4.6" r="0.8" fill={K.lilas} {...contorno} strokeWidth="0.3" />
      {M.pompons.map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="1.4" fill={cor.neve} {...contorno} strokeWidth="0.35" />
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
  // um antebraço: o tecido emendado no cotovelo, a sombra embaixo, as
  // rugas, a dobra por onde ele passa por cima do braço, o punho listrado
  // e a mãozinha segurando o Puck
  const antebraco = (lado) => (
    <g key={lado} transform={lado > 0 ? ANTEBRACO_DA_DIREITA : undefined}>
      <g transform={`translate(${M.mao[0]} ${M.mao[1]})`}>
        <ellipse rx="2" ry="2.3" fill={K.pele} {...contorno} strokeWidth={traco.detalhe} />
        <path d="M 0.4 -0.9 H 1.8 M 0.4 0.5 H 1.8" {...fio(K.sombraDaPele, 0.4)} />
      </g>
      <path d={M.antebraco} fill={K.moletom} />
      <path d={M.sombraDoAntebraco} fill={K.sombraDoMoletom} />
      <path d={M.rugas} {...fio(K.sombraDoMoletom, 0.7)} />
      <path d={M.antebraco} fill="none" {...contorno} strokeWidth={traco.rosto} />
      <g transform={`translate(${M.punho[0]} ${M.punho[1]}) rotate(${M.punho[2]})`}>
        <rect
          x="-1.3"
          y="-3.4"
          width="2.6"
          height="6.8"
          rx="1"
          fill={K.canelado}
          {...contorno}
          strokeWidth={traco.detalhe}
        />
        <path d="M 0 -2.8 V 2.8" {...fio(cor.neve, 0.6)} />
      </g>
    </g>
  );
  // o rabo do Puck, por cima de tudo: o traço gordo é o contorno
  const rabo = (
    <g key="rabo" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={RABO.todo} stroke={contorno.stroke} strokeWidth="4.4" />
      <path d={RABO.todo} stroke={K.cinza} strokeWidth="3" />
      <path d={RABO.ponta} stroke={K.branco} strokeWidth="3" />
      <path d={RABO.todo} {...pesponto} />
    </g>
  );
  return (
    <g data-quem="beatrice">
      {/* os cachões caem por trás de tudo, como as marias-chiquinhas da
          figura; o moletom e o Puck ficam na frente deles */}
      {balanca(
        <g transform={INCLINADA}>
          {cacho(-1)}
          {cacho(1)}
        </g>,
        "cachos"
      )}
      {/* o cabelo de trás vem antes do casaco: a borda de baixo dele é reta,
          e por cima da gola ela virava um risco embaixo do queixo */}
      {balanca(
        <g transform={INCLINADA}>
          <path d={H.atras} fill={K.cabelo} {...contorno} strokeWidth={traco.silhueta} />
        </g>,
        "atras"
      )}
      {moletom}
      {balanca(cabeca, "cabeca")}
      {puck}
      {antebraco(-1)}
      {antebraco(1)}
      {rabo}
      {/* os cachinhos das pontas das mechas caem por cima dos ombros, e
          por isso vêm depois das mangas */}
      {balanca(
        <g transform={INCLINADA}>
          {cachinho(-1)}
          {cachinho(1)}
        </g>,
        "cachinhos"
      )}
    </g>
  );
}
