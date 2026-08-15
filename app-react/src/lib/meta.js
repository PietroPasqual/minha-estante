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
  escreverJson(CHAVE_PROGRESSO, { semana, lidos: lidos + qtd });
  return lerMeta();
}
