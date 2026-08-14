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
  // ---------- as duas que faltavam ----------
  // O botão de recolher o rail já chamava `traduzir()`, mas as chaves
  // nunca chegaram aqui. Como a função devolve o próprio texto quando
  // não acha, o único controle do rail que muda de estado era também o
  // único que ficava em português no modo inglês.
  //
  // E o pior lugar possível para isso: as duas viram `aria-label` e
  // `title`, ou seja, é justamente o texto que o leitor de tela anuncia.
  // Quem lia a tela em inglês ouvia "Recolher menu".
  //
  // Varrido o app inteiro atrás de outras faltas (todo `t("…")` conferido
  // contra este objeto): eram só estas duas. O `chaves-completas.test.js`
  // passou a fazer essa varredura sozinho.
  "Expandir menu": "Expand menu",
  "Recolher menu": "Collapse menu",
  // ---------- os destinos que subiram do "⋯ Mais" para o rail ----------
  // Estes quatro já existiam na barra da estante, em português fixo,
  // porque ali nada é traduzido ainda. Ao aparecerem no rail — que é
  // navegação, e navegação É traduzida — passaram a precisar do par.
  //
  // Nenhum deles ficou de fora por engano: o `chaves-completas.test.js`
  // acusou os quatro no primeiro `npm test` depois da mudança, que é
  // exatamente o serviço para o qual ele foi escrito.
  Estatísticas: "Stats",
  Sortear: "Shuffle",
  "Ver arquivadas": "See archived",
  "Voltar à estante": "Back to shelf",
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
