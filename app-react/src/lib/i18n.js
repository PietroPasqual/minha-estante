// ---------- Tradução: PT-BR e inglês ----------
// A cobertura de hoje é só a navegação global (o cabeçalho do PC e o
// menu de baixo do celular) — o resto do app ainda está só em
// português. Ver "como estender" no fim do arquivo.
//
// A chave do dicionário É o texto em português, não uma chave
// abstrata tipo `nav.perfil`: quem lê o componente já vê o que
// aparece na tela sem abrir outro arquivo, e uma chave que não existe
// em `EN` devolve o próprio português — a tela nunca quebra por
// faltar tradução, só continua em PT até alguém preencher.
//
// Só serve para texto ESTÁTICO. Frase com parte que muda ("3 dias
// seguidos lendo") não cabe aqui — precisaria de outra forma
// (interpolação), que essa primeira leva não teve motivo para
// construir ainda.
export const IDIOMAS = ["pt", "en"];

const EN = {
  Guia: "Guide",
  Estante: "Shelf",
  Perfil: "Profile",
  "Navegação principal": "Main navigation",
  "Nova obra": "New title",
  "Mensagens não lidas": "Unread messages",
  // a paleta de comandos (⌘K). Ela é navegação global — só que chamada
  // pelo teclado em vez de tocada — então cai na mesma cobertura do
  // rail e do menu de baixo.
  "Paleta de comandos": "Command palette",
  "Buscar obra ou comando": "Search title or command",
  "Buscar obra ou comando…": "Search title or command…",
  Resultados: "Results",
  "Nada com esse nome.": "Nothing by that name.",
  Estatísticas: "Statistics",
  "Sortear uma obra": "Draw a title",
  "Ir para a Estante": "Go to Shelf",
  "Ir para o Social": "Go to Social",
  "Ir para o Perfil": "Go to Profile",
  "Ver em lista": "List view",
  "Ver em grade": "Grid view",
  "Ver em compacto": "Compact view",
  obra: "title",
  comando: "command",
  escolher: "choose",
  abrir: "open",
  fechar: "close",
};

// `navigator.language` vem tipo "en-US", "pt-BR", "es-ES"... Só
// inglês tem tradução hoje, então qualquer coisa que não comece com
// "en" cai em português — inclusive espanhol, francês etc., que não
// têm para onde ir ainda.
export function idiomaDoNavegador() {
  const lang = (typeof navigator !== "undefined" && navigator.language) || "";
  return lang.toLowerCase().startsWith("en") ? "en" : "pt";
}

export function traduzir(idioma, texto) {
  if (idioma !== "en") return texto;
  return EN[texto] ?? texto;
}

// ---------- como estender ----------
// Para traduzir um texto novo: troca o texto fixo no componente por
// `traduzir(idioma, "O texto em português")` (o `idioma` vem do
// store — `useStore((s) => s.idioma)`), e acrescenta a mesma chave em
// `EN` aqui.
