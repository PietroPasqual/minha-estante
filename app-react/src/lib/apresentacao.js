// ---------- Conteúdo da página de apresentação ----------
// A única página indexável do site hoje é o formulário de login — não há
// o que o Google mostre, e quem chega sem saber o que o app é bate num
// campo de email e vai embora. Esta é a matéria-prima da tela que resolve
// isso: dados puros, sem React e sem regra de exibição.
//
// ---------- por que os destaques SAEM de lib/guia.js, e não são escritos aqui ----------
// `GUIA` já é a lista revisada do que o app realmente faz — 26 verbetes
// que aparecem para quem já é usuário. Reescrever a mesma informação aqui
// criaria DUAS fontes de verdade: alguém muda a descrição de "Funciona
// offline" no Guia e a apresentação continua prometendo a frase antiga.
// Pior — um recurso que sai do Guia (porque foi removido ou trocado)
// continuaria anunciado para quem nunca usou o app, virando promessa
// vazia para justamente quem não tem como notar a divergência.
//
// Por isso `destaquesDaApresentacao()` FILTRA `GUIA` pelo nome, em vez de
// copiar `{ emo, nome, desc }` à mão. Renomear ou apagar um verbete no
// Guia faz o item sumir daqui — e o teste deste arquivo (ver
// apresentacao.test.js) fica vermelho se isso acontecer, porque cada nome
// da curadoria precisa bater com um verbete existente.
import { GUIA } from "./guia";
import { ler, escrever } from "./armazenamento";

// ---------- o bordão ----------
// A frase principal da primeira tela, escolhida pelo dono. É o maior
// texto da recepção, o que aparece em cima da promessa na faixa do meio
// e na vitrine do PC, e a primeira linha do `<noscript>`.
//
// Guardada em caixa NORMAL de propósito: quem a põe em maiúsculas é o
// CSS (`text-transform: uppercase`). Digitada em maiúsculas, o leitor de
// tela soletraria "ESTANTY" letra a letra em alguns motores, e os
// acentos ficariam ao sabor de quem digitou — "VOCÊ" e "NÃO" só saem
// certos porque a transformação é do navegador, sobre a frase acentuada.
// O `apresentacao.test.js` guarda isso.
export const BORDAO = "Você esquece, Estanty não.";

// A frase de efeito, confirmada pelo dono depois de ver a tela pronta —
// ela entrou como provisória e ficou. Fica como export nomeado, e não
// inline no componente, porque é a primeira linha que um visitante novo
// lê e aparece em DUAS telas (a apresentação e a vitrine do PC): escrita
// em cada uma, as duas divergiriam no primeiro ajuste.
//
// ---------- e deixou de ser o título ----------
// Ela foi o `h2` da recepção até o `BORDAO` chegar. Agora é a EXPLICAÇÃO
// logo abaixo dele: o bordão chama a atenção e não diz o que o app faz;
// a tagline diz. As duas continuam andando juntas em toda tela que
// mostra uma (recepção, faixa do meio, vitrine, `<noscript>`), nessa
// ordem. O `<meta name="description">` e as tags `og:` do index.html
// continuam descritivos e não passam por aqui.
export const TAGLINE =
  "Acompanhe mangás, animes, doramas, livros, séries e filmes em uma única estante.";

// A mesma frase que já existia na tela de login — mantida por trazer uma
// promessa concreta (multi-dispositivo) que a TAGLINE não cobre.
//
// ---------- uma vez por tela, e a tela é a recepção ----------
// Ela aparecia na apresentação E dentro do cartão de login. Saiu do
// cartão: quem chega ao formulário já decidiu entrar (ou veio da
// recepção, onde acabou de lê-la), e uma promessa de vários aparelhos
// em cima de um campo de e-mail é anúncio para quem só quer digitar a
// senha. Na recepção ela é argumento — fica ali, logo abaixo da tagline.
// O `<noscript>` continua a carregando, porque ele é a recepção de quem
// não roda JavaScript.
export const SUBTITULO = "Sua estante te acompanha em qualquer dispositivo.";

// A migração já existe no app; quem chega precisa conhecer esse caminho
// antes de decidir montar toda a estante manualmente.
export const IMPORTACAO = {
  titulo: "Já usa AniList ou MyAnimeList?",
  desc: "Importe progresso e notas depois de criar sua conta.",
};

// ---------- a legenda dos dois cards de exemplo ----------
// Os cards são o produto de verdade, inertes (ver Apresentacao.jsx), e
// sem uma linha acima eles pareciam uma estante que a pessoa não
// consegue tocar. A legenda diz o que são — e fica FORA do bloco inerte,
// para o leitor de tela poder lê-la.
export const LEGENDA_EXEMPLO = "Assim fica cada obra na sua estante.";

// O título do grupo dos seis destaques. Existe para a lista ter um nome
// na árvore de títulos (h3), em vez de seis nomes soltos embaixo do
// bordão — ver o comentário dos `h4` em Apresentacao.jsx.
export const TITULO_DESTAQUES = "O que dá para fazer";

// ---------- a curadoria ----------
// Seis verbetes, escolhidos para responder à pergunta de quem NUNCA usou
// o app — "isso serve pra mim, e por que confiar nele?" — e não para
// impressionar quem já é usuário (esse público já tem o Guia completo,
// com os 26). Cada nome PRECISA existir em GUIA; a ordem aqui é a ordem
// de exibição.
//
//   Tipos de mídia    responde "isso é só pra mangá?" logo de cara —
//                      mangá, anime, série, dorama, filme e livro num
//                      app só é o que diferencia de um app de leitura
//   Funciona offline   a maior objeção de quem desconfia de app web:
//                      "e se eu estiver sem internet no metrô?"
//   Amigos             o que vira rede — sem isso a apresentação venderia
//                      só metade do produto
//   Meta semanal       mostra que o app AJUDA a manter o hábito, não só
//                      regista o que já foi feito
//   Conquistas         prova de que existe profundidade além de uma
//                      lista — sem precisar listar as 44 aqui
//   Estante pública     a prova social: dá pra mostrar pra alguém antes
//                      mesmo de essa pessoa ter conta
const NOMES_CURADORIA = [
  "Tipos de mídia",
  "Funciona offline",
  "Amigos",
  "Meta semanal",
  "Conquistas",
  "Estante pública",
];

export function destaquesDaApresentacao() {
  return NOMES_CURADORIA.map((nome) => GUIA.find((g) => g.nome === nome)).filter(Boolean);
}

// ---------- quem já entrou neste aparelho ----------
// A apresentação existe para quem NUNCA usou o app; reapresentá-la a
// cada visita seria o clique extra que ninguém pediu. A porta única de
// armazenamento (lib/armazenamento.js) é quem decide onde o "1" mora de
// verdade — aqui só nomeia a chave, para as duas pontas (quem grava, em
// useAuth.js, e quem lê, em PortaDeEntrada.jsx) nunca divergirem por
// causa de um literal digitado diferente em cada lugar.
const CHAVE_JA_ENTROU = "estante:ja-entrou";

export const jaEntrouNesteAparelho = () => ler(CHAVE_JA_ENTROU) === "1";

// Chamada por useAuth.js assim que uma sessão vira válida — login,
// cadastro ou sessão restaurada ao reabrir o app dão no mesmo aqui: as
// três significam "este aparelho já sabe o que é o Estanty".
export function marcarQueJaEntrou() {
  escrever(CHAVE_JA_ENTROU, "1");
}

// ---------- as obras de exemplo ----------
// A vitrine do PC e a apresentação mostram os MESMOS dois cartões. Dois
// lugares com dados próprios divergiriam no primeiro ajuste, e o
// visitante veria duas versões do produto conforme a porta por onde
// entrou. Moram aqui, e não num dos componentes, porque são dado puro —
// e porque `lib/` é o único lugar que as duas telas podem importar sem
// uma depender da outra.
//
// Um mangá com CAP. e uma série com EP.: os dois dizem, sem texto, que
// cabem na mesma estante.
const AGORA = new Date().toISOString();

export const EXEMPLOS = [
  {
    id: "vitrine-manga",
    user_id: "vitrine",
    name: "Berserk",
    tipo: "manga",
    chapter: 212,
    last_chapter: 364,
    status: "lendo",
    favorite: true,
    rating: 10,
    tags: ["ação", "sobrenatural"],
    created_at: AGORA,
    updated_at: AGORA,
  },
  {
    id: "vitrine-serie",
    user_id: "vitrine",
    name: "Arcane",
    tipo: "serie",
    chapter: 9,
    last_chapter: 9,
    temporada: 2,
    status: "finalizado",
    rating: 9,
    tags: ["animação"],
    created_at: AGORA,
    updated_at: AGORA,
  },
];
