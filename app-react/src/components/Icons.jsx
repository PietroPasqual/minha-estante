// ---------- Ícones ----------
// No app antigo os SVGs eram strings dentro de template literals.
// Aqui viram componentes de verdade: dá pra reaproveitar, tipar e
// mudar tamanho/cor por props sem mexer no HTML.

const base = {
  viewBox: "0 0 24 24",
  stroke: "currentColor",
  strokeWidth: 2.2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  fill: "none",
};

export const IconLivroFechado = (p) => (
  <svg {...base} {...p}>
    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
  </svg>
);

export const IconTV = (p) => (
  <svg {...base} {...p}>
    <rect x="2" y="7" width="20" height="14" rx="2" />
    <path d="m17 2-5 5-5-5" />
  </svg>
);

export const IconMascara = (p) => (
  <svg {...base} {...p}>
    <path d="M5 3h14v8a7 7 0 0 1-14 0z" />
    <path d="M9 8h.01" />
    <path d="M15 8h.01" />
    <path d="M9.5 12.5a3.5 3.5 0 0 0 5 0" />
    <path d="M12 18v3" />
  </svg>
);

export const IconFlor = (p) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 16.5A4.5 4.5 0 1 1 7.5 12 4.5 4.5 0 1 1 12 7.5a4.5 4.5 0 1 1 4.5 4.5 4.5 4.5 0 1 1-4.5 4.5" />
  </svg>
);

export const IconClaquete = (p) => (
  <svg {...base} {...p}>
    <path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    <path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3z" />
    <path d="m6.2 5.3 3.1 3.9" />
    <path d="m12.4 3.4 3.1 4" />
  </svg>
);

export const IconLivroAberto = (p) => (
  <svg {...base} {...p}>
    <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
    <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
  </svg>
);

export const IconLapis = (p) => (
  <svg {...base} {...p}>
    <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
  </svg>
);

export const IconLixeira = (p) => (
  <svg {...base} {...p}>
    <path d="M3 6h18" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
    <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    <line x1="10" y1="11" x2="10" y2="17" />
    <line x1="14" y1="11" x2="14" y2="17" />
  </svg>
);

export const IconPessoas = (p) => (
  <svg {...base} {...p}>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
);

export const IconPerfil = (p) => (
  <svg {...base} {...p}>
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);

export const IconGrafico = (p) => (
  <svg {...base} {...p}>
    <line x1="6" y1="20" x2="6" y2="14" />
    <line x1="12" y1="20" x2="12" y2="8" />
    <line x1="18" y1="20" x2="18" y2="4" />
  </svg>
);

export const IconDado = (p) => (
  <svg {...base} {...p}>
    <rect x="3" y="3" width="18" height="18" rx="4" />
    <circle cx="8.3" cy="8.3" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="15.7" cy="8.3" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="8.3" cy="15.7" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="15.7" cy="15.7" r="1.3" fill="currentColor" stroke="none" />
  </svg>
);

export const IconAlvo = (p) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
  </svg>
);

export const IconOlho = (p) => (
  <svg {...base} {...p}>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

// mapa: tipo de mídia -> componente de ícone. Sem `export`: só o
// `IconeTipo` abaixo usa, e exportar um objeto junto dos componentes
// quebra o hot reload do arquivo inteiro (react-refresh).
const ICONE_TIPO = {
  manga: IconLivroFechado,
  serie: IconTV,
  dorama: IconMascara,
  anime: IconFlor,
  filme: IconClaquete,
  livro: IconLivroAberto,
};

// helper: renderiza o ícone do tipo de uma obra
export function IconeTipo({ tipo, ...rest }) {
  const Comp = ICONE_TIPO[tipo] || ICONE_TIPO.manga;
  return <Comp {...rest} />;
}

export const IconRota = (p) => (
  <svg {...base} {...p}>
    <circle cx="6" cy="19" r="3" />
    <path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15" />
    <circle cx="18" cy="5" r="3" />
  </svg>
);

export const IconChatBalao = (p) => (
  <svg {...base} {...p}>
    <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
  </svg>
);

export const IconCompartilhar = (p) => (
  <svg {...base} {...p}>
    <circle cx="18" cy="5" r="3" />
    <circle cx="6" cy="12" r="3" />
    <circle cx="18" cy="19" r="3" />
    <line x1="8.6" y1="10.5" x2="15.4" y2="6.5" />
    <line x1="8.6" y1="13.5" x2="15.4" y2="17.5" />
  </svg>
);

export const IconRelogio = (p) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);

export const IconCaixa = (p) => (
  <svg {...base} {...p}>
    <path d="M3 8h18v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    <path d="M2 4h20v4H2z" />
    <path d="M10 12h4" />
  </svg>
);

export const IconBandeira = (p) => (
  <svg {...base} {...p}>
    <path d="M5 21V3" />
    <path d="M5 4h9l-1.2 3.2L14 10.5H5z" />
  </svg>
);

export const IconLampada = (p) => (
  <svg {...base} {...p}>
    <path d="M9 18h6" />
    <path d="M10 21.5h4" />
    <path d="M12 2.5a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.9v.7h5v-.7c0-.8.4-1.5 1-1.9A6 6 0 0 0 12 2.5z" />
  </svg>
);

export const IconGuia = (p) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.2 9.3a2.8 2.8 0 0 1 5.5.7c0 1.9-2.7 2.4-2.7 4" />
    <path d="M12 17.5h.01" />
  </svg>
);

// ---------- Idioma ----------
// O globo com os meridianos, que é o desenho que quase todo app usa para
// "trocar de língua". Ele existe porque o botão era só as duas letras
// ("EN") num quadrado, ao lado de outros que têm ícone + rótulo: lia como
// uma sigla solta, e nada dizia que aquilo era o seletor de idioma.
//
// Os dois arcos verticais bastam: com mais meridianos o desenho vira
// rabisco nos 15px em que ele é usado.
//
// ---------- e hoje ele não é desenhado em lugar nenhum ----------
// O seletor saiu do cabeçalho enquanto a tradução não fecha (ver
// lib/i18n.js). Fica aqui, como o dicionário fica lá: religar o botão é
// uma linha, e redesenhar o globo não seria.
export const IconGlobo = (p) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18" />
    <path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18" />
  </svg>
);

// ---------- o ícone do Feed ----------
// Duas fichas empilhadas, cada uma com uma linha de texto: é a FORMA do
// que a tela mostra — uma coisa depois da outra, em ordem.
//
// Não é um sino (aquilo é aviso, e o app já tem o `IconSino` para
// notificação), não é um relógio (o `IconRelogio` já quer dizer "sessão
// de leitura") e não é a chama (sequência). Dois desenhos com o mesmo
// significado é pior que um sem graça — a mesma regra que fez o "For
// you" ficar com o globo e não com uma chama.
export const IconFeed = (p) => (
  <svg {...base} {...p}>
    <rect x="3" y="3" width="18" height="7.5" rx="2" />
    <rect x="3" y="13.5" width="18" height="7.5" rx="2" />
    <path d="M6.5 6.75h7" />
    <path d="M6.5 17.25h7" />
  </svg>
);

export const IconEngrenagem = (p) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="3.2" />
    <path d="M19.4 14.5a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.9-1.2V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.2a2 2 0 1 1 0 4H21a1.7 1.7 0 0 0-1.6 1.2z" />
  </svg>
);

export const IconEtiqueta = (p) => (
  <svg {...base} {...p}>
    <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0l-7.2-7.2A2 2 0 0 1 2.8 12V4.8A2 2 0 0 1 4.8 2.8H12a2 2 0 0 1 1.4.6l7.2 7.2a2 2 0 0 1 0 2.8z" />
    <path d="M7.5 7.5h.01" />
  </svg>
);

export const IconPasta = (p) => (
  <svg {...base} {...p}>
    <path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4l2 2.5h7A1.5 1.5 0 0 1 19 10v7.5A1.5 1.5 0 0 1 17.5 19h-13A1.5 1.5 0 0 1 3 17.5z" />
  </svg>
);

export const IconMarcar = (p) => (
  <svg {...base} {...p}>
    <path d="M3 5.5A2.5 2.5 0 0 1 5.5 3h13A2.5 2.5 0 0 1 21 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18.5z" />
    <path d="m7.5 12 3 3 6-6" />
  </svg>
);

export const IconTrofeu = (p) => (
  <svg {...base} {...p}>
    <path d="M7 4h10v5a5 5 0 0 1-10 0z" />
    <path d="M7 5H4a2 2 0 0 0 0 4h1.5" />
    <path d="M17 5h3a2 2 0 0 1 0 4h-1.5" />
    <path d="M12 14v4" />
    <path d="M9 21h6" />
    <path d="M9.5 18h5l.6 3h-6.2z" />
  </svg>
);

export const IconSair = (p) => (
  <svg {...base} {...p}>
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <path d="m16 17 5-5-5-5" />
    <line x1="21" y1="12" x2="9" y2="12" />
  </svg>
);

export const IconBusca = (p) => (
  <svg {...base} {...p}>
    <circle cx="11" cy="11" r="7" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

// ---------- as duas pontas de seta do rail ----------
// O botão de recolher usava os caracteres « e » soltos. Eram os únicos
// glifos de texto fazendo trabalho de ícone na interface — todo o resto
// vem daqui, e por isso eles não herdavam nem a espessura de traço nem o
// alinhamento óptico dos vizinhos.
//
// Duas pontas em vez de uma girada por CSS: a rotação precisaria de
// `transform` no elemento, que é justamente o que o `:active` do app usa
// para afundar o botão — as duas brigariam pela mesma propriedade.
export const IconChevronEsq = (p) => (
  <svg {...base} {...p}>
    <path d="m14 6-6 6 6 6" />
  </svg>
);

export const IconChevronDir = (p) => (
  <svg {...base} {...p}>
    <path d="m10 6 6 6-6 6" />
  </svg>
);

// A terceira ponta, pelo mesmo motivo dos dois acima: o cabeçalho de
// bloco recolhe e abre, e o estado é dito pela direção da ponta. Girar a
// de cima por CSS esbarraria no `transform` que o `:active` já usa para
// afundar o botão.
export const IconChevronBaixo = (p) => (
  <svg {...base} {...p}>
    <path d="m6 10 6 6 6-6" />
  </svg>
);

export const IconChevronCima = (p) => (
  <svg {...base} {...p}>
    <path d="m6 14 6-6 6 6" />
  </svg>
);

// Moldura com morro e sol: o desenho universal de "imagem". Usado pelo
// lote de capas, que é o único lugar que fala da imagem em si e não da
// obra por trás dela.
export const IconImagem = (p) => (
  <svg {...base} {...p}>
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <circle cx="8.5" cy="8.5" r="1.5" />
    <path d="m21 15-5-5L5 21" />
  </svg>
);

export const IconBaixar = (p) => (
  <svg {...base} {...p}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <path d="m7 10 5 5 5-5" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
);

export const IconEnviar = (p) => (
  <svg {...base} {...p}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <path d="m7 8 5-5 5 5" />
    <line x1="12" y1="3" x2="12" y2="15" />
  </svg>
);

export const IconCadeado = (p) => (
  <svg {...base} {...p}>
    <rect x="4" y="10" width="16" height="11" rx="2" />
    <path d="M8 10V7a4 4 0 0 1 8 0v3" />
  </svg>
);

export const IconSino = (p) => (
  <svg {...base} {...p}>
    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
  </svg>
);

export const IconEstrela = (p) => (
  <svg {...base} {...p}>
    <path d="M12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2Z" />
  </svg>
);

export const IconBrilho = (p) => (
  <svg {...base} {...p}>
    <path d="M9.9 2.5 12 8.5 18 10.6 12 12.7 9.9 18.7 7.8 12.7 1.8 10.6 7.8 8.5 9.9 2.5Z" />
  </svg>
);

export const IconDesfazer = (p) => (
  <svg {...base} {...p}>
    <path d="M1 4v6h6" />
    <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
  </svg>
);

// ---------- o aparelho, não o sinal ----------
// Duas tentativas com barra de sinal (três barras crescentes, depois um
// arco) morreram no mesmo lugar: em 26px, um traço fino de curva
// desenhada à mão vira borrão, não símbolo. As DUAS foram descartadas
// olhando o resultado renderizado, não assumidas prontas.
//
// A saída foi trocar de ideia, não insistir no desenho: um aparelho com
// visto — "já está no seu celular, funciona sem esperar rede nenhuma" —
// só com retângulo, linha e segmentos retos. Nada que dependa de curva
// bem calculada para não borrar pequeno.
export const IconOffline = (p) => (
  <svg {...base} {...p}>
    <rect x="6" y="2.5" width="12" height="19" rx="2" />
    <line x1="9" y1="19" x2="15" y2="19" />
    <path d="m9.5 11.5 2 2 4-4" />
  </svg>
);

export const IconGrade = (p) => (
  <svg {...base} {...p}>
    <rect x="3" y="3" width="8" height="8" rx="1.5" />
    <rect x="13" y="3" width="8" height="8" rx="1.5" />
    <rect x="3" y="13" width="8" height="8" rx="1.5" />
    <rect x="13" y="13" width="8" height="8" rx="1.5" />
  </svg>
);

export const IconOrdenar = (p) => (
  <svg {...base} {...p}>
    <path d="M8 20V4" />
    <path d="M4 8 8 4 12 8" />
    <path d="M16 4v16" />
    <path d="M12 16 16 20 20 16" />
  </svg>
);

// ---------- A chama da sequência de leitura ----------
// Substitui o emoji 🔥, que tinha dois problemas: o desenho era do
// SISTEMA (um no Android, outro no PC, outro no iPhone — o app não
// controlava nada), e a única forma de mostrar "não li hoje" era
// `filter: grayscale(1)`, que deixava o selo com cara de imagem que não
// carregou.
//
// São duas peças de propósito. O corpo é sempre desenhado; o núcleo só
// aparece quando a sequência está acesa (o CSS decide). Assim os dois
// estados se distinguem pela FORMA e não só pela cor — que é o que
// funciona para quem não separa bem laranja de cinza, e continua
// funcionando no tema escuro.
//
// ---------- o traço foi redesenhado, as duas peças não ----------
// O primeiro desenho era o `flame` do Lucide: a língua da esquerda
// terminava num gancho enrolado (o arco de raio 2,5) que, a 15 e 22px,
// lia como um "6" deitado e não como fogo. Este tem a base redonda e
// simétrica, a ponta levemente para a direita e a língua da esquerda
// como uma segunda labareda, sem volta. O núcleo cresceu um pouco: era
// ele que sumia primeiro no selo do cabeçalho.
//
// ---------- as peças que só os degraus altos acendem ----------
// Além do corpo e do núcleo, o desenho traz peças que nascem ESCONDIDAS
// e que o CSS acende por degrau da sequência (ver "a chama esquenta com
// o tempo" no index.css):
//
//   chama-brasa    o miolo branco-quente DENTRO do núcleo. Mora no mesmo
//                  `<g>` do núcleo para tremular junto com ele.
//   chama-faisca   três pontos em volta da labareda (f1, f2, f3), que
//                  aparecem um a um conforme os marcos sobem.
//
// São pontos de traço com comprimento zero (`h.01`): com a ponta
// redonda, viram círculos exatos do tamanho do traço, e continuam
// nítidos de 13 a 96px sem precisar de um `<circle>` por tamanho.
export const IconChama = (p) => (
  <svg {...base} strokeWidth={2} {...p}>
    <path
      className="chama-corpo"
      d="M12.8 2.4C13.2 5.3 15.1 7.1 16.8 8.9 18.5 10.7 19.6 12.8 19.6 15.2 19.6 19.2 16.3 22 12 22S4.4 19.2 4.4 15.2C4.4 12.9 5.4 11 6.9 9.6 7.1 11.2 7.9 12.3 9.1 12.8 8.6 9.3 10 5.3 12.8 2.4Z"
    />
    {/* A labareda do MEIO: a camada entre a borda e o núcleo, sem
        contorno, que faz a chama ter três temperaturas (borda na cor do
        degrau, meio mais quente, centro dourado) em vez de uma casca
        clara com um pingo dentro. É forma e não gradiente de propósito:
        um `<linearGradient>` precisa de `id`, e com várias chamas de
        degraus diferentes na mesma tela todas acabariam usando o
        gradiente — e a cor — da primeira. */}
    <path
      className="chama-meio"
      d="M12.6 6.8C13 9 14.6 10.4 15.8 11.8 16.9 13.1 17.4 14.5 17.4 16 17.4 19 15.1 21 12 21S6.6 19 6.6 16C6.6 14.4 7.3 13.1 8.3 12.2 8.5 13.3 9.1 14 9.9 14.3 9.7 11.6 10.7 8.8 12.6 6.8Z"
    />
    <g className="chama-nucleo">
      <path d="M12 19.9C10.2 19.9 9 18.7 9 17.1 9 15.6 10 14.6 10.9 13.6 11.4 13 11.8 12.4 12 11.6 13.2 12.9 15 14.6 15 17.1 15 18.7 13.8 19.9 12 19.9Z" />
      <path
        className="chama-brasa"
        d="M12 18.7C11.2 18.7 10.7 18.2 10.7 17.5 10.7 16.7 11.4 16.2 11.8 15.5 11.9 15.3 12 15.1 12 14.9 12.6 15.6 13.3 16.5 13.3 17.5 13.3 18.2 12.8 18.7 12 18.7Z"
      />
    </g>
    <path className="chama-faisca f1" d="M19.8 3.8h.01" />
    <path className="chama-faisca f2" d="M4.4 5.6h.01" />
    <path className="chama-faisca f3" d="M21.6 10.4h.01" />
  </svg>
);

// ---------- A medalha do pódio da Trilha ----------
// Ali estava 🥇🥈🥉 literal. Emoji tem dois problemas nesta tela: o
// desenho muda em cada sistema (o do Android não é o do iPhone nem o do
// Windows, e nenhum deles é o traço dos outros ícones do app), e a cor
// vem embutida — não dá para pintá-la pela posição.
//
// Aqui é o mesmo traço dos outros: contorno, `currentColor`, e quem
// escolhe o tom é o CSS (`--medalha-1/2/3`). O traço é 2, e não 2.2:
// este ícone aparece a 14px, e na espessura padrão o desenho fecha.
//
// A forma é o disco EM CIMA e as pontas da fita embaixo. A primeira
// tentativa punha as fitas em cima, saindo do disco como um V — ampliada
// em 5x ela não parecia uma medalha, parecia um par de antenas. Esta
// lê-se a 14px, que é o tamanho em que ela de fato aparece.
export const IconMedalha = (p) => (
  <svg {...base} strokeWidth={2} {...p}>
    <circle cx="12" cy="8.5" r="6" />
    <path d="M8.6 13.4 7.2 21.5 12 18.8l4.8 2.7-1.4-8.1" />
  </svg>
);

// ---------- os três temas (Configurações › Aparência) ----------
// No traço dos outros ícones, e não emoji: o ☀️ amarelo e o 🌙 dourado
// eram as únicas cores fora da paleta naquele controle, e o 💻 do
// sistema muda de desenho a cada aparelho.
export const IconSol = (p) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
  </svg>
);

export const IconLua = (p) => (
  <svg {...base} {...p}>
    <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
  </svg>
);

// Metade clara, metade escura numa tela: "segue o aparelho".
export const IconTemaAparelho = (p) => (
  <svg {...base} {...p}>
    <rect x="2" y="3" width="20" height="14" rx="2" />
    <path d="M12 3v14" />
    <path d="M12 3h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8z" fill="currentColor" stroke="none" />
    <path d="M8 21h8M12 17v4" />
  </svg>
);
