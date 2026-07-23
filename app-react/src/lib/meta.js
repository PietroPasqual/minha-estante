// ---------- Meta semanal ----------
// Guardada no próprio aparelho (não precisa de tabela no banco).
// A semana começa na segunda-feira.

const CHAVE_ALVO = "meta:alvo";
const CHAVE_PROGRESSO = "meta:progresso";

export function semanaAtual() {
  const d = new Date();
  const dia = (d.getDay() + 6) % 7;   // 0 = segunda
  d.setDate(d.getDate() - dia);
  return d.toISOString().slice(0, 10);
}

export function lerMeta() {
  const alvo = parseInt(localStorage.getItem(CHAVE_ALVO) || "30", 10);
  const semana = semanaAtual();
  let dados = {};
  try { dados = JSON.parse(localStorage.getItem(CHAVE_PROGRESSO) || "{}"); } catch (e) {}
  const lidos = dados.semana === semana ? (dados.lidos || 0) : 0;   // zera sozinho na semana nova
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
