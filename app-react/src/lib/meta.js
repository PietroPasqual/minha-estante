// ---------- Meta semanal ----------
// Guardada no próprio aparelho (não precisa de tabela no banco).
// A semana começa na segunda-feira.

import { segundaDaSemana } from "./datas";

const CHAVE_ALVO = "meta:alvo";
const CHAVE_PROGRESSO = "meta:progresso";

// Achava a segunda em horário LOCAL e formatava em UTC. Entre 21h e
// meia-noite (no Brasil) a chave mudava no meio da semana: a meta zerava
// na tela e o que fosse lido nesse intervalo era gravado numa chave que
// sumia na manhã seguinte. Ver lib/datas.js.
export const semanaAtual = () => segundaDaSemana();

export function lerMeta() {
  const alvo = parseInt(localStorage.getItem(CHAVE_ALVO) || "30", 10);
  const semana = semanaAtual();
  let dados = {};
  try {
    dados = JSON.parse(localStorage.getItem(CHAVE_PROGRESSO) || "{}");
  } catch (e) {}
  const lidos = dados.semana === semana ? dados.lidos || 0 : 0; // zera sozinho na semana nova
  return { alvo, lidos, semana };
}

export function definirAlvo(n) {
  localStorage.setItem(CHAVE_ALVO, String(n));
}

export function registrarLeitura(qtd) {
  const { lidos, semana } = lerMeta();
  localStorage.setItem(CHAVE_PROGRESSO, JSON.stringify({ semana, lidos: lidos + qtd }));
  return lerMeta();
}
