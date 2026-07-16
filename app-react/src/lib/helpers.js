// ---------- Constantes ----------

export const STATUS = {
  lendo: { label: "Lendo" },
  comecar: { label: "Começar" },
  finalizado: { label: "Finalizado" },
};

// Tipos de mídia — cada um adapta o vocabulário (capítulo/episódio/página).
export const TIPOS = {
  manga:  { label: "Mangá/Manhwa", emoji: "📚", unidade: "cap.", unidadeLonga: "Capítulo", temporadas: false, verbo: "Lendo" },
  serie:  { label: "Série/TV",     emoji: "📺", unidade: "ep.",  unidadeLonga: "Episódio", temporadas: true,  verbo: "Vendo" },
  dorama: { label: "Dorama",       emoji: "🎭", unidade: "ep.",  unidadeLonga: "Episódio", temporadas: true,  verbo: "Vendo" },
  anime:  { label: "Anime",        emoji: "🌸", unidade: "ep.",  unidadeLonga: "Episódio", temporadas: true,  verbo: "Vendo" },
  filme:  { label: "Filme",        emoji: "🎬", unidade: "min",  unidadeLonga: "Minuto", temporadas: false, verbo: "Vendo", minutos: true },
  livro:  { label: "Livro",        emoji: "📖", unidade: "cap.", unidadeLonga: "Capítulo", temporadas: false, verbo: "Lendo" },
};

export const TABS = [
  { id: "todos", label: "Todos", group: "lib" },
  { id: "lendo", label: "Lendo", group: "lib" },
  { id: "comecar", label: "Começar", group: "lib" },
  { id: "finalizado", label: "Finalizados", group: "lib" },
  { id: "favoritos", label: "★ Favoritos", group: "lib" },
  { id: "amigos", label: "👥 Amigos", group: "social" },
  { id: "grupos", label: "🫂 Grupos", group: "social" },
  { id: "trilha", label: "🛤 Trilha", group: "social" },
];

export const EMPTY_COPY = {
  todos: ["Estante vazia.", "Toque em + para adicionar mangá, série, dorama, anime, filme ou livro.", "(⊙_⊙)"],
  lendo: ["Nada em leitura por aqui.", "Adicione a obra que você está acompanhando agora.", "(＞﹏＜)"],
  comecar: ["Sua fila está vazia.", "Salve aqui os títulos que você quer começar depois.", "(・_・;)"],
  finalizado: ["Nenhuma obra finalizada ainda.", "Quando terminar uma leitura, mova ela para cá.", "(￣^￣)ゞ"],
  favoritos: ["Nenhum favorito marcado.", "Toque na ★ de qualquer obra para destacá-la aqui.", "(☆ω☆)"],
};

// ---------- Funções utilitárias ----------

// No React NÃO precisamos mais de esc() para escapar HTML:
// o JSX já escapa tudo automaticamente. Mantido aqui só se precisar
// em algum caso específico (ex.: montar string fora do JSX).
export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
  );

// Formata número de capítulo (remove decimais desnecessários).
export const fmtChap = (n) =>
  n === null || n === undefined || isNaN(n) ? "0" : String(Number(n));

// Retorna a config do tipo de mídia de uma obra.
export const tipoDe = (it) => TIPOS[(it && it.tipo)] || TIPOS.manga;

// Rótulo do status "lendo" muda conforme o tipo (Lendo p/ mangá, Vendo p/ vídeo).
export const statusLabel = (it, k) => {
  if (k === "lendo") return tipoDe(it).verbo || "Lendo";
  return STATUS[k] ? STATUS[k].label : k;
};

// Tempo relativo simples ("há 2h", "há 3d").
export const tempoRel = (iso) => {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min}min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h}h`;
  const d = Math.floor(h / 24);
  return `há ${d}d`;
};
