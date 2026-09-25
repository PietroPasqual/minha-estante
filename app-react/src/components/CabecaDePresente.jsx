// ---------- A cabeça da Kuromi, que só desce para quem tem a cortesia ----------
// A Soneca (ver "o quarto" em MolduraArte.jsx) é a mesma cama para todo
// mundo, e quem dorme nela depende de quem OLHA: quem tem a cortesia
// `soneca` no painel vê a Kuromi; qualquer outra pessoa — um amigo, o
// feed, o link público — vê o diabrete original.
//
// A Kuromi é personagem registrada da Sanrio. O dono a quer só para si,
// e por isso ela mora neste arquivo à parte, baixado com `lazy()`: o
// navegador de quem não tem a cortesia nunca pede este pedaço, e o
// desenho dela não passa pela tela nem pela rede de mais ninguém. O nome
// do arquivo é neutro pelo mesmo motivo: ele vira o nome do pedaço, que
// aparece no JavaScript que todo mundo baixa.
//
// Desenhada em pé, com o centro da cabeça em (0,0) — o mesmo sistema do
// diabrete, que o `MolduraArte` deita no travesseiro com a mesma
// transformação. O capuz é uma forma só com as duas orelhas; o rosto é a
// gota branca por cima, com a ponta para cima na testa — o "bico" do
// capuz que é a cara da Kuromi.
//
// ---------- as passadas, pelas referências ----------
// A primeira versão tinha orelhas de régua (duas retas até a ponta) e um
// capuz chapado. Depois o dono mandou uma página de Kuromis oficiais, e
// lado a lado com elas o que faltava era proporção:
//
//   a orelha é uma aba de quatro lados: a borda de dentro sobe curva do
//     alto da cabeça até a ponta; a de fora desce quase reta até uma
//     QUINA que sai para fora da cabeça; e dali uma borda curta volta para
//     o lado do capuz. É essa quina que faz a silhueta dela;
//   as pontas bem altas e abertas, com a bolinha grande;
//   a cabeça mais larga que alta, e o rosto largo, com o bico do capuz
//     descendo até o meio da testa;
//   a caveira GRANDE, perto de um terço da cabeça, logo acima do bico;
//   um brilho claro no capuz e em cada bolinha, que é o que faz o preto
//     ler como tecido, e não como buraco;
//   dormindo, o olho fechado é um arco para baixo com os dois cílios do
//     canto de fora.
//
// Na passada do traço, a borda de fora das orelhas deixou de ser régua
// (uma reta da quina até a ponta) e estufa um pouco para fora, e o capuz
// ganhou sombra do lado longe da lua.
//
// ---------- de lado, e não de frente ----------
// Deitada no travesseiro, a cabeça da referência está em TRÊS QUARTOS: a
// cara virada para baixo e para a esquerda. A primeira versão era um
// rosto de frente, só inclinado — e o dono viu: "a cabeça parece tá de
// frente". Agora a gota branca do rosto é torta e puxada para a esquerda,
// com o bico do capuz junto; o olho de lá é menor e encosta na borda, o
// de cá é maior; nariz, boca e caveira correm na nova linha do meio; e a
// orelha de lá fica mais estreita. Do lado de cá sobra mais capuz: é a
// nuca aparecendo.
const KUROMI = {
  capuz:
    "M -13 9 C -16.2 4 -16.4 -1 -14.6 -4.6 L -17.2 -7.6 C -18 -12.6 -18.4 -19 -17.6 -24.5 C -13.4 -21 -8.8 -16.8 -5.6 -13.6 C -2 -15 2 -15 5.6 -13.6 C 9.6 -16.6 15 -21 20 -24.5 C 20.6 -19 20 -12.4 18.8 -7.4 L 14.6 -4.6 C 16.4 -1 16.2 4 13 9 Q 0 15.5 -13 9 Z",
  // a sombra: o lado do capuz longe da lua, entre o rosto e a borda
  sombra: "M 13.4 -3.6 C 15.4 -0.4 15.2 4.2 12.4 8.4 C 11.6 4.8 11.8 0.2 13.4 -3.6 Z",
  // o brilho: um risco claro na curva de cima à esquerda do capuz, e um
  // em cada orelha
  brilho:
    "M -11.8 -4.8 C -12 -8.4 -9.8 -11.4 -6.8 -12.4 M -15.8 -20.4 L -15.4 -10.8 M 16.2 -17.6 L 16.8 -11",
  rosto:
    "M -13.4 4 C -14 -3.2 -9.8 -6.4 -3.4 -2.8 C 2.2 -7.4 10.2 -6 10.2 1.8 C 10.4 10 4.4 14.6 -2.6 14.6 C -8.6 14.6 -13 10.6 -13.4 4 Z",
  // dormindo: o olho fechado é um arco para baixo, e os dois cílios da
  // Kuromi saem do canto de fora
  olhos:
    "M -11.2 3 Q -9.4 5.1 -7.6 3.1 M -11.2 3 L -12.8 2 M -11 4 L -12.6 4.1 M -1.8 2.8 Q 1.3 5.9 4.4 2.8 M 4.4 2.8 L 6.4 1.7 M 4 3.9 L 6 3.9",
  // as duas bocas da animação da referência: aberta no quadro A (ronco),
  // fechada no B
  boca: "M -6 8.9 Q -4.4 10.4 -2.8 8.9",
  bocaAberta: [-4.4, 9.4, 1.2, 1.45],
  nariz: [-4.4, 6.6],
  // as bochechas: [x, y, rx, ry] — a de lá menor
  bochechas: [
    [-11, 7.4, 1.5, 1.05],
    [3.8, 7.4, 2.2, 1.25],
  ],
  pontas: [
    [-17.6, -24.5],
    [20, -24.5],
  ],
};

/**
 * As cores, o contorno, as grossuras do traço e a caveira vêm do
 * `MolduraArte`: são os mesmos do resto da cama (a tinta do contorno é a
 * da cama, e a grossura já vem dividida pela escala da cabeça — ver "o
 * traço do quarto" lá), e uma segunda cópia deles aqui divergiria na
 * primeira mudança.
 *
 * @param {{
 *   cor: Record<string, string>,
 *   contorno: Record<string, string>,
 *   traco: { silhueta: number, rosto: number, olho: number, detalhe: number },
 *   caveira: (x: number, y: number, s: number, giro: number, cor: string) => import("react").ReactNode,
 *   quadro: (qual: "A" | "B", desenho: import("react").ReactNode) => import("react").ReactNode,
 * }} props
 *
 * `quadro` é o da animação da Soneca (ver MolduraArte.jsx): o que só
 * existe num dos dois quadros — aqui, a boca — passa por ele.
 */
export default function CabecaDePresente({ cor, contorno, traco, caveira, quadro }) {
  return (
    <g data-quem="kuromi">
      <path d={KUROMI.capuz} fill={cor.capuz} {...contorno} strokeWidth={traco.silhueta} />
      <path d={KUROMI.sombra} fill={cor.sombraDoCapuz} />
      {KUROMI.pontas.map(([x, y]) => (
        <g key={x}>
          <circle
            cx={x}
            cy={y}
            r="2.9"
            fill={cor.capuz}
            {...contorno}
            strokeWidth={traco.silhueta}
          />
          <circle cx={x - 0.9} cy={y - 0.9} r="0.8" fill={cor.brilhoDoCapuz} />
        </g>
      ))}
      <path
        d={KUROMI.brilho}
        fill="none"
        stroke={cor.brilhoDoCapuz}
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      {caveira(-3.4, -8.8, 3.6, -4, cor.rosaDoRosto)}
      <path d={KUROMI.rosto} fill="#fff" {...contorno} strokeWidth={traco.rosto} />
      <g fill={cor.rosaDoRosto} opacity="0.75">
        {KUROMI.bochechas.map(([x, y, rx, ry]) => (
          <ellipse key={x} cx={x} cy={y} rx={rx} ry={ry} />
        ))}
      </g>
      <path d={KUROMI.olhos} fill="none" {...contorno} strokeWidth={traco.olho} />
      <ellipse
        cx={KUROMI.nariz[0]}
        cy={KUROMI.nariz[1]}
        rx="1.2"
        ry="0.85"
        fill={cor.rosaDoRosto}
        {...contorno}
        strokeWidth={traco.detalhe}
      />
      {quadro(
        "A",
        <ellipse
          cx={KUROMI.bocaAberta[0]}
          cy={KUROMI.bocaAberta[1]}
          rx={KUROMI.bocaAberta[2]}
          ry={KUROMI.bocaAberta[3]}
          fill={cor.boca}
          {...contorno}
          strokeWidth={traco.detalhe}
        />
      )}
      {quadro("B", <path d={KUROMI.boca} fill="none" {...contorno} strokeWidth={traco.rosto} />)}
    </g>
  );
}
