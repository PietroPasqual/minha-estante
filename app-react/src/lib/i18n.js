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
  Pastas: "Folders",
  // ---------- as duas entradas que traduzem para elas mesmas ----------
  // "Em alta" estava aqui como `"Em alta": "Trending"` — "Trending" e
  // não "In high", porque o rótulo é o nome de uma seção e a tradução
  // tem de ser o nome que o inglês usa para a mesma ideia.
  //
  // O dono renomeou a seção para "For you", que já É inglês, e o Feed
  // nasceu com um nome que as duas línguas escrevem igual. As duas
  // linhas abaixo não traduzem nada: o `traduzir` devolveria a própria
  // chave mesmo sem elas.
  //
  // Elas ficam assim mesmo, e por um motivo concreto: o
  // `chaves-completas.test.js` cobra uma entrada para CADA `t("…")` do
  // código, justamente porque a falta de tradução é silenciosa. Uma
  // chave que "não precisa de linha" é indistinguível de uma esquecida —
  // e a linha escrita é o que diz que a igualdade foi decidida.
  //
  // O preço está anotado: quem lê o app em português vê "For you", uma
  // palavra estrangeira no meio de uma tela em pt-BR. Foi escolha do
  // dono, dita nessas palavras.
  "For you": "For you",
  Feed: "Feed",
  Perfil: "Profile",
  // A lupa do cabeçalho no celular. Ela é ícone puro, então esta palavra
  // não aparece em lugar nenhum da tela — ela É o `aria-label`, ou seja,
  // o único nome que o leitor de tela tem para o botão. Sem a chave
  // aqui, quem lê a tela em inglês ouviria "Buscar".
  Buscar: "Search",
  // ---------- o Modo Foco, fora de uma obra ----------
  // As três são do MESMO botão em dois estados: sem sessão ele abre a
  // escolha ("o que você vai ler?"), com sessão volta para a que está
  // correndo. No celular ele é ícone puro, então "Modo Foco" e "Voltar
  // ao Modo Foco" são o `aria-label` — o único nome que o leitor de tela
  // tem. No rail o texto aparece, e cabe menos: "Voltar ao foco".
  "Modo Foco": "Focus mode",
  "Voltar ao Modo Foco": "Back to focus mode",
  "Voltar ao foco": "Back to focus",
  "Navegação principal": "Main navigation",
  "Nova obra": "New title",
  "Mensagens não lidas": "Unread messages",
  // ---------- duas chaves saíram daqui ----------
  // "Expandir menu" e "Recolher menu" existiam para o botão que
  // encolhia o rail. O botão foi removido a pedido do dono (ver o
  // `RailNav.jsx`), e chave de tradução sem quem a chame é peso morto: o
  // `chaves-completas.test.js` varre o app atrás de `t("…")` sem par
  // aqui, mas ninguém varre o caminho contrário.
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
