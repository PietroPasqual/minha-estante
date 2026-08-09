// ---------- Meta semanal ----------
// Guardada no próprio aparelho (não precisa de tabela no banco).
// A semana começa na segunda-feira.

import { segundaDaSemana } from "./datas";
import { escrever, escreverJson, ler, lerJson } from "./armazenamento";

const CHAVE_ALVO = "meta:alvo";
const CHAVE_PROGRESSO = "meta:progresso";

// Achava a segunda em horário LOCAL e formatava em UTC. Entre 21h e
// meia-noite (no Brasil) a chave mudava no meio da semana: a meta zerava
// na tela e o que fosse lido nesse intervalo era gravado numa chave que
// sumia na manhã seguinte. Ver lib/datas.js.
export const semanaAtual = () => segundaDaSemana();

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

export function registrarLeitura(qtd) {
  const { lidos, semana } = lerMeta();
  escreverJson(CHAVE_PROGRESSO, { semana, lidos: lidos + qtd });
  return lerMeta();
}
