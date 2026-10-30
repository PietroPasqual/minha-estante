import { indiceDaEstante } from "./vinculoCatalogo";

// ---------- o grupo como clube de leitura ----------
// Duas regras pequenas, fora da tela para poderem ser testadas.

// 1. Onde cada membro está na obra do clube. A obra é casada pela mesma
//    régua da estante do amigo (nome e tipo, ou vínculo do catálogo), e
//    não por id: `obras` é a cópia de cada pessoa, e o id da obra de um
//    membro não existe na estante dos outros.
export function progressoNoClube(clube, porPessoa, membros) {
  if (!clube || !clube.nome) return [];
  const alvo = { name: clube.nome, tipo: clube.tipo || "manga" };
  // Quem não veio na consulta pode ter fechado a estante OU só não ter
  // nenhuma obra daquele tipo — a resposta do banco é a mesma para os
  // dois, e a tela não inventa qual dos dois é: "ainda não acompanha".
  return (membros || []).map((uid) => ({
    uid,
    obra: indiceDaEstante((porPessoa && porPessoa[uid]) || []).obraDe(alvo),
  }));
}

// 2. O spoiler marcado. Quem escreve começa a mensagem com "[cap. 45]"
//    (ou "[ep. 3]", "[pág. 120]", ou só "[45]"), e ela fica coberta para
//    quem está ANTES disso na obra do clube. A marca é do autor, de
//    propósito: adivinhar spoiler pelo texto erraria para os dois lados.
const MARCA =
  /^\s*\[\s*(?:cap(?:[ií]tulo)?|ep(?:is[oó]dio)?|p[aá]g(?:ina)?)?\.?\s*(\d+(?:[.,]\d+)?)\s*\]/i;

export function capituloDoSpoiler(texto) {
  const m = MARCA.exec(String(texto || ""));
  return m ? Number(m[1].replace(",", ".")) : null;
}

// Cobre quando há marca e eu ainda não cheguei. Sem a obra na estante,
// "não cheguei" é o caso mais seguro: cobrir sempre que não sei.
export function cobrirSpoiler(texto, meuCapitulo) {
  const n = capituloDoSpoiler(texto);
  if (n === null) return false;
  return !(Number(meuCapitulo) >= n);
}
