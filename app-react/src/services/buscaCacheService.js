// @ts-check
import { chaveDeBusca, valeCachear, venceu, podar } from "../lib/buscaCache";
import {
  escreverJson as escreverGuardado,
  lerJson as lerGuardado,
  remover,
} from "../lib/armazenamento";

// ---------- Camada de serviço: o cache das buscas ----------
// Fica POR FORA do capitulosService, e essa é a única coisa que importa
// saber sobre ele: acha, devolve; não acha, deixa a busca de sempre
// acontecer inteira — com os três proxies de CORS, a Edge Function e o
// `criarPorteiro` que segura os 429. Nada disso é reimplementado aqui,
// e nenhum caminho de rede passa por este arquivo.
//
// ---------- por que localStorage, e não IndexedDB ----------
// O app já guarda a estante, o histórico e o social em localStorage
// (lib/cache.js). IndexedDB seria uma segunda camada de armazenamento
// para o mesmo trabalho, e a razão que justificaria a troca — volume —
// não se aplica: são algumas dezenas de resultados de busca, não um
// acervo.
//
// ---------- e por que o prefixo é `cache:` ----------
// Não é enfeite: o `limparCache` do lib/cache.js varre TUDO que começa
// com `cache:`, e é ele que roda na saída da conta. Sem o prefixo, o que
// a pessoa procurou ficaria no aparelho depois de ela sair — e o termo
// procurado é dela, mesmo que o resultado seja público.

const CHAVE = "cache:buscas";

function ler() {
  const m = lerGuardado(CHAVE, null);
  return m && typeof m === "object" && !Array.isArray(m) ? m : {};
}

/** @param {Record<string, any>} mapa */
function gravar(mapa) {
  // Sem espaço. Não chama `limparCache()` de propósito: aquilo apaga a
  // estante guardada e o histórico junto, e perder o cache da estante por
  // causa de uma busca é trocar uma tela instantânea por um resultado de
  // busca. Desiste desta gravação e segue — daí ignorar o retorno.
  escreverGuardado(CHAVE, mapa);
}

// ---------- só resultado CHEIO entra ----------
// A primeira versão guardava qualquer resposta, inclusive a vazia. Era
// um defeito sério, e os testes do capitulosService o mostraram na
// primeira execução: `buscarCapitulos` devolve `null` quando não acha —
// mas devolve `null` quando a REDE FALHA também, e o mesmo vale para o
// `[]` das sugestões, que sai tanto de "não existe" quanto do `catch`.
//
// Guardar isso significa gravar uma falha de rede por 24 horas: você
// procura sem sinal, recebe "não achei", e continua recebendo depois de
// a conexão voltar.
//
// Não dá para distinguir os dois casos daqui — as funções de busca já
// engolem o erro de propósito, para não estourar no formulário. Então a
// regra é a que não depende dessa distinção: vazio nunca entra. O custo
// é repetir a busca de um termo que realmente não existe; o custo do
// contrário é o app mentir por um dia.
/** @param {unknown} dados */
const temResultado = (dados) => {
  if (dados === undefined || dados === null) return false;
  if (Array.isArray(dados)) return dados.length > 0;
  return true;
};

// ---------- Ler ----------
// Devolve `undefined` quando não há nada aproveitável. Como só entra
// resultado cheio, `undefined` aqui quer dizer sempre a mesma coisa:
// "não sei, vá perguntar".
/**
 * @param {string} nome
 * @param {string} tipo
 * @param {string|number} [limite] discriminante da chave, não só um número:
 *   o `buscarCapitulos` passa `"capa"` para separar a busca que exige capa
 * @returns {any}
 */
export function lerBusca(nome, tipo, limite) {
  const chave = chaveDeBusca(nome, tipo, limite);
  if (!chave) return undefined;

  const entrada = ler()[chave];
  if (!entrada || venceu(entrada)) return undefined;
  return entrada.dados;
}

// ---------- Guardar ----------
// Busca curta demais não entra (ver MINIMO), e resultado vazio tampouco
// — ver o bloco acima, que é a parte que importa deste arquivo.
/**
 * @param {string} nome
 * @param {string} tipo
 * @param {string|number|undefined} limite ver o `lerBusca`
 * @param {unknown} dados
 */
export function guardarBusca(nome, tipo, limite, dados) {
  const chave = chaveDeBusca(nome, tipo, limite);
  if (!chave || !valeCachear(nome) || !temResultado(dados)) return;

  const mapa = ler();
  mapa[chave] = { em: Date.now(), dados };
  // A poda acontece na ESCRITA, não num temporizador: é o único momento
  // em que o mapa cresce, e um cache que precisa de rotina de limpeza
  // rodando sozinha é uma peça a mais para dar errado.
  podar(mapa).forEach((k) => delete mapa[k]);
  gravar(mapa);
}

// Esvazia só o cache de busca. Existe para o "conferir novidades" e o
// formulário poderem forçar dado fresco sem derrubar o resto.
export function limparBuscas() {
  remover(CHAVE);
}

// ---------- A porta única ----------
// Recebe a função que vai à rede e só a chama quando precisa. Fica assim
// para o capitulosService não ganhar dois caminhos (com e sem cache) em
// cada uma das suas funções de busca — era isso, ou repetir
// ler/guardar em volta de cada chamada, e o próximo lugar que buscasse
// esqueceria de um dos dois.
/**
 * @template T
 * @param {string} nome
 * @param {string} tipo
 * @param {string|number|undefined} limite ver o `lerBusca`
 * @param {() => Promise<T>} buscar
 * @returns {Promise<T>}
 */
export async function comCache(nome, tipo, limite, buscar) {
  const guardado = lerBusca(nome, tipo, limite);
  if (guardado !== undefined) return guardado;

  const fresco = await buscar();
  guardarBusca(nome, tipo, limite, fresco);
  return fresco;
}
