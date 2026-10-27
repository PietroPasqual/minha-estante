// ---------- A Beatrice, que só se enrola para quem tem a cortesia ----------
// O Inverno (ver "o inverno" em MolduraArte.jsx) é o mesmo cobertor para
// todo mundo, e quem se enrola nele depende de quem OLHA: quem tem a
// cortesia `inverno` no painel vê a Beatrice; qualquer outra pessoa — um
// amigo, o feed, o link público — vê o ursinho original.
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
// laços rosa de listra branca. Por isso eles descem por cima do cobertor,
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
//   e ela estava enrolada numa bolha. A manta agora é uma manta (a aba
//     cruzada, o forro, as dobras), e das mãos saem os punhos vinho de
//     renda do vestido — a cor dela, que é o que se reconhece de longe.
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
// junto; a gola não.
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
  // a gola de pelo branco, por cima da manta: fofa na borda de baixo,
  // com os dois pompons e o lacinho rosa no meio
  gola: "M -11.6 -3.4 C -7 -5 7 -5 11.6 -3.4 C 12.6 -1.6 11.2 0.4 9.6 0.2 C 8.8 1.6 6.6 1.8 5.6 0.8 C 4.4 2.2 2 2.2 1 1.2 C 0 2 -1.4 2 -2.2 1.2 C -3.4 2.2 -5.6 2 -6.4 0.8 C -7.6 1.8 -9.6 1.4 -10 0.2 C -11.8 0.4 -12.8 -1.6 -11.6 -3.4 Z",
  pompons: [
    [-1.5, 2.6],
    [1.5, 2.6],
  ],
  lacinho: "M 0 -0.4 L -2.2 -1.6 L -2.2 0.8 Z M 0 -0.4 L 2.2 -1.6 L 2.2 0.8 Z",
};

/**
 * As cores, o contorno e as grossuras do traço vêm do `MolduraArte`, e a
 * manta e o livro também: são os mesmos para o ursinho, e uma segunda
 * cópia deles aqui divergiria na primeira mudança. `balanca` é o tombo da
 * cabeça, viva (ver "o inverno" lá) — os cachos e os laços tombam junto.
 *
 * @param {{
 *   cor: Record<string, string>,
 *   contorno: Record<string, string>,
 *   traco: { silhueta: number, rosto: number, detalhe: number },
 *   vivo: boolean,
 *   balanca: (desenho: import("react").ReactNode, chave: string) => import("react").ReactNode,
 *   cobertor: import("react").ReactNode,
 *   livro: (corDasMaos: string, manga?: string) => import("react").ReactNode,
 * }} props
 */
export default function PresenteDoInverno({
  cor,
  contorno,
  traco,
  vivo,
  balanca,
  cobertor,
  livro,
}) {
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
      {cobertor}
      {balanca(
        <>
          <path d={B.gola} fill={cor.neve} {...contorno} strokeWidth={traco.detalhe} />
          <path d={B.lacinho} fill={cor.laco} {...contorno} strokeWidth="0.35" />
          {B.pompons.map(([px, py]) => (
            <circle
              key={px}
              cx={px}
              cy={py}
              r="1.3"
              fill={cor.neve}
              {...contorno}
              strokeWidth="0.35"
            />
          ))}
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
      {livro(cor.pele, cor.vestido)}
    </g>
  );
}
