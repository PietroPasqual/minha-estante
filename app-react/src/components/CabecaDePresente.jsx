import { useId } from "react";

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
// (uma reta da quina até a ponta) e estufa um pouco para fora. Na da
// aparência, a cabeça ganhou volume (ver "o volume" abaixo): sombra no
// capuz e nas bolinhas do lado longe da lua, o fio de luar do lado dela,
// a sombra do capuz na testa, e o olho fechado cheio, afinando nas pontas.
//
// E na seguinte: o preto do capuz puxa para o roxo do app (preto chapado
// lia como buraco ao lado da cama azul-lilás) e ganha contorno numa tinta
// mais escura que a da cama; as orelhas trocam as retas por curvas — a
// borda de dentro côncava, a de fora estufada, a quina arredondada, sem
// mudar onde ela fica —; o rosto cresce um tico, a caveira também, e as
// bochechas ganham os risquinhos de corar.
//
// ---------- a silhueta ----------
// Na passada seguinte, o dono pediu a silhueta melhor. Ela tinha a cabeça
// baixa e chata entre as orelhas (o alto do capuz em -15) e orelhas finas
// e em pé, que deitadas liam como espeto. Agora:
//
//   o alto do capuz sobe (-17,6) e a cabeça fica redonda entre as orelhas;
//   as orelhas têm a base mais larga, abrem em V e a ponta vira para FORA
//     — a da bolinha grande;
//   as abas dos lados (as quinas) saem mais, na altura dos olhos;
//   e o capuz fica mais cheio nas bochechas.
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
    "M -13.4 9.8 C -17 5.8 -17.4 1 -15.4 -3.2 Q -18.6 -3.6 -19.6 -7.2 C -22.4 -12 -23.6 -19 -21.6 -25.6 C -17.2 -22.6 -11.6 -19 -6.8 -15.4 C -2.4 -17.6 2.4 -17.6 6.8 -15.4 C 12 -19 18.4 -21.4 23.4 -24.4 C 25 -18.6 23.8 -12 21 -7.2 Q 19 -3.6 15.8 -3.2 C 17.6 1 17 5.8 13.4 9.8 Q 0 16.8 -13.4 9.8 Z",
  // ---------- o volume: luz da lua de um lado, sombra do outro ----------
  // O capuz era cinza chapado com três riscos de brilho retos, que liam
  // como plástico. Agora ele tem o volume do resto do quarto: a lua fica
  // em cima à esquerda, então o lado de cá do capuz e a orelha que deita
  // no travesseiro ficam na sombra (tudo fora da elipse `luz`), e a borda
  // de cima à esquerda ganha o fio de luar (`bordaDaLuz`). No alto do
  // capuz, um brilho mole em gota, e não risco.
  luz: [-6.5, -9, 16, 21],
  bordaDaLuz:
    "M -15.4 -3.2 Q -18.6 -3.6 -19.6 -7.2 C -22.4 -12 -23.6 -19 -21.6 -25.6 M -6.8 -15.4 C -2.4 -17.6 2.4 -17.6 6.8 -15.4",
  brilho: "M -12.2 -6.2 C -12.2 -9.2 -10.2 -11.6 -7.6 -12.4 C -9.2 -10.6 -10.2 -8.6 -10.6 -6 Z",
  // a sombra que o capuz faz no rosto, na borda de cima dele
  bordaDoRosto: "M -13.8 4 C -14.4 -3.6 -10 -6.9 -3.4 -3.2 C 2.4 -7.9 10.8 -6.4 10.8 1.8",
  rosto:
    "M -13.8 4 C -14.4 -3.6 -10 -6.9 -3.4 -3.2 C 2.4 -7.9 10.8 -6.4 10.8 1.8 C 11 10.4 4.6 15.2 -2.6 15.2 C -8.8 15.2 -13.4 10.8 -13.8 4 Z",
  // dormindo: o olho fechado é uma meia-lua fina, cheia — grossa no meio
  // e afinando nas pontas, como traço de pincel —, e os dois cílios da
  // Kuromi saem do canto de fora
  olhos:
    "M -11.4 3.1 Q -9.4 5.9 -7.4 3.1 Q -9.4 4.5 -11.4 3.1 Z M -1.9 2.9 Q 1.3 6.9 4.5 2.8 Q 1.3 5.2 -1.9 2.9 Z",
  cilios: "M -11.3 3.1 L -12.9 2.1 M -11 4.1 L -12.6 4.3 M 4.4 2.8 L 6.5 1.6 M 4.1 4 L 6.2 4.1",
  // as duas bocas da animação da referência: aberta no quadro A (ronco),
  // fechada no B
  boca: "M -6 8.9 Q -4.4 10.4 -2.8 8.9",
  bocaAberta: [-4.4, 9.4, 1.2, 1.45],
  nariz: [-4.4, 6.6],
  // as bochechas: [x, y, rx, ry] — a de lá menor —, com os risquinhos de
  // corar por cima
  bochechas: [
    [-11, 7.4, 1.6, 1.1],
    [3.9, 7.5, 2.4, 1.35],
  ],
  corada:
    "M -11.7 8 L -11.3 6.9 M -10.7 8.1 L -10.3 7 M 2.7 8.3 L 3.2 6.9 M 3.8 8.4 L 4.3 7 M 4.9 8.3 L 5.4 6.9",
  pontas: [
    [-21.4, -25.8],
    [23.4, -24.6],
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
 *   volume: (id: string, forma: string, jeito: {
 *     luz: number[], bordaDaLuz: string, sombra: string, luar: string, grossura?: number,
 *   }) => import("react").ReactNode,
 * }} props
 *
 * `quadro` é o da animação da Soneca (ver MolduraArte.jsx): o que só
 * existe num dos dois quadros — aqui, a boca — passa por ele. `volume` é o
 * sombreado do quarto inteiro (o mesmo do diabrete e do travesseiro), e o
 * id do recorte sai do `useId`, porque dois avatares com a Soneca na
 * mesma tela dividiriam o recorte do primeiro.
 */
export default function CabecaDePresente({ cor, contorno, traco, caveira, quadro, volume }) {
  const id = useId().replace(/:/g, "");
  return (
    <g data-quem="kuromi">
      <path d={KUROMI.capuz} fill={cor.capuz} />
      {volume(`${id}-capuz`, KUROMI.capuz, {
        luz: KUROMI.luz,
        bordaDaLuz: KUROMI.bordaDaLuz,
        sombra: cor.sombraDoCapuz,
        luar: cor.luarNoCapuz,
      })}
      <path d={KUROMI.brilho} fill={cor.brilhoDoCapuz} opacity="0.55" />
      <path d={KUROMI.capuz} fill="none" {...contorno} strokeWidth={traco.silhueta} />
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
          {/* a bolinha também tem volume: sombra embaixo à direita, brilho
              em cima à esquerda */}
          <path
            d={`M ${x + 2.7} ${y - 1} A 2.9 2.9 0 0 1 ${x - 1} ${y + 2.7} A 3.6 3.6 0 0 0 ${x + 2.7} ${y - 1} Z`}
            fill={cor.sombraDoCapuz}
          />
          <circle cx={x - 0.9} cy={y - 0.9} r="0.8" fill={cor.brilhoDoCapuz} />
        </g>
      ))}
      {caveira(-3.2, -10, 4, -4, cor.rosaDoRosto)}
      {/* a espessura do capuz em volta do rosto: um fio mais claro por
          fora da borda dele, que o rosto cobre pela metade */}
      <path
        d={KUROMI.rosto}
        fill="none"
        stroke={cor.bordaDoCapuz}
        strokeWidth="3.4"
        strokeLinejoin="round"
      />
      <path d={KUROMI.rosto} fill="#fff" />
      <clipPath id={`${id}-rosto`}>
        <path d={KUROMI.rosto} />
      </clipPath>
      <path
        d={KUROMI.bordaDoRosto}
        clipPath={`url(#${id}-rosto)`}
        fill="none"
        stroke={cor.sombraNoRosto}
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path d={KUROMI.rosto} fill="none" {...contorno} strokeWidth={traco.rosto} />
      <g fill={cor.rosaDoRosto} opacity="0.75">
        {KUROMI.bochechas.map(([x, y, rx, ry]) => (
          <ellipse key={x} cx={x} cy={y} rx={rx} ry={ry} />
        ))}
      </g>
      <path
        d={KUROMI.corada}
        fill="none"
        stroke={cor.rosaBorda}
        strokeWidth="0.45"
        strokeLinecap="round"
        opacity="0.8"
      />
      <path d={KUROMI.olhos} fill={cor.tintaEscura} {...contorno} strokeWidth={traco.detalhe} />
      <path d={KUROMI.cilios} fill="none" {...contorno} strokeWidth={traco.detalhe} />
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
