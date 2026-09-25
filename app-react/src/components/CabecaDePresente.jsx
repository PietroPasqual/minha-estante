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
// Desenhada de frente, com o centro da cabeça em (0,0) — o mesmo sistema
// do diabrete, que o `MolduraArte` deita no travesseiro com a mesma
// transformação. O capuz é uma forma só com as duas orelhas; o rosto é a
// gota branca por cima, com a ponta para cima no meio da testa — o "bico"
// do capuz que é a cara da Kuromi.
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
const KUROMI = {
  capuz:
    "M -13 9 C -16.2 4 -16.4 -1 -14.6 -4.6 L -18.8 -7.4 L -20 -24.5 C -15 -21 -9.6 -16.6 -5.6 -13.6 C -2 -15 2 -15 5.6 -13.6 C 9.6 -16.6 15 -21 20 -24.5 L 18.8 -7.4 L 14.6 -4.6 C 16.4 -1 16.2 4 13 9 Q 0 15.5 -13 9 Z",
  // o brilho: um risco claro na curva de cima à esquerda do capuz, e um
  // em cada orelha
  brilho:
    "M -11.8 -4.8 C -12 -8.4 -9.8 -11.4 -6.8 -12.4 M -17.8 -20.2 L -17 -10.6 M 16.2 -17.6 L 16.8 -11",
  rosto:
    "M -13 3.4 C -14 -5.2 -6.2 -7.6 0 -3 C 6.2 -7.6 14 -5.2 13 3.4 C 12.6 11.4 6 14.4 0 14.4 C -6 14.4 -12.6 11.4 -13 3.4 Z",
  // dormindo: o olho fechado é um arco para baixo, e os dois cílios da
  // Kuromi saem do canto de fora
  olhos:
    "M -8.8 2.6 Q -5.8 5.6 -2.8 2.6 M -8.8 2.6 L -10.8 1.5 M -8.4 3.7 L -10.4 3.7 M 8.8 2.6 Q 5.8 5.6 2.8 2.6 M 8.8 2.6 L 10.8 1.5 M 8.4 3.7 L 10.4 3.7",
  // as duas bocas da animação da referência: aberta no quadro A (ronco),
  // fechada no B
  boca: "M -1.7 8.4 Q 0 10 1.7 8.4",
  bocaAberta: [0, 9, 1.25, 1.5],
  pontas: [
    [-20, -24.5],
    [20, -24.5],
  ],
};

/**
 * As cores, o contorno e a caveira vêm do `MolduraArte`: são os mesmos do
 * resto da cama, e uma segunda cópia deles aqui divergiria na primeira
 * mudança.
 *
 * @param {{
 *   cor: Record<string, string>,
 *   contorno: Record<string, string>,
 *   caveira: (x: number, y: number, s: number, giro: number, cor: string) => import("react").ReactNode,
 *   quadro: (qual: "A" | "B", desenho: import("react").ReactNode) => import("react").ReactNode,
 * }} props
 *
 * `quadro` é o da animação da Soneca (ver MolduraArte.jsx): o que só
 * existe num dos dois quadros — aqui, a boca — passa por ele.
 */
export default function CabecaDePresente({ cor, contorno, caveira, quadro }) {
  return (
    <g data-quem="kuromi">
      <path d={KUROMI.capuz} fill={cor.capuz} {...contorno} strokeWidth="1.2" />
      {KUROMI.pontas.map(([x, y]) => (
        <g key={x}>
          <circle cx={x} cy={y} r="2.9" fill={cor.capuz} {...contorno} strokeWidth="1.1" />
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
      {caveira(0, -8.6, 3.7, 0, cor.rosaDoRosto)}
      <path d={KUROMI.rosto} fill="#fff" {...contorno} strokeWidth="1.1" />
      <g fill={cor.rosaDoRosto} opacity="0.75">
        <ellipse cx="-8" cy="7" rx="2.2" ry="1.25" />
        <ellipse cx="8" cy="7" rx="2.2" ry="1.25" />
      </g>
      <path d={KUROMI.olhos} fill="none" {...contorno} strokeWidth="1.2" />
      <ellipse
        cx="0"
        cy="6.2"
        rx="1.3"
        ry="0.9"
        fill={cor.rosaDoRosto}
        {...contorno}
        strokeWidth="0.5"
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
          strokeWidth="0.7"
        />
      )}
      {quadro("B", <path d={KUROMI.boca} fill="none" {...contorno} strokeWidth="0.85" />)}
    </g>
  );
}
