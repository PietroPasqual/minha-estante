// ---------- Meta semanal ----------
// A semana começa na segunda-feira, à 1h da manhã.
//
// ---------- o aparelho é CACHE, e não mais o dono ----------
// Isto aqui já disse "não precisa de tabela no banco". Precisava: a meta
// vivia só no `localStorage`, e o dono perdeu de três jeitos — trocando
// de aparelho (por definição), com o site reiniciado num navegador que
// não dá depósito (ver lib/armazenamento.js), e a cada perda de sessão,
// porque o `meta:` está entre as chaves apagadas no logout.
//
// Quem manda agora é a tabela `metas` (services/metaService.js). Estas
// funções continuam existindo, e continuam escrevendo no aparelho, por
// dois motivos: elas respondem NA HORA — a barra não pode esperar a
// rede para andar — e o app funciona offline, onde o banco não está.
// A costura entre os dois é o `sincronizarMeta` do estanteSlice.

import { segundaDaSemana } from "./datas";
import { escrever, escreverJson, ler, lerJson } from "./armazenamento";

const CHAVE_ALVO = "meta:alvo";
const CHAVE_PROGRESSO = "meta:progresso";

// ---------- a virada é 1h de segunda, e não meia-noite ----------
// Pedido do dono, e o motivo é o horário de quem lê: virar à meia-noite
// zera a meta NO MEIO da leitura de domingo à noite — a pessoa está
// lendo, o relógio passa das 23:59, e a barra volta a zero na cara dela.
//
// A conta é: recuar uma hora antes de perguntar que segunda é essa.
// Entre 00:00 e 00:59 de segunda o recuo cai em domingo, e a semana
// ainda é a que está acabando. Às 01:00 em ponto o recuo cai em segunda
// 00:00, e a semana vira.
//
// Um lugar só decide isto. O banco guarda a data que o app mandar e não
// recalcula nada — se os dois calculassem, um fuso de diferença faria a
// meta zerar duas vezes.
export const HORA_DA_VIRADA = 1;

export const semanaAtual = (quando = new Date()) =>
  segundaDaSemana(new Date(quando.getTime() - HORA_DA_VIRADA * 3600 * 1000));

// ---------- quanto tempo ainda resta na semana ----------
// A barra dizia só "12 / 30", e 12 de 30 significa coisas opostas na
// terça e no domingo. Este é o outro metade do número.
//
// A conta é feita com os componentes LOCAIS da data, e não com
// `new Date("2026-08-10")` — essa forma é lida como meia-noite em UTC, e
// é a mesma armadilha que o lib/datas.js registra ter feito a semana
// virar às 21h. `dia + 7` pode passar do fim do mês; o construtor do
// Date resolve isso sozinho.
export function diasParaVirar(quando = new Date()) {
  const [ano, mes, dia] = semanaAtual(quando).split("-").map(Number);
  const virada = new Date(ano, mes - 1, dia + 7, HORA_DA_VIRADA, 0, 0, 0);
  const horas = (virada.getTime() - quando.getTime()) / 3600000;
  // Arredonda para CIMA: às 20h de domingo ainda resta um dia de leitura,
  // e dizer "0 dias" para quem ainda pode ler seria mentira.
  //
  // Não tem piso em zero, e não é esquecimento: a virada é DERIVADA do
  // próprio `quando`, então ela está sempre à frente dele. Um
  // `Math.max(0, …)` aqui seria uma guarda que nenhuma entrada aciona —
  // o teste de mutação confirmou que apagá-la não quebrava nada.
  return Math.ceil(horas / 24);
}

export function lerMeta() {
  const alvo = parseInt(ler(CHAVE_ALVO) || "30", 10);
  const semana = semanaAtual();
  const dados = lerJson(CHAVE_PROGRESSO, {});
  const lidos = dados.semana === semana ? dados.lidos || 0 : 0; // zera sozinho na semana nova
  return { alvo, lidos, semana };
}

export function definirAlvo(n) {
  escrever(CHAVE_ALVO, n);
}

// Grava o par inteiro de uma vez — usado quando a meta chega do banco e
// o aparelho precisa passar a concordar com ela.
export function gravarMeta({ alvo, semana, lidos }) {
  if (alvo != null) escrever(CHAVE_ALVO, alvo);
  escreverJson(CHAVE_PROGRESSO, { semana: semana || semanaAtual(), lidos: lidos || 0 });
  return lerMeta();
}

export function registrarLeitura(qtd) {
  const { lidos, semana } = lerMeta();
  // Piso em zero: a devolução do `ajustarLeitura` nunca pode deixar a
  // barra da semana negativa, nem que o registro por obra e o progresso
  // discordem (aparelhos diferentes, semana virando no meio).
  escreverJson(CHAVE_PROGRESSO, { semana, lidos: Math.max(0, lidos + qtd) });
  return lerMeta();
}

// ---------- "coloca e tira, e o contador semanal contabiliza" ----------
// Relato do dono, e era isso mesmo: o `+` somava na meta e o `−` não
// devolvia nada. Colocar e tirar um capítulo deixava +1 na barra da
// semana para sempre, e quem fica ajustando o número inflava a meta sem
// ter lido nada.
//
// A primeira tentativa amarrou a devolução à leva de cliques (o grupo de
// 450ms que evita dez gravações). Ela funcionava clicando rápido e
// falhava do jeito que a pessoa realmente faz: clicar, olhar, e desfazer
// um segundo depois — aí já são duas levas, e a segunda não sabia o que
// a primeira contou. Medido no navegador, foi assim que o defeito
// sobreviveu ao primeiro conserto.
//
// A conta certa não depende de tempo nenhum: a meta guarda QUANTO CADA
// OBRA já contribuiu nesta semana. Subir soma; descer devolve — no
// máximo o que aquela obra pôs. É o que faz:
//
//   +1 e −1, com o intervalo que for   -> zero, sempre
//   li 10 na segunda, volto 3 hoje     -> 7 (a volta desconta o avanço)
//   nunca li isto e aperto −           -> nada muda: ela nunca contou
//
// O registro por obra zera junto com a semana, pela mesma chave que o
// `lerMeta` usa — sem isso, uma devolução em outubro poderia descontar
// de um avanço de setembro.
const CHAVE_CREDITO = "meta:credito";

const creditos = () => {
  const guardado = lerJson(CHAVE_CREDITO, {});
  return guardado.semana === semanaAtual() ? guardado.porObra || {} : {};
};

/**
 * Ajusta a meta da semana pelo movimento do capítulo de UMA obra.
 * @param {string} obraId
 * @param {number} delta quanto o capítulo andou (pode ser negativo)
 * @returns {{alvo:number, lidos:number, semana:string}} a meta já gravada
 */
export function ajustarLeitura(obraId, delta) {
  const passo = Number(delta) || 0;
  const porObra = creditos();
  const jaContou = porObra[obraId] || 0;
  // Só desce o que subiu: a devolução é limitada ao que ESTA obra
  // colocou na semana.
  const aplica = passo > 0 ? passo : -Math.min(jaContou, -passo);
  if (!aplica) return lerMeta();
  porObra[obraId] = jaContou + aplica;
  if (!porObra[obraId]) delete porObra[obraId];
  escreverJson(CHAVE_CREDITO, { semana: semanaAtual(), porObra });
  return registrarLeitura(aplica);
}
