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
// dos dois lados, quase até a barra. O resto, por ordem de quanto aparece:
//
//   a testa grande, com o cabelo repartido no meio e as duas mechas
//     emoldurando o rosto, que se viram para fora no queixo;
//   a coroinha vermelha de friso dourado, no alto;
//   a cara de quem se acha: olhos meio fechados (um fio do azul por baixo
//     da pálpebra reta, com o cílio do canto), sobrancelha erguida e o
//     sorrisinho torto;
//   o livro da referência: capa azul com os círculos dourados — é o do
//     cobertor, que vem do MolduraArte.
//
// Desenhada no sistema do embrulho: o pescoço em (0,0) e o centro da
// cabeça em (0,-14).

// Os cachos: de onde saem (embaixo do laço) até onde chegam, quantas
// voltas e a largura no alto e embaixo. Cada volta é um barril mais largo
// que alto, de borda de baixo redonda; desenhadas de baixo para cima, cada
// uma cobre o topo reto da de baixo, e o que sobra à vista é a pilha de
// voltas do parafuso. Mais estreitas, elas liam como trança.
const CACHO = { de: [13.8, -20.5], ate: [19.2, 20], voltas: 6, largura: [13.4, 8.8] };

/** As voltas de um cacho, já no lugar: [centro x, centro y, largura, altura, giro]. */
function voltasDoCacho(lado) {
  const [[x0, y0], [x1, y1]] = [CACHO.de, CACHO.ate];
  const n = CACHO.voltas;
  const altura = (y1 - y0) / n;
  const giro = (Math.atan2(x1 - x0, y1 - y0) * 180) / Math.PI;
  return Array.from({ length: n }, (_, i) => {
    const k = (i + 0.5) / n;
    const largura = CACHO.largura[0] + (CACHO.largura[1] - CACHO.largura[0]) * k;
    return [lado * (x0 + (x1 - x0) * k), y0 + (y1 - y0) * k, largura, altura * 1.1, -lado * giro];
  });
}

const n1 = (v) => Math.round(v * 10) / 10;
// Uma volta em (0,0), desenhada para o cacho da direita — o da esquerda
// é o mesmo, espelhado. "Fora" é o lado longe do rosto (+x).
const VOLTA = {
  /** o barril: topo reto (a de cima o cobre) e a borda de baixo redonda */
  forma: (w, h) => {
    const [x, y] = [w / 2, h / 2];
    return `M ${n1(-x)} ${n1(-y)} C ${n1(-x - 0.8)} ${n1(y * 0.4)} ${n1(-x * 0.6)} ${n1(y + 1.2)} 0 ${n1(y + 1.2)} C ${n1(x * 0.6)} ${n1(y + 1.2)} ${n1(x + 0.8)} ${n1(y * 0.4)} ${n1(x)} ${n1(-y)} Z`;
  },
  /** a sombra do lado de fora: o cilindro virando para longe da luz */
  sombra: (w, h) => {
    const [x, y] = [w / 2, h / 2];
    return `M ${n1(x * 0.35)} ${n1(-y)} L ${n1(x)} ${n1(-y)} C ${n1(x + 0.8)} ${n1(y * 0.4)} ${n1(x * 0.6)} ${n1(y + 1.2)} ${n1(x * 0.05)} ${n1(y + 1.2)} C ${n1(x * 0.55)} ${n1(y * 0.6)} ${n1(x * 0.55)} ${n1(-y * 0.2)} ${n1(x * 0.35)} ${n1(-y)} Z`;
  },
  /** a costura do parafuso: de dentro, no alto, até a borda de baixo do lado de fora */
  costura: (w, h) => {
    const [x, y] = [w / 2, h / 2];
    return `M ${n1(-x * 0.9)} ${n1(-y * 0.1)} C ${n1(-x * 0.3)} ${n1(y * 0.9)} ${n1(x * 0.4)} ${n1(y + 0.4)} ${n1(x * 0.92)} ${n1(y * 0.2)}`;
  },
  /** o brilho, do lado de dentro, no alto */
  brilho: (w, h) => {
    const [x, y] = [w / 2, h / 2];
    return `M ${n1(-x * 0.62)} ${n1(-y * 0.55)} Q ${n1(-x * 0.3)} ${n1(-y * 0.05)} ${n1(x * 0.05)} ${n1(-y * 0.2)}`;
  },
  /** a pontinha que enrola para dentro, embaixo da última volta */
  ponta: (h) => {
    const y = h / 2 + 0.6;
    return `M -2.6 ${n1(y)} C -3.4 ${n1(y + 3.6)} 0.4 ${n1(y + 5.8)} 2.6 ${n1(y + 3.8)} C 0.8 ${n1(y + 3.8)} -0.2 ${n1(y + 2.4)} 0.6 ${n1(y)} Z`;
  },
};

const BEATRICE = {
  // o cabelo de trás da cabeça, que aparece em volta do rosto
  cabeloAtras:
    "M -13.6 -13 C -14.4 -24.6 -8 -30.8 0 -30.8 C 8 -30.8 14.4 -24.6 13.6 -13 C 13.2 -8 11.4 -4.6 9 -3.2 L -9 -3.2 C -11.4 -4.6 -13.2 -8 -13.6 -13 Z",
  rosto:
    "M -10.8 -15 C -10.8 -23.4 -6 -27.8 0 -27.8 C 6 -27.8 10.8 -23.4 10.8 -15 C 10.8 -8 6.2 -2.8 0 -2.8 C -6.2 -2.8 -10.8 -8 -10.8 -15 Z",
  // as duas mechas: da risca no meio, em volta da testa, descendo pelo
  // lado do rosto até a ponta que vira para fora no queixo
  mechas:
    "M -0.3 -30.6 C -7.6 -30.4 -12.8 -25.6 -13.3 -17 C -13.7 -11 -13.1 -6.2 -14.6 -2.4 C -12.4 -2.8 -11.1 -4.4 -10.5 -6.8 C -9.9 -9.8 -10.1 -13.2 -9.9 -16.8 C -9.5 -22.6 -6.2 -26.6 -0.3 -27.1 Z M 0.3 -30.6 C 7.6 -30.4 12.8 -25.6 13.3 -17 C 13.7 -11 13.1 -6.2 14.6 -2.4 C 12.4 -2.8 11.1 -4.4 10.5 -6.8 C 9.9 -9.8 10.1 -13.2 9.9 -16.8 C 9.5 -22.6 6.2 -26.6 0.3 -27.1 Z",
  // os fios de sombra nas mechas
  fios: "M -3.4 -28.4 C -7.6 -27 -10.6 -23.6 -11.4 -18.4 M -12 -12 C -12 -8.8 -12.4 -6 -13 -4 M 3.4 -28.4 C 7.6 -27 10.6 -23.6 11.4 -18.4 M 12 -12 C 12 -8.8 12.4 -6 13 -4",
  // a sombra do cabelo na testa, logo abaixo da risca
  sombraNaTesta:
    "M -9.9 -16.8 C -9.5 -22.6 -6.2 -26.6 -0.3 -27.1 M 0.3 -27.1 C 6.2 -26.6 9.5 -22.6 9.9 -16.8",
  // os olhos de quem se acha: o fio de azul por baixo da pálpebra reta
  olhos: "M -8 -13.5 Q -5.2 -10.4 -2.4 -13.5 Z M 2.4 -13.5 Q 5.2 -10.4 8 -13.5 Z",
  palpebras:
    "M -8.6 -13.3 Q -5.2 -14.6 -2.1 -13.5 M 2.1 -13.5 Q 5.2 -14.6 8.6 -13.3 M -8.6 -13.3 L -9.8 -14.3 M 8.6 -13.3 L 9.8 -14.3",
  // o brilho de cada olho
  brilhos: [
    [-4.4, -12.5],
    [6, -12.5],
  ],
  sobrancelhas: "M -7.6 -17.6 Q -5.6 -18.5 -3.6 -17.9 M 3.6 -17.9 Q 5.6 -18.5 7.6 -17.6",
  boca: "M -2.4 -7.4 Q 0 -5.7 2.6 -7.8",
  bochechas: [
    [-7.3, -9.6],
    [7.3, -9.6],
  ],
  // os laços: [x, y, giro] — e o laço em si, em (0,0), com as alças
  // para fora (+x). O da esquerda é o mesmo, espelhado.
  lacos: [
    [-14, -24, 10],
    [14, -24, -10],
  ],
  // o laço: duas alças gordas, uma para dentro e outra para fora, e duas
  // pontinhas de fita caindo por cima do cacho
  pontas:
    "M 0.4 0.8 C 1.4 2.8 2.6 4.4 4.2 5.8 L 2.4 6 L 2 7.4 C 0.8 5.4 -0.1 3.2 0.2 0.8 Z M -0.4 0.8 C -1.2 2.8 -2.2 4.2 -3.6 5.4 L -1.8 5.6 L -1.6 7 C -0.6 5.2 0 3.2 -0.2 0.8 Z",
  alcas:
    "M 0.4 -0.4 C 1.6 -5.4 7.6 -8 9.8 -4.8 C 11.2 -2.6 9.6 1.6 0.4 0.6 Z M -0.4 -0.4 C -1.4 -5 -6.8 -7.2 -8.8 -4.4 C -10 -2.4 -8.4 1.4 -0.4 0.6 Z",
  // a dobra de cada alça, perto do nó, e a listra branca no meio dela
  dobras: "M 2.4 0.4 C 4.4 0.4 6.6 -0.4 8.4 -1.8 M -2.4 0.4 C -4.2 0.4 -6.2 -0.4 -7.6 -1.6",
  listras: "M 1.8 -1.8 C 3.8 -4.6 7.2 -5.8 9 -3.8 M -1.8 -1.8 C -3.6 -4.2 -6.6 -5.2 -8 -3.6",
  // a coroinha: a bola vermelha, o friso de baixo, a fita do meio e a
  // bolinha de ouro no alto
  coroa: "translate(-2.6 -30.6) rotate(-12)",
};

/**
 * As cores, o contorno e as grossuras do traço vêm do `MolduraArte`, e o
 * cobertor e o livro também: são os mesmos para o ursinho, e uma segunda
 * cópia deles aqui divergiria na primeira mudança. `balanca` é o tombo da
 * cabeça, viva (ver "o inverno" lá) — os cachos e os laços tombam junto.
 *
 * @param {{
 *   cor: Record<string, string>,
 *   contorno: Record<string, string>,
 *   traco: { silhueta: number, rosto: number, detalhe: number },
 *   balanca: (desenho: import("react").ReactNode, chave: string) => import("react").ReactNode,
 *   cobertor: import("react").ReactNode,
 *   livro: (corDasMaos: string) => import("react").ReactNode,
 * }} props
 */
export default function PresenteDoInverno({ cor, contorno, traco, balanca, cobertor, livro }) {
  const B = BEATRICE;
  const cacho = (lado) => {
    const voltas = voltasDoCacho(lado);
    return (
      <g key={lado}>
        {voltas
          .map(([x, y, w, h, giro], i) => {
            // as duas últimas voltas ficam rosa, como a ponta dos cachos dela
            const ponta = i >= voltas.length - 2;
            const [recheio, sombra] = ponta
              ? [cor.pontaDoCabelo, cor.sombraDaPonta]
              : [cor.cabelo, cor.sombraDoCabelo];
            return (
              <g key={i} transform={`translate(${x} ${y}) rotate(${giro}) scale(${lado} 1)`}>
                {i === voltas.length - 1 && (
                  <path
                    d={VOLTA.ponta(h)}
                    fill={recheio}
                    {...contorno}
                    strokeWidth={traco.detalhe}
                  />
                )}
                <path d={VOLTA.forma(w, h)} fill={recheio} />
                <path d={VOLTA.sombra(w, h)} fill={sombra} />
                <path
                  d={VOLTA.brilho(w, h)}
                  fill="none"
                  stroke={cor.luzDoCabelo}
                  strokeWidth="1"
                  strokeLinecap="round"
                />
                <path d={VOLTA.forma(w, h)} fill="none" {...contorno} strokeWidth={traco.detalhe} />
                <path d={VOLTA.costura(w, h)} fill="none" {...contorno} strokeWidth="0.4" />
              </g>
            );
          })
          .reverse()}
      </g>
    );
  };
  return (
    <g data-quem="beatrice">
      {balanca(
        <>
          <path d={B.cabeloAtras} fill={cor.cabelo} {...contorno} strokeWidth={traco.silhueta} />
          <path d={B.rosto} fill={cor.pele} />
          <path
            d={B.sombraNaTesta}
            fill="none"
            stroke={cor.sombraDaPele}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path d={B.rosto} fill="none" {...contorno} strokeWidth={traco.rosto} />
          <path d={B.mechas} fill={cor.cabelo} {...contorno} strokeWidth={traco.rosto} />
          <path
            d={B.fios}
            fill="none"
            stroke={cor.sombraDoCabelo}
            strokeWidth="0.8"
            strokeLinecap="round"
          />
          <g fill={cor.bochecha} opacity="0.75">
            {B.bochechas.map(([x, y]) => (
              <ellipse key={x} cx={x} cy={y} rx="2.1" ry="1.15" />
            ))}
          </g>
          <path d={B.olhos} fill={cor.olho} />
          {B.brilhos.map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="0.55" fill="#fff" />
          ))}
          <path d={B.palpebras} fill="none" {...contorno} strokeWidth="1" />
          <path d={B.sobrancelhas} fill="none" {...contorno} strokeWidth={traco.detalhe} />
          <path d={B.boca} fill="none" {...contorno} strokeWidth={traco.detalhe} />
          <g transform={B.coroa}>
            <circle r="2.6" fill={cor.coroa} {...contorno} strokeWidth={traco.detalhe} />
            <path
              d="M 0 -2.5 V 2 M -2.5 1.1 Q 0 2.5 2.5 1.1"
              fill="none"
              stroke={cor.ouro}
              strokeWidth="0.9"
            />
            <circle cy="-3.2" r="0.9" fill={cor.ouro} {...contorno} strokeWidth="0.35" />
          </g>
        </>,
        "cabeca"
      )}
      {cobertor}
      {balanca(
        <>
          {cacho(-1)}
          {cacho(1)}
          {B.lacos.map(([x, y, giro]) => (
            <g
              key={x}
              transform={`translate(${x} ${y}) rotate(${giro})${x < 0 ? " scale(-1 1)" : ""}`}
            >
              <path
                d={B.pontas}
                fill={cor.sombraDoLaco}
                {...contorno}
                strokeWidth={traco.detalhe}
              />
              <path d={B.alcas} fill={cor.laco} {...contorno} strokeWidth={traco.detalhe} />
              <path
                d={B.dobras}
                fill="none"
                stroke={cor.sombraDoLaco}
                strokeWidth="1.1"
                strokeLinecap="round"
              />
              <path
                d={B.listras}
                fill="none"
                stroke={cor.neve}
                strokeWidth="0.8"
                strokeLinecap="round"
              />
              <ellipse
                rx="1.8"
                ry="2.1"
                fill={cor.laco}
                {...contorno}
                strokeWidth={traco.detalhe}
              />
            </g>
          ))}
        </>,
        "cachos"
      )}
      {livro(cor.pele)}
    </g>
  );
}
