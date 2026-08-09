// ---------- Ícones das conquistas ----------
// Eram emoji do sistema, e o problema não era o tamanho: era a MISTURA.
// 📖 é chapado, 🏆 é lustroso, 🐉 é 3D — três famílias de desenho lado a
// lado, cada uma renderizada de um jeito diferente em cada aparelho.
// Esta casa já tinha decidido isso uma vez, quando o cadeado do seletor
// de status deixou de ser emoji: "colorido, de outra família, e do
// tamanho que o sistema quisesse".
//
// Aqui são 44 traçados no mesmo padrão dos ícones que o app já usa (ver
// components/Icons.jsx): 24x24, `currentColor`, 2.2 de espessura, pontas
// arredondadas, sem preenchimento. Herdam a cor do texto, então
// funcionam nos dois temas e no estado travado sem regra extra.
//
// ---------- a chave é o NOME da conquista ----------
// Não um índice, que quebraria em silêncio ao inserir uma conquista no
// meio da lista. Renomear uma conquista sem trazer o ícone junto é o
// outro jeito de errar, e há um teste que exige que os 44 nomes tenham
// desenho — nem um a mais, nem um a menos.

// O `react-refresh` quer que um arquivo exporte só componentes, para
// trocar a tela sem recarregar. Aqui o que se exporta é a TABELA (nome →
// desenho) mais o cadeado; separar isso custaria 45 arquivos para ganhar
// hot reload num punhado de traços que quase nunca mudam.
/* eslint-disable react-refresh/only-export-components */

const base = {
  viewBox: "0 0 24 24",
  stroke: "currentColor",
  strokeWidth: 2.2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  fill: "none",
};

// ---------- o corpo translúcido por baixo da linha ----------
// Traçado puro fica seco: 44 contornos vazios numa lista longa lêem como
// rascunho. O app já resolveu isto uma vez, na chama do selo de
// sequência — ela tem um `.chama-corpo` preenchido por baixo do contorno,
// e é o que a faz parecer desenhada em vez de esboçada.
//
// Aqui a silhueta principal de cada ícone leva `className="corpo"`, e o
// CSS a preenche com uma lavagem da PRÓPRIA cor do texto. Continua um
// desenho só: nada de segunda cor, nada de degradê.
const I = (filhos) => {
  const C = (p) => (
    <svg {...base} {...p}>
      {filhos}
    </svg>
  );
  return C;
};

// ---- leitura e acervo ----
const LivroAberto = I(
  <>
    <path
      className="corpo"
      d="M12 6.5C10.5 5 8.5 4.5 4 4.5v13c4.5 0 6.5.5 8 2 1.5-1.5 3.5-2 8-2v-13c-4.5 0-6.5.5-8 2z"
    />
    <path d="M12 6.5v13" />
  </>
);
const Pilha = I(
  <>
    <rect className="corpo" x="3" y="14.5" width="18" height="5.5" rx="1.2" />
    <rect x="4.5" y="9" width="15" height="5.5" rx="1.2" />
    <rect x="6.5" y="3.5" width="11" height="5.5" rx="1.2" />
    <path d="M7 14.5v5.5M8.5 9v5.5M10 3.5V9" />
  </>
);
// A primeira versão traçava as fitas saindo da bola para FORA e para
// cima, e o desenho lia como um par de chifres. Medalha de verdade tem a
// fita subindo até uma barra: é a barra que diz "isto pendura no
// peito".
const Medalha = I(
  <>
    <circle className="corpo" cx="12" cy="15.5" r="5" />
    <path d="M7 3.5h10" />
    <path d="m9 3.5 1.8 7M15 3.5l-1.8 7" />
  </>
);
const Chama = I(
  <path
    className="corpo"
    d="M12 3s5 4.2 5 8.5a5 5 0 0 1-10 0c0-1.7.8-3 1.6-4 .2 1.2.9 2 1.9 2 1.3 0 2-1.2 2-2.8 0-1.3-.5-2.6-.5-3.7z"
  />
);
const Escudo = I(
  <>
    <path className="corpo" d="M12 3 4.5 6v6c0 4.4 3.2 7.9 7.5 9 4.3-1.1 7.5-4.6 7.5-9V6z" />
    <path d="m12 8.5 1.3 2.7 2.9.4-2.1 2 .5 2.9-2.6-1.4-2.6 1.4.5-2.9-2.1-2 2.9-.4z" />
  </>
);
const Bandeirinhas = I(
  <>
    <path className="corpo" d="M5 21V4" />
    <path d="M5 5h14v9H5z" />
    <path d="M5 9.5h4.7V5M9.7 9.5H19M9.7 14V9.5M14.3 5v4.5M14.3 14V9.5" />
  </>
);
const Trofeu = I(
  <>
    <path className="corpo" d="M7 4h10v5a5 5 0 0 1-10 0z" />
    <path d="M7 5.5H4.5V8a3 3 0 0 0 3 3M17 5.5h2.5V8a3 3 0 0 1-3 3" />
    <path d="M12 14v3.5M8.5 20.5h7" />
  </>
);
const Estrela = I(
  <path
    className="corpo"
    d="m12 3.5 2.6 5.5 5.9.8-4.3 4.2 1 6-5.2-2.9-5.2 2.9 1-6L3.5 9.8l5.9-.8z"
  />
);
const Alvo = I(
  <>
    <circle className="corpo" cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="12" r="4" />
    <circle cx="12" cy="12" r="0.6" />
  </>
);
const Coroa = I(
  <>
    <path className="corpo" d="M3.5 7.5 7 13l5-8 5 8 3.5-5.5V18H3.5z" />
    <path d="M3.5 20.5h17" />
  </>
);
const Raio = I(<path className="corpo" d="M13.5 2.5 5 13.5h6L10.5 21.5 19 10.5h-6z" />);
const Etiqueta = I(
  <>
    <path className="corpo" d="M20.5 12.8 12.8 20.5a2 2 0 0 1-2.8 0L3 13.5V3.5h10z" />
    <path d="M8 8h.01" />
  </>
);
const Templo = I(
  <>
    <path className="corpo" d="M2.5 8.5 12 3.5l9.5 5" />
    <path d="M5 8.5v9M9.7 8.5v9M14.3 8.5v9M19 8.5v9" />
    <path d="M3 20.5h18" />
  </>
);
const Infinito = I(
  <path
    className="corpo"
    d="M7 8.5a3.5 3.5 0 1 0 0 7c2.8 0 3.2-3.5 5-3.5s2.2 3.5 5 3.5a3.5 3.5 0 1 0 0-7c-2.8 0-3.2 3.5-5 3.5S9.8 8.5 7 8.5z"
  />
);
const BandeiraMastro = I(
  <>
    <path className="corpo" d="M6 21V3" />
    <path d="M6 4h12l-3 4 3 4H6z" />
  </>
);
const Coracao = I(
  <path
    className="corpo"
    d="M12 20.5S3.5 15 3.5 9.2A4.7 4.7 0 0 1 12 6.4a4.7 4.7 0 0 1 8.5 2.8c0 5.8-8.5 11.3-8.5 11.3z"
  />
);
const Montanha = I(
  <>
    <path d="M1.5 19.5 8 8l3.6 6.2" />
    <path className="corpo" d="m10 19.5 5-8.5 6.5 8.5z" />
    <path d="M1.5 19.5h21" />
  </>
);

// ---- variedade de mídia ----
const Camadas = I(
  <>
    <path className="corpo" d="m12 3 9 4.5-9 4.5-9-4.5z" />
    <path d="m3.5 12 8.5 4.3 8.5-4.3" />
    <path d="m3.5 16.5 8.5 4.3 8.5-4.3" />
  </>
);
const ArcoIris = I(
  <>
    <rect className="corpo" x="3" y="3" width="7.5" height="7.5" rx="1.2" />
    <circle cx="17.2" cy="6.8" r="3.8" />
    <path d="m6.8 13.5 3.8 7h-7.6z" />
    <path className="corpo" d="m17.2 13 3.3 3.3-3.3 3.3-3.3-3.3z" />
  </>
);
const Claquete = I(
  <>
    <rect className="corpo" x="2.5" y="9" width="19" height="11.5" rx="1.5" />
    <path d="m3 9 2.5-4.5 17 2.2L21.5 9" />
    <path d="m9 8.2-1.6-4M14.5 8.9l-1.6-4" />
  </>
);
const LivroFechado = I(
  <>
    <path className="corpo" d="M5 4.5A2 2 0 0 1 7 2.5h12v19H7a2 2 0 0 1-2-2z" />
    <path d="M5 17.5h14" />
  </>
);

// ---- organização ----
const Quadro = I(
  <>
    <rect className="corpo" x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="8.5" cy="9.5" r="1.6" />
    <path d="m4 17 5-5 4.5 4.5L17 13l3 3" />
  </>
);
const Lapis = I(
  <>
    <path className="corpo" d="M16.5 3.5 20.5 7.5 8 20H4v-4z" />
    <path d="m14 6 4 4" />
  </>
);
const Pasta = I(
  <path
    className="corpo"
    d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.2l2 2.5h8.8A1.5 1.5 0 0 1 21 9v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18z"
  />
);
const AlvoFeito = I(
  <>
    <circle className="corpo" cx="12" cy="12" r="8.5" />
    <path d="m8 12.2 2.8 2.8L16.5 9.3" />
  </>
);

// ---- social ----
const DuasPessoas = I(
  <>
    <circle className="corpo" cx="9" cy="8" r="3.2" />
    <path d="M3.5 20a5.5 5.5 0 0 1 11 0" />
    <path d="M16 5.4a3.2 3.2 0 0 1 0 5.2M17.5 15.2a5.5 5.5 0 0 1 3 4.8" />
  </>
);
const Rede = I(
  <>
    <circle className="corpo" cx="12" cy="4.8" r="2.3" />
    <circle cx="5" cy="18.5" r="2.3" />
    <circle cx="19" cy="18.5" r="2.3" />
    <path d="m10.6 6.9-4.3 9.5M13.4 6.9l4.3 9.5M7.3 18.5h9.4" />
  </>
);
const Entrada = I(
  <>
    <path className="corpo" d="M12 3v10" />
    <path d="m8 9.5 4 4 4-4" />
    <path d="M4 15.5v3A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5v-3" />
  </>
);

// ---- ritmo de leitura ----
const Broto = I(
  <>
    <path className="corpo" d="M12 21v-7" />
    <path d="M12 14C12 9.5 8.5 7 4.5 7c0 4.5 3 7 7.5 7z" />
    <path d="M12.6 12.5c0-3.6 2.8-5.6 6-5.6 0 3.6-2.4 5.6-6 5.6z" />
  </>
);
const Bussola = I(
  <>
    <circle className="corpo" cx="12" cy="12" r="8.5" />
    <path d="m15.5 8.5-2 5.2-5.2 2 2-5.2z" />
  </>
);
const Espiral = I(
  <>
    <path className="corpo" d="M7 4.5h11.5v15H7z" />
    <path d="M7 4.5a2.5 2.5 0 0 0-2.5 2.5c0 1.4 1.1 2.5 2.5 2.5h1.5" />
    <path d="M18.5 19.5a2.5 2.5 0 0 0 2.5-2.5c0-1.4-1.1-2.5-2.5-2.5H17" />
    <path d="M10 8.5h5.5M10 12h5.5" />
  </>
);
const Foguete = I(
  <>
    <path className="corpo" d="M12 2.5c3.2 2.4 5 6 5 9.8l-2.5 3h-5L7 12.3c0-3.8 1.8-7.4 5-9.8z" />
    <circle cx="12" cy="10" r="1.8" />
    <path d="M9.5 15.3 7 18.5l3-.4M14.5 15.3l2.5 3.2-3-.4M12 18v3.5" />
  </>
);
const Filme = I(
  <>
    <rect className="corpo" x="2.5" y="5" width="19" height="14" rx="2" />
    <path d="M7 5v14M17 5v14" />
    <path d="M2.5 12h4.5M17 12h4.5M2.5 8.5H7M17 8.5h4.5M2.5 15.5H7M17 15.5h4.5" />
  </>
);

// ---- curadoria ----
const Elo = I(
  <>
    <path d="M10 13.5a4 4 0 0 0 5.7.4l2.8-2.8a4 4 0 1 0-5.7-5.7L11.4 6.8" />
    <path d="M14 10.5a4 4 0 0 0-5.7-.4l-2.8 2.8a4 4 0 1 0 5.7 5.7l1.4-1.4" />
  </>
);
const Fita = I(
  <>
    <circle className="corpo" cx="12" cy="8.5" r="5.5" />
    <path d="m8.5 13.2-1.5 8 5-2.8 5 2.8-1.5-8" />
  </>
);
const Brilho = I(
  <>
    <path className="corpo" d="M11 3.5 12.7 8 17 9.7l-4.3 1.8L11 16l-1.7-4.5L5 9.7 9.3 8z" />
    <path d="M18 14.5l.9 2.3 2.3.9-2.3.9-.9 2.3-.9-2.3-2.3-.9 2.3-.9z" />
  </>
);
const Paleta = I(
  <>
    <path
      className="corpo"
      d="M12 3a9 9 0 0 0 0 18c1.2 0 1.8-.9 1.8-1.8 0-1.6 1.1-2.2 2.4-2.2H19A2.9 2.9 0 0 0 21 12 9 9 0 0 0 12 3z"
    />
    <path d="M7.5 10h.01M11 7h.01M15.5 8.5h.01M7 14.5h.01" />
  </>
);

// ---- comunidade ----
const Abraco = I(
  <>
    <circle className="corpo" cx="8" cy="7.5" r="2.8" />
    <circle cx="16" cy="7.5" r="2.8" />
    <path d="M3 19.5c0-2.8 2.2-5 5-5s5 2.2 5 5M11 19.5c0-2.8 2.2-5 5-5s5 2.2 5 5" />
  </>
);
const Arena = I(
  <>
    <path d="M2.5 20V9.5L12 5l9.5 4.5V20" />
    <path className="corpo" d="M7 20v-6h10v6z" />
    <path d="M2.5 14h4.5M17 14h4.5M2.5 20h19" />
  </>
);

// ---- tempo de casa ----
const Ampulheta = I(
  <>
    <path className="corpo" d="M6 2.5h12M6 21.5h12" />
    <path d="M7.5 2.5v3.2c0 2.4 4.5 4 4.5 6.3 0 2.3-4.5 3.9-4.5 6.3v3.2" />
    <path d="M16.5 2.5v3.2c0 2.4-4.5 4-4.5 6.3 0 2.3 4.5 3.9 4.5 6.3v3.2" />
  </>
);
const Bolo = I(
  <>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 10h18M8 2.5V6M16 2.5V6" />
    <path
      className="corpo"
      d="M12 18.5s-3.2-2-3.2-4.2a1.8 1.8 0 0 1 3.2-1 1.8 1.8 0 0 1 3.2 1c0 2.2-3.2 4.2-3.2 4.2z"
    />
  </>
);

// ---- exploradores do app ----
const Disquete = I(
  <>
    <path className="corpo" d="M4.5 3.5h12L20.5 7.5v13h-16z" />
    <path d="M8 3.5v5h7v-5" />
    <rect x="7.5" y="13" width="9" height="7.5" rx="1" />
  </>
);
const Projetor = I(
  <>
    <rect className="corpo" x="2.5" y="7" width="19" height="11" rx="2" />
    <path d="m10 10.5 5 2.5-5 2.5z" />
    <path d="M6.5 21h11" />
  </>
);
const Lua = I(<path className="corpo" d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.6 8.6 0 1 0 20 14.5z" />);

// ---------- o mapa ----------
// Chave é o nome da conquista, exatamente como está em lib/conquistas.js.
export const ICONES_CONQUISTA = {
  "Primeira página": LivroAberto,
  Colecionador: Pilha,
  Centenário: Medalha,
  Devorador: Chama,
  Lendário: Escudo,
  "Fim de jornada": Bandeirinhas,
  Maratonista: Trofeu,
  "Coração dividido": Estrela,
  Crítico: Alvo,
  "Obra-prima": Coroa,
  Velocista: Raio,
  Organizado: Etiqueta,

  Biblioteca: Templo,
  Imortal: Infinito,
  "Ponto final": BandeiraMastro,
  Apaixonado: Coracao,
  Escalada: Montanha,

  Multimídia: Camadas,
  "Sem preferência": ArcoIris,
  Cinéfilo: Claquete,
  "Rato de biblioteca": LivroFechado,

  "Estante ilustrada": Quadro,
  Anotador: Lapis,
  Arquivista: Pasta,
  "Meta batida": AlvoFeito,

  Sociável: DuasPessoas,
  "Rede formada": Rede,
  "Boa indicação": Entrada,

  "Fila cheia": Broto,
  Malabarista: Bussola,
  "Saga sem fim": Espiral,
  "Além do horizonte": Foguete,
  "Segunda temporada": Filme,

  "Tudo à mão": Elo,
  "Júri exigente": Fita,
  "Padrão ouro": Brilho,
  Taxonomista: Paleta,

  "Em boa companhia": Abraco,
  Comunidade: Arena,

  "Um mês de estante": Ampulheta,
  "Um ano juntos": Bolo,

  Precavido: Disquete,
  Retrospectiva: Projetor,
  Coruja: Lua,
};

// O cadeado das conquistas ainda trancadas. Mesmo traçado, para o estado
// vazio não parecer de outro conjunto.
export const IconTrancada = I(
  <>
    <rect className="corpo" x="4.5" y="10.5" width="15" height="10" rx="2" />
    <path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" />
  </>
);
