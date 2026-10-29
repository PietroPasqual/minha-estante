import { TIPOS } from "./helpers";

// ---------- a recomendação no chat: escrita e lida pelo mesmo arquivo ----------
// Recomendar mandava um texto ("📚 Recomendo: Berserk (dei 10/10)") e
// quem recebia lia só isso: para guardar a obra, tinha de ir procurá-la.
// Agora o texto carrega também o TIPO, um recado opcional, e a conversa
// reconhece o formato e desenha um cartão com "＋ Fila".
//
// O formato continua sendo texto puro, de propósito: mensagem antiga
// (sem tipo) e app antigo (que só sabe mostrar texto) continuam lendo
// tudo. Quem escreve e quem lê moram aqui, juntos, para não divergirem.
export const TETO_DO_RECADO = 300;
const PREFIXO = "📚 Recomendo: ";

export function textoDaRecomendacao(obra, recado = "") {
  const tipo = TIPOS[obra.tipo] ? ` · ${TIPOS[obra.tipo].label}` : "";
  const nota = obra.rating ? ` (dei ${obra.rating}/10)` : "";
  const extra = String(recado || "")
    .trim()
    .slice(0, TETO_DO_RECADO);
  return (
    `${PREFIXO}${obra.name}${tipo}${nota}` +
    (obra.link ? `\n${obra.link}` : "") +
    (extra ? `\n💬 ${extra}` : "")
  );
}

const LABEL_PARA_TIPO = Object.fromEntries(Object.entries(TIPOS).map(([k, t]) => [t.label, k]));

// `null` quando a mensagem não é uma recomendação.
export function lerRecomendacao(texto) {
  const s = String(texto || "");
  if (!s.startsWith(PREFIXO)) return null;
  const [primeira, ...resto] = s.split("\n");
  let cabeca = primeira.slice(PREFIXO.length);
  const nota = /\s\(dei ([\d.,]+)\/10\)$/.exec(cabeca);
  if (nota) cabeca = cabeca.slice(0, nota.index);
  let tipo = null;
  const i = cabeca.lastIndexOf(" · ");
  if (i > 0 && LABEL_PARA_TIPO[cabeca.slice(i + 3)]) {
    tipo = LABEL_PARA_TIPO[cabeca.slice(i + 3)];
    cabeca = cabeca.slice(0, i);
  }
  const link = resto.find((l) => /^https?:\/\//.test(l)) || null;
  const recado = (resto.find((l) => l.startsWith("💬 ")) || "").slice(3) || null;
  return {
    name: cabeca.trim(),
    tipo,
    nota: nota ? Number(nota[1].replace(",", ".")) : null,
    link,
    recado,
  };
}
