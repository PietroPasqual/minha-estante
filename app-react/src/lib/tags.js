// @ts-check
import { chaveDeGenero } from "./generos";

// ---------- "Drama", "drama" e "DRAMA" são a mesma tag ----------
// Tag é texto livre, e chega por três portas: digitada no formulário,
// aceita da sugestão do catálogo ("Drama", com maiúscula) e trazida pela
// importação do AniList/MyAnimeList (com maiúscula também). O filtro já
// casava as grafias — o `filtros.js` compara em minúsculas —, mas a LISTA
// de filtros montava um chip por grafia: numa estante importada a mesma
// tag aparecia duas, três vezes, e o painel virava uma parede.
//
// Este arquivo é a porta única da pergunta "estas duas tags são a
// mesma?". Não separam maiúscula/minúscula, espaço nas pontas nem acento:
// "Ação", "ação" e "acao" são uma tag só. O filtro (lib/filtros.js) e a
// lista de chips comparam pela MESMA chave — juntar na lista o que o
// filtro separa faria o chip dizer uma coisa e a estante mostrar outra.
//
// E a chave é a do lib/generos.js, não uma parecida. A estatística de
// gêneros já tratava "Ação" e "acao" como o mesmo gênero; com uma régua
// própria aqui, o gráfico juntaria o que o filtro separa no dia em que só
// uma das duas ganhasse um tratamento novo — o estado de que o próprio
// lib/generos.js saiu.
//
// ---------- o que NÃO passa por aqui, de propósito ----------
// O `numTags` das conquistas (lib/conquistas.js) continua contando a
// grafia crua. Unificar lá faria "Use 15 tags diferentes" trancar de
// volta para quem já abriu, e a regra de lá é que conquista aberta não
// fecha. Pelo mesmo motivo nada aqui REESCREVE tag já gravada: muda a
// tela, e muda a tag NOVA, que entra na grafia que a estante já usa.

/** @param {unknown} tag */
export const chaveTag = (tag) => chaveDeGenero(tag);

/**
 * @param {unknown} a
 * @param {unknown} b
 */
export const mesmaTag = (a, b) => chaveTag(a) === chaveTag(b);

/**
 * A tag está na lista, em qualquer grafia?
 * @param {readonly string[] | null | undefined} lista
 * @param {string} tag
 */
export const temTag = (lista, tag) => (lista || []).some((t) => mesmaTag(t, tag));

/**
 * Sem repetir: de "Drama" e "drama", fica a que aparece primeiro.
 * @param {readonly string[] | null | undefined} tags
 * @returns {string[]}
 */
export function semRepetir(tags) {
  const vistas = new Set();
  /** @type {string[]} */
  const saida = [];
  for (const t of tags || []) {
    const k = chaveTag(t);
    if (!k || vistas.has(k)) continue;
    vistas.add(k);
    saida.push(t);
  }
  return saida;
}

/**
 * Liga ou desliga uma tag nos filtros ativos. Desligar pega qualquer
 * grafia: a tag ligada pelo chip do card ("Drama") desliga pelo chip do
 * painel ("drama"), e ligar duas vezes não vira dois filtros.
 * @param {readonly string[]} ativas
 * @param {string} tag
 * @returns {string[]}
 */
export const alternarTagNaLista = (ativas, tag) =>
  temTag(ativas, tag) ? ativas.filter((t) => !mesmaTag(t, tag)) : [...ativas, tag];

/**
 * Uma entrada por TAG, e não por grafia. Recebe as tags de cada obra (uma
 * lista por obra) e devolve, na ordem em que cada tag apareceu primeiro:
 * `n`, em quantas obras ela está; `tag`, a grafia que a maioria dessas
 * obras usa — 40 com "Drama" e 2 com "drama" dão um chip "Drama". No
 * empate ganha a grafia com acento ("ação", e não "acao": o acento é
 * quase sempre o que faltou digitar, não o que sobrou), e depois a
 * primeira em ordem alfabética, para o chip não trocar de grafia de uma
 * carga para outra.
 * @param {Iterable<readonly string[] | null | undefined>} listas
 * @returns {{ tag: string, n: number }[]}
 */
export function agruparTags(listas) {
  /** @type {Map<string, { n: number, grafias: Map<string, number> }>} */
  const grupos = new Map();
  for (const lista of listas) {
    for (const t of semRepetir(lista)) {
      const k = chaveTag(t);
      let grupo = grupos.get(k);
      if (!grupo) {
        grupo = { n: 0, grafias: new Map() };
        grupos.set(k, grupo);
      }
      grupo.n++;
      grupo.grafias.set(t, (grupo.grafias.get(t) || 0) + 1);
    }
  }
  return [...grupos.values()].map(({ n, grafias }) => ({ tag: maisUsada(grafias), n }));
}

/** @param {string} s */
const acentos = (s) => (s.normalize("NFD").match(/[\u0300-\u036f]/g) || []).length;

/**
 * @param {string} a
 * @param {string} b
 */
const antesNoEmpate = (a, b) => acentos(b) - acentos(a) || a.localeCompare(b);

/** @param {Map<string, number>} grafias */
function maisUsada(grafias) {
  let melhor = "";
  let vezes = 0;
  for (const [grafia, n] of grafias) {
    if (n > vezes || (n === vezes && antesNoEmpate(grafia, melhor) < 0)) {
      melhor = grafia;
      vezes = n;
    }
  }
  return melhor;
}

// ---------- a tag nova entra na grafia que a estante já usa ----------
// Juntar só na tela resolveria o painel e deixaria o banco crescendo
// torto: cada "Drama" aceito da sugestão ao lado de trinta "drama"
// digitados é mais uma grafia esperando a próxima tela que esquecer de
// agrupar. Quem grava tag nova passa por aqui.

/**
 * Devolve a troca: a tag que a estante já tem sai na grafia de lá; a que
 * ela não tem sai como veio.
 * @param {readonly ({ tags?: readonly string[] | null } | null | undefined)[] | null | undefined} obras
 * @returns {(tag: string) => string}
 */
export function grafiaDaEstante(obras) {
  /** @type {Map<string, string>} */
  const grafia = new Map();
  for (const { tag } of agruparTags((obras || []).map((o) => o?.tags))) {
    grafia.set(chaveTag(tag), tag);
  }
  return (tag) => grafia.get(chaveTag(tag)) ?? tag;
}

/**
 * As tags que vão para o banco quando a obra é salva no formulário. O
 * que ela JÁ TINHA, na grafia exata, fica como está (ver o cabeçalho). O
 * que é novo entra na grafia da estante, e fica de fora se a obra já tem
 * a mesma tag escrita de outro jeito.
 * @param {readonly string[]} antes  as tags gravadas da obra ([] na obra nova)
 * @param {readonly string[]} digitadas  as do campo, na ordem
 * @param {(tag: string) => string} grafia  de `grafiaDaEstante`
 * @returns {string[]}
 */
export function tagsParaGravar(antes, digitadas, grafia) {
  const gravadas = new Set(antes);
  const mantidas = digitadas.filter((t) => gravadas.has(t));
  /** @type {string[]} */
  const saida = [];
  for (const t of digitadas) {
    if (gravadas.has(t)) {
      if (!saida.includes(t)) saida.push(t);
      continue;
    }
    const nova = grafia(t);
    if (!chaveTag(nova) || temTag(mantidas, nova) || temTag(saida, nova)) continue;
    saida.push(nova);
  }
  return saida;
}
