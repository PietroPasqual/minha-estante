// @ts-check
// ---------- O nível do leitor ----------
// Um número que resume quanto a pessoa já leu/assistiu, e uma barra que
// mostra quanto falta para o próximo.
//
// ---------- por que não é só "total de capítulos" ----------
// Porque o app guarda seis mídias que se contam em quatro unidades
// diferentes, e somá-las cruas mente feio: um livro de 300 páginas
// valeria 300, e um mangá de 300 capítulos — que é uma obra inteira,
// lida ao longo de meses — valeria o mesmo 300. A conversão existe para
// que a mesma hora de leitura valha o mesmo XP, venha ela de que mídia
// vier.
//
// ---------- este arquivo é um GÊMEO, como o maratona.js ----------
// Os totais oficiais são os da `estatisticas_publicas` (supabase/
// perfil-fase-2-nivel.sql): é ela que responde para quem visita e é ela
// que enxerga o histórico INTEIRO. O app só guarda os últimos seis meses
// (`leiturasRecentes`), então `totaisPorUnidade` aqui NÃO substitui
// aquela — ela existe para o dia em que a função ainda não está no banco
// e para o teste de paridade poder comparar as duas contas nos mesmos
// dados.
//
// As regras que os dois lados têm de cumprir igual:
//
//   1. soma `delta`, e não conta linhas — marcar "li até o 12" de uma
//      vez é UMA linha com delta 5;
//   2. o balde sai do `tipo` da OBRA, escrito por extenso dos dois
//      lados. Com `not in (...)` um tipo novo entraria num balde sem
//      ninguém decidir, e em SQL `null not in (...)` é nulo, não
//      verdadeiro;
//   3. leitura sem obra (`obra_id` nulo, dado antigo) e obra de tipo
//      desconhecido ficam de FORA dos quatro totais. Elas contam na
//      maratona, que não pergunta o tipo, mas não aqui — que é
//      justamente uma pergunta sobre tipo;
//   4. `delta` que não é número finito é ignorado, e `delta` negativo
//      SUBTRAI (ver `xpDe`).

import { TIPOS } from "./helpers";

// ---------- os quatro baldes ----------
// Saem do `TIPOS` do helpers.js, que é a única tabela do app que sabe
// que mangá se conta em capítulo e filme em minuto. Derivados, e não
// escritos à mão: uma sétima mídia entraria aqui sozinha, e uma lista
// copiada divergiria na primeira distração.
//
// O `unidade` é a chave porque é ela que o `TIPOS` usa para separar —
// `serie`, `dorama` e `anime` compartilham "ep.", que é exatamente o
// agrupamento que se quer.
/** @type {Record<string, "capitulos"|"episodios"|"paginas"|"minutos">} */
const BALDE_DA_UNIDADE = {
  "cap.": "capitulos",
  "ep.": "episodios",
  "pág.": "paginas",
  min: "minutos",
};

/** @type {Record<string, "capitulos"|"episodios"|"paginas"|"minutos">} */
export const BALDE_DO_TIPO = Object.fromEntries(
  Object.entries(TIPOS).flatMap(([tipo, t]) => {
    const balde = BALDE_DA_UNIDADE[t.unidade];
    return balde ? [[tipo, balde]] : [];
  })
);

// ---------- quanto vale cada unidade, e por quê ----------
// A régua é o TEMPO, porque é a única coisa que as quatro unidades têm
// em comum. O capítulo de mangá é o 1 de referência: ~10 minutos.
//
// Os números são redondos de propósito. Eles não são uma medição — são
// uma escolha defensável, e precisam caber na cabeça de quem lê a barra.
// Uma constante como 2,37 daria uma precisão que o dado não tem.

/** O capítulo de mangá é a unidade de conta. ~10 min de leitura. */
export const XP_POR_CAPITULO = 1;

/**
 * Um episódio (~24 min) vale dois capítulos. `k` da fórmula.
 */
export const XP_POR_EPISODIO = 2;

/**
 * Vinte páginas de livro valem um capítulo. `p` da fórmula.
 *
 * Um capítulo de mangá tem ~18 páginas, mas página de mangá é imagem e
 * página de livro é texto — o que empata as duas é o relógio, não a
 * contagem. Vinte páginas de texto corrido dão os mesmos ~10 minutos.
 */
export const PAGINAS_POR_XP = 20;

/**
 * Doze minutos de filme valem um capítulo. `m` da fórmula.
 *
 * Sai de `XP_POR_EPISODIO`, e não de uma segunda opinião: se um episódio
 * de 24 minutos vale 2, o minuto vale 1/12. Escrever 10 ou 15 aqui faria
 * o app dizer que meia hora de série e meia hora de filme rendem
 * diferente.
 */
export const MINUTOS_POR_XP = 12;

// ---------- a curva ----------
// `xpParaNivel(n) = BASE × (n − 1) ^ EXPOENTE`, arredondado.
//
// `n − 1` porque todo mundo começa no nível 1 com zero XP: sem o menos
// um, o nível 1 já custaria BASE e ninguém nasceria nele.
//
// O expoente 1,5 é o que faz a curva subir mais rápido que o esforço:
// sem ele (expoente 1) cada nível custaria o mesmo e o número viraria
// "capítulos ÷ 25"; com ele, os primeiros vêm depressa e os últimos
// pesam — que é o que faz o número significar alguma coisa quando está
// alto.
//
// O que a escolha produz, em capítulos de mangá:
//
//   | nível |     XP | quem chega lá |
//   |-------|--------|---------------|
//   |     2 |     25 | a primeira semana |
//   |     5 |    200 | um mês de leitura |
//   |    10 |    675 | um ano tranquilo |
//   |    20 |  2.070 | quem lê muito, há anos |
//   |    35 |  5.000 | acervo de anos |
//   |    50 |  8.575 | biblioteca inteira |
//   |   100 | 24.626 | não é para ser alcançado |
//
// BASE 25 e não 50: o primeiro nível tem de chegar antes de a pessoa
// desistir de olhar.

/** O XP do primeiro nível. Ver a tabela acima. */
export const BASE = 25;

/** O expoente da curva. Ver a tabela acima. */
export const EXPOENTE = 1.5;

/**
 * Teto de nível. Existe por uma razão só: `nivelDe` procura o nível por
 * laço, e um XP absurdo (dado corrompido, `delta` gigante) travaria a
 * tela em vez de mostrar um número esquisito.
 *
 * 999 é folgado o bastante para nunca ser alcançado por leitura de
 * verdade — precisaria de 788.199 capítulos de mangá, uns quatro mil
 * anos no ritmo de quem lê um por dia.
 */
export const NIVEL_MAXIMO = 999;

/**
 * O XP acumulado necessário para ESTAR no nível `n`.
 *
 * @param {number} n
 * @returns {number}
 */
export function xpParaNivel(n) {
  if (!Number.isFinite(n) || n <= 1) return 0;
  return Math.round(BASE * Math.pow(n - 1, EXPOENTE));
}

/**
 * @typedef {object} Totais
 * @property {number} [capitulos]
 * @property {number} [episodios]
 * @property {number} [paginas]
 * @property {number} [minutos]
 */

/**
 * O XP de um conjunto de totais.
 *
 * ---------- por que o resultado pode ser fracionário aqui ----------
 * Ele não é arredondado dentro da soma de propósito: arredondar página a
 * página faria 19 páginas valerem 1 XP e 21 valerem 1 também. O
 * arredondamento acontece UMA vez, no fim.
 *
 * ---------- e por que `delta` negativo não é tratado aqui ----------
 * Porque ele já chegou somado. Uma correção de leitura ("eu tinha
 * marcado até o 12, era até o 8") entra como `delta` negativo e derruba
 * o total daquele balde — que é o certo: o XP tem de descer junto. O que
 * NÃO pode é o total virar negativo e o nível ficar abaixo de 1, e disso
 * cuida o `Math.max(0, …)`.
 *
 * @param {Totais|null|undefined} totais
 * @returns {number} XP, inteiro e nunca negativo
 */
export function xpDe(totais) {
  /** @param {unknown} x */
  const n = (x) => {
    const v = Number(x);
    return Number.isFinite(v) ? v : 0;
  };
  const t = totais || {};
  const bruto =
    n(t.capitulos) * XP_POR_CAPITULO +
    n(t.episodios) * XP_POR_EPISODIO +
    n(t.paginas) / PAGINAS_POR_XP +
    n(t.minutos) / MINUTOS_POR_XP;
  return Math.max(0, Math.round(bruto));
}

/**
 * @typedef {object} Nivel
 * @property {number} nivel     em que nível a pessoa está (1 ou mais)
 * @property {number} xp        o XP total, como `xpDe` devolveu
 * @property {number} xpAtual   quanto já andou DENTRO do nível atual
 * @property {number} xpProximo quanto o nível atual custa, do começo ao fim
 * @property {number} progresso 0 a 100, já arredondado
 */

/**
 * Em que nível esse XP põe a pessoa, e quanto falta para o próximo.
 *
 * ---------- `xpAtual` e `xpProximo` são do NÍVEL, não do total ----------
 * A barra mostra a viagem entre dois níveis, e não a viagem desde o
 * zero: quem está no nível 10 com 700 XP vê "25 de 146", e não "700 de
 * 821". A segunda leitura faria a barra parecer quase cheia para sempre.
 *
 * @param {number} xp
 * @returns {Nivel}
 */
export function nivelDe(xp) {
  const total = Number.isFinite(Number(xp)) ? Math.max(0, Math.round(Number(xp))) : 0;

  // Laço, e não a inversa da curva: `(xp / BASE) ^ (1/1,5) + 1` erra a
  // fronteira por causa do arredondamento de `xpParaNivel`, e erra
  // justamente EM CIMA da fronteira — que é onde alguém repara.
  let nivel = 1;
  while (nivel < NIVEL_MAXIMO && total >= xpParaNivel(nivel + 1)) nivel++;

  const piso = xpParaNivel(nivel);
  const teto = xpParaNivel(nivel + 1);
  const largura = teto - piso;

  // No teto a barra fica cheia e para de dividir: `largura` é zero lá, e
  // dividir por ela daria `NaN` na largura do CSS.
  if (nivel >= NIVEL_MAXIMO || largura <= 0) {
    return { nivel, xp: total, xpAtual: 0, xpProximo: 0, progresso: 100 };
  }

  const andado = total - piso;
  return {
    nivel,
    xp: total,
    xpAtual: andado,
    xpProximo: largura,
    progresso: Math.max(0, Math.min(100, Math.round((andado / largura) * 100))),
  };
}

/**
 * O caminho curto: totais → nível.
 *
 * @param {Totais|null|undefined} totais
 * @returns {Nivel}
 */
export const nivelDosTotais = (totais) => nivelDe(xpDe(totais));

/**
 * Os quatro totais, contados a partir das leituras. O GÊMEO do bloco
 * `totais` da `estatisticas_publicas` — ver o cabeçalho.
 *
 * @param {any[]|null|undefined} leituras  linhas com `delta` e `obra_id`
 * @param {any[]|null|undefined} obras
 * @returns {Required<Totais>}
 */
export function totaisPorUnidade(leituras, obras) {
  /** @type {Required<Totais>} */
  const totais = { capitulos: 0, episodios: 0, paginas: 0, minutos: 0 };
  const tipoDaObra = new Map((obras || []).map((o) => [o && o.id, o && o.tipo]));

  for (const l of leituras || []) {
    const delta = Number(l && l.delta);
    if (!Number.isFinite(delta)) continue;
    // Regra 3: sem obra, ou de tipo que não está na tabela, fica de fora.
    const balde = BALDE_DO_TIPO[tipoDaObra.get(l && l.obra_id)];
    if (!balde) continue;
    totais[balde] += delta;
  }
  return totais;
}
