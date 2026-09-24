// @ts-check
// ---------- Que anos a retrospectiva abre, e quando ----------
// Só a JANELA e as datas — nenhuma conta, nenhuma dependência.
//
// ---------- por que isto não mora no `retrospectiva.js` ----------
// Porque quem pergunta "que anos existem?" é a LOJA (`uiSlice`, para
// abrir o ano mais novo quando a URL não diz qual) e o botão do perfil.
// A loja está no pedaço de entrada do app, e o `retrospectiva.js`
// importa conquista, maratona, streak, releitura e nível: uma linha de
// `import` lá teria arrastado a conta inteira para o primeiro
// carregamento de quem só quer marcar um capítulo. Medido: 2,9 kB gzip
// no pacote de entrada, que é quase todo o espaço que sobra no teto do
// `orcamento.json`.
//
// O `retrospectiva.js` reexporta o que está aqui, então quem já
// importava de lá continua funcionando.

// ---------- a janela ----------
// De 1º de dezembro a 31 de janeiro a retrospectiva do ano "da vez"
// abre: em dezembro é a do ano corrente, em janeiro é a do ano que
// acabou. Fora disso, só o ano anterior — que fica acessível sempre,
// pelo perfil, o ano inteiro.
//
// Devolve os anos do mais novo para o mais velho, sem repetir: em
// janeiro "o ano da vez" e "o ano anterior" são o mesmo número.
/**
 * @param {Date} [hoje]
 * @returns {number[]}
 */
export function anosDisponiveis(hoje = new Date()) {
  const ano = hoje.getFullYear();
  const mes = hoje.getMonth();
  const daVez = mes === 11 ? ano : mes === 0 ? ano - 1 : null;
  const anos = [daVez, ano - 1].filter((a) => a !== null);
  return [...new Set(anos)].sort((a, b) => b - a);
}

/**
 * 1º de janeiro do ano, à meia-noite LOCAL, em ISO — para a consulta.
 * O ano é o do aparelho de quem leu; ver o cabeçalho do
 * `retrospectiva.js`.
 * @param {number} ano
 */
export function inicioDoAno(ano) {
  return new Date(ano, 0, 1, 0, 0, 0, 0).toISOString();
}

export const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

/**
 * "AAAA-MM-DD" → "4 de janeiro".
 * @param {string|null|undefined} dia
 */
export function diaPorExtenso(dia) {
  const [, m, d] = String(dia).split("-").map(Number);
  if (!m || !d) return String(dia);
  return `${d} de ${MESES[m - 1]}`;
}
