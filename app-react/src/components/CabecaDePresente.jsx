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
const KUROMI = {
  capuz:
    "M -12.5 7 C -15.5 1 -15 -6 -11.5 -9.5 L -17.5 -21.5 Q -10 -17.5 -5 -13.5 Q 0 -15.5 5 -13.5 Q 10 -17.5 17.5 -21.5 L 11.5 -9.5 C 15 -6 15.5 1 12.5 7 Q 0 13 -12.5 7 Z",
  rosto:
    "M -12 3 C -13 -4.5 -6 -6.5 0 -3 C 6 -6.5 13 -4.5 12 3 C 11.5 10.5 5.5 13.5 0 13.5 C -5.5 13.5 -11.5 10.5 -12 3 Z",
  // dormindo: o olho fechado é um arco para baixo, e o cílio da Kuromi
  // sai do canto de fora
  olhos: "M -7.8 2 Q -5.3 4.6 -2.8 2 M -7.8 2 L -9.6 0.8 M 7.8 2 Q 5.3 4.6 2.8 2 M 7.8 2 L 9.6 0.8",
  boca: "M -1.6 7.6 Q 0 9.2 1.6 7.6",
  pontas: [
    [-17.5, -21.5],
    [17.5, -21.5],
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
 * }} props
 */
export default function CabecaDePresente({ cor, contorno, caveira }) {
  return (
    <g data-quem="kuromi">
      <path d={KUROMI.capuz} fill={cor.capuz} {...contorno} strokeWidth="1.2" />
      {KUROMI.pontas.map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="2.5" fill={cor.capuz} {...contorno} strokeWidth="1.1" />
      ))}
      {caveira(0, -9, 2.7, 0, cor.rosa)}
      <path d={KUROMI.rosto} fill="#fff" {...contorno} strokeWidth="1.1" />
      <g fill={cor.rosa} opacity="0.75">
        <ellipse cx="-7.3" cy="6.4" rx="1.9" ry="1.1" />
        <ellipse cx="7.3" cy="6.4" rx="1.9" ry="1.1" />
      </g>
      <path d={KUROMI.olhos} fill="none" {...contorno} strokeWidth="1.1" />
      <ellipse cx="0" cy="5.6" rx="1.2" ry="0.85" fill={cor.rosa} {...contorno} strokeWidth="0.5" />
      <path d={KUROMI.boca} fill="none" {...contorno} strokeWidth="0.8" />
    </g>
  );
}
