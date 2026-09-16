import { useId } from "react";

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

// ---------- o sorteio é FIXO ----------
// A chama e a sombra precisam de pontas de tamanhos diferentes, senão
// viram serrilha — foi exatamente o que o dono viu e chamou de sem
// graça. Mas `Math.random` daria uma moldura diferente a cada desenho, e
// a mesma pessoa teria uma foto diferente a cada recarga.
//
// Esta função é determinística: mesma entrada, mesma saída, para sempre
// e em todo aparelho. É o truque de `sin` que shader usa para ruído
// barato — não é aleatoriedade de verdade, e não precisa ser.
const sorteio = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// ---------- um contorno irregular em volta do quadrado ----------
// Anda em volta do avatar em `n` passos. Em cada um calcula até onde vai
// a borda do QUADRADO naquele ângulo (é o `max(|cos|, |sin|)`, que
// transforma o raio de um círculo no raio de um quadrado) e soma uma
// distância que varia.
const raioNoAngulo = (a) => 50 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));

const emVolta = (a, r) => [50 + r * Math.cos(a), 50 + r * Math.sin(a)];
const xy = ([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`;

// ---------- línguas de fogo ----------
// A primeira versão era um contorno ondulado — pontos em distâncias
// diferentes ligados por curvas — e o que saía era uma bolha, não fogo.
// Fogo tem PONTA: sobe em bico e desce em curva.
//
// Aqui cada língua é isso: do vale sobe por uma quadrática até um bico
// (que é um ponto, não uma curva) e desce por outra quadrática até o
// vale seguinte. A altura de cada bico é sorteada, e é a variação que
// separa chama de serrilha — foi exatamente o que faltava na versão em
// CSS, onde todo dente tinha o mesmo tamanho.
//
// `inclinacao` desloca o bico ao longo do contorno: as línguas deixam de
// apontar para fora em ângulo reto e passam a lamber para o mesmo lado,
// que é como fogo se comporta.
const linguas = (n, vale, altura, semente, inclinacao = 0.35) => {
  const passo = (Math.PI * 2) / n;
  let d = `M ${xy(emVolta(0, raioNoAngulo(0) + vale))}`;
  for (let i = 0; i < n; i++) {
    const a0 = i * passo;
    const a1 = (i + 1) * passo;
    const meio = (a0 + a1) / 2 + passo * inclinacao;
    const alto = altura * (0.35 + 0.65 * sorteio(i + semente));
    const bico = emVolta(meio, raioNoAngulo(meio) + vale + alto);
    const proximo = emVolta(a1, raioNoAngulo(a1) + vale);
    // Os controles ficam no pé da língua, o que dá a barriga larga em
    // baixo e o afunilamento em cima.
    const c1 = emVolta(a0 + passo * 0.2, raioNoAngulo(a0) + vale + alto * 0.25);
    const c2 = emVolta(a1 - passo * 0.1, raioNoAngulo(a1) + vale + alto * 0.2);
    d += ` Q ${xy(c1)} ${xy(bico)} Q ${xy(c2)} ${xy(proximo)}`;
  }
  return `${d} Z`;
};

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

const A = "var(--acento)";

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

  // ---------- 2. Pontilhada ----------
  // Pontos de verdade, redondos: `strokeLinecap="round"` com traço de
  // comprimento quase zero desenha um círculo por parada. Em CSS o
  // `dotted` dá um quadradinho achatado que some a 36px.
  pontilhada: () => (
    <>
      <path d={quadro(2)} fill="none" stroke={A} strokeWidth="3" opacity="0.5" />
      <path
        d={quadro(7)}
        fill="none"
        stroke={A}
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray="0.01 11"
      />
    </>
  ),

  // ---------- 3. Tracejada ----------
  // Traço comprido e ponta arredondada, que é o que separa "tracejada de
  // caderno" de "moldura tracejada".
  tracejada: () => (
    <>
      <path d={quadro(2)} fill="none" stroke={A} strokeWidth="4" />
      <path
        d={quadro(8)}
        fill="none"
        stroke={A}
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray="13 9"
      />
    </>
  ),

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

  // ---------- 5. Medalha ----------
  // Borda de moeda: anel cheio por dentro, coroa de dentes trapezoidais
  // e um fio fechando por fora — os três juntos é que dão a leitura de
  // metal cunhado. E a fita embaixo, que é o que separa medalha de
  // moeda.
  serrilha: () => (
    <>
      <path d="M 44 96 h 12 v 26 l -6 -7 l -6 7 Z" fill={A} />
      <path d={quadro(2)} fill="none" stroke={A} strokeWidth="4" />
      <path
        d={quadro(7)}
        fill="none"
        stroke={A}
        strokeWidth="9"
        strokeDasharray="7 7"
        strokeLinecap="butt"
      />
      <path d={quadro(12)} fill="none" stroke={A} strokeWidth="2.5" />
    </>
  ),

  // ---------- 6. Cantos ----------
  // Cantoneiras com chanfro, do tamanho de armadura. Elas ficam para
  // FORA do retângulo: peça que quebra a silhueta é o que as molduras de
  // jogo têm e uma borda não tem.
  cantos: () => (
    <>
      <path d={quadro(2)} fill="none" stroke={A} strokeWidth="3" opacity="0.55" />
      {nosCantos(
        <path d="M -9 22 V 1 A 10 10 0 0 1 1 -9 H 22 V -2 H 4 A 6 6 0 0 0 -2 4 V 22 Z" fill={A} />
      )}
    </>
  ),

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
  // A que pede 100 dias seguidos, e a que mais precisava de curva: fogo
  // é ponta de tamanho irregular. Duas camadas de contorno sorteado, uma
  // mais alta e transparente, outra mais baixa e cheia.
  chama: ({ idFiltro }) => (
    <>
      <defs>
        <filter id={idFiltro} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
      </defs>
      <path
        d={`${linguas(16, 4, 26, 3)} ${quadro(1)}`}
        fill={A}
        fillRule="evenodd"
        opacity="0.3"
        filter={`url(#${idFiltro})`}
      />
      <path d={`${linguas(16, 2, 18, 3)} ${quadro(0)}`} fill={A} fillRule="evenodd" />
      <path d={quadro(1)} fill="none" stroke={A} strokeWidth="3" />
    </>
  ),

  // ---------- 9. Orelhas ----------
  // A família de orelha de gato que aparece em todo pacote de "avatar
  // frame". A orelha é uma curva, não um triângulo — em CSS ela saía
  // como duas abas quadradas, e foi a que o dono apontou primeiro.
  //
  // O miolo é a mesma forma, menor e em `--surface`, e é ele que faz a
  // orelha parecer orelha em vez de chifre.
  orelhas: () => (
    <>
      <path d={quadro(3)} fill="none" stroke={A} strokeWidth="5" />
      <path d="M 4 4 C 2 -14 6 -26 14 -22 C 24 -17 32 -6 36 3 Z" fill={A} />
      <path d="M 96 4 C 98 -14 94 -26 86 -22 C 76 -17 68 -6 64 3 Z" fill={A} />
      <path d="M 11 1 C 10 -10 12 -17 16 -15 C 22 -12 26 -5 28 1 Z" fill="var(--surface)" />
      <path d="M 89 1 C 90 -10 88 -17 84 -15 C 78 -12 74 -5 72 1 Z" fill="var(--surface)" />
    </>
  ),

  // ---------- 10. Sombra ----------
  // A SHADOW FIRE do Points Shop: retângulo escuro de borda rasgada com
  // o brilho da cor vazando por baixo.
  //
  // ---------- o preto aqui é preto mesmo ----------
  // É a única cor escrita à mão do arquivo, e é deliberado: sombra é
  // escura nos DOIS temas. `--ink` não serve — ele é a tinta do texto, e
  // no tema escuro ele é CLARO, então a sombra viraria auréola branca.
  sombra: ({ idFiltro }) => (
    <>
      <defs>
        <filter id={idFiltro} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>
      <path
        d={`${linguas(14, 5, 17, 71, -0.3)} ${quadro(1)}`}
        fill={A}
        fillRule="evenodd"
        filter={`url(#${idFiltro})`}
      />
      <path
        d={`${linguas(14, 3, 13, 71, -0.3)} ${quadro(0)}`}
        fill="rgba(0, 0, 0, 0.92)"
        fillRule="evenodd"
      />
      <path d={quadro(0)} fill="none" stroke="rgba(0, 0, 0, 0.92)" strokeWidth="4" />
    </>
  ),
};

/**
 * A arte de uma moldura, pronta para entrar dentro do avatar.
 *
 * `aria-hidden` porque ela é enfeite: quem ouve a tela já recebe o nome
 * da pessoa, e "moldura de chama" não é informação sobre ela. E
 * `pointer-events: none` no CSS, senão o desenho roubaria o clique do
 * botão que troca a foto.
 *
 * @param {{ id: string|null }} props
 */
export default function MolduraArte({ id }) {
  // Um id por instância: dois avatares com Neon na mesma tela
  // compartilhariam o `<filter>` do primeiro, e o segundo herdaria um
  // desfoque que não é dele quando o primeiro saísse da árvore.
  const idFiltro = useId().replace(/:/g, "");
  const desenhar = id ? ARTE[id] : null;
  if (!desenhar) return null;

  return (
    <svg className="moldura-arte" viewBox="-25 -25 150 150" aria-hidden="true" focusable="false">
      {desenhar({ idFiltro })}
    </svg>
  );
}
