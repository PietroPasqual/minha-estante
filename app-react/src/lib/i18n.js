// ---------- Tradução: PT-BR e inglês ----------
// A cobertura de hoje é só a navegação global (o cabeçalho do PC e o
// menu de baixo do celular) — o resto do app ainda está só em
// português. Ver "como estender" no fim do arquivo.
//
// ---------- O SELETOR ESTÁ DESLIGADO ----------
// O botão 🌐 PT/EN saiu do cabeçalho, e o idioma inicial deixou de sair
// do navegador de quem abre. Não foi para diminuir o app: era a
// promessa que ele não cumpria.
//
// Quem escolhia inglês (ou só tinha o navegador em inglês, que era o
// caso mais comum, porque ninguém precisava pedir) via nove rótulos de
// menu em inglês e o app INTEIRO em português — a estante, o perfil, o
// social, os avisos, o guia, as conquistas. Isso é pior que não ter
// tradução: uma tela só em português é coerente, e uma tela meio
// traduzida parece quebrada. E, no leitor de tela, o `<html lang>`
// continuava dizendo pt-BR, então o pouco que estava em inglês era
// pronunciado com voz portuguesa.
//
// ---------- o que falta para religar ----------
// Devolver o botão ao Masthead.jsx é UMA linha. O que ela ainda não
// resolve, e por isso a decisão é adiar em vez de meio-fazer:
//
//   1. INTERPOLAÇÃO. Este dicionário só serve para texto estático. As
//      frases do app quase todas têm parte que muda — "3 dias seguidos
//      lendo", "faltam 12 capítulos", "Cap. 40 de 71". Nenhuma cabe
//      aqui sem uma forma de montar a frase por pedaços.
//   2. PLURAL. "1 obra" / "2 obras", "último dia" / "3 dias" — e o
//      inglês nem sempre corta no mesmo lugar que o português.
//   3. UMA PASSADA POR CADA STRING VISÍVEL. São centenas, espalhadas
//      por ~90 componentes. É trabalho de vários dias, não de uma
//      tarde, e é a parte que não dá para fazer pela metade — metade
//      traduzido é exatamente o estado de onde estamos saindo.
//
// O dicionário, o `traduzir()` e o `IDIOMAS` ficam onde estão, e as três
// barras continuam chamando `traduzir()`: nada disso atrapalha em
// português (a função devolve o próprio texto), e apagar seria jogar
// fora a parte que já está pronta.
//
// O que NÃO ficou foi o `idiomaDoNavegador()`. Ele era o mecanismo que
// entregava o app meio traduzido a quem nunca pediu nada — e, na volta,
// a escolha do padrão é uma decisão nova, não um resgate.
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

// Com o seletor desligado, é este que o app usa — e é o idioma em que ele
// está escrito de verdade.
export const IDIOMA_PADRAO = "pt";

const EN = {
  Guia: "Guide",
  Estante: "Shelf",
  // "Trending" e não "In high": o rótulo é o nome de uma seção, e a
  // tradução tem de ser o nome que o inglês usa para a mesma ideia —
  // não a soma das duas palavras.
  "Em alta": "Trending",
  Perfil: "Profile",
  // A lupa do cabeçalho no celular. Ela é ícone puro, então esta palavra
  // não aparece em lugar nenhum da tela — ela É o `aria-label`, ou seja,
  // o único nome que o leitor de tela tem para o botão. Sem a chave
  // aqui, quem lê a tela em inglês ouviria "Buscar".
  Buscar: "Search",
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
  // ---------- os rótulos de VOLTA são curtos por medida ----------
  // Na tira de 200px sobram 172px para o botão, e o rótulo cabe em uma
  // linha até ~15 letras. Medido no Chromium, com a régua do próprio
  // botão: "Voltar à estante" (16) e "Cancelar seleção" (16) dão 40px de
  // altura contra os 32 das vizinhas — quebram em duas linhas e
  // desalinham a coluna inteira. "Sair do arquivo" e "Sair da seleção"
  // (15) cabem.
  //
  // É a mesma conta que já tinha encurtado "Sortear o que ler" para
  // "Sortear". O menu "⋯ Mais" do celular continua com as frases
  // inteiras: lá a linha é a largura da tela.
  "Sair do arquivo": "Leave archive",
  // O quarto destino chegou depois, quando o "⋯ Mais" saiu do PC: no
  // celular ele continua no menu, e menu de barra não é traduzido; aqui
  // ele é navegação como os outros três.
  Selecionar: "Select",
  "Sair da seleção": "Leave selection",
};

// ---------- a etiqueta que vai no `<html lang>` ----------
// O `lang` é o que diz ao leitor de tela COMO PRONUNCIAR o texto. Com
// ele errado, a voz lê português com fonética inglesa (ou o contrário) —
// e quem depende disso não tem como corrigir do lado de lá.
//
// É também o que o buscador usa para saber a quem oferecer a página, e o
// que dispara a oferta de tradução automática do navegador.
//
// "pt-BR" e não "pt": a região importa para a voz (o sotaque) e para o
// buscador. Do lado do inglês não há região a escolher — o dicionário não
// tem nada específico de EN-US ou EN-GB.
export const tagDeIdioma = (idioma) => (idioma === "en" ? "en" : "pt-BR");

export function traduzir(idioma, texto) {
  if (idioma !== "en") return texto;
  return EN[texto] ?? texto;
}

// ---------- como estender ----------
// Para traduzir um texto novo: troca o texto fixo no componente por
// `traduzir(idioma, "O texto em português")` (o `idioma` vem do
// store — `useStore((s) => s.idioma)`), e acrescenta a mesma chave em
// `EN` aqui.
