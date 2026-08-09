// ---------- Títulos da conta ----------
// O selo ao lado do nome, no cabeçalho, era a palavra "Leitor" escrita à
// mão. Agora ele é escolhido — e o que se pode escolher sai das
// conquistas já desbloqueadas.
//
// ---------- por que reaproveitar o NOME da conquista ----------
// As 44 conquistas já têm nomes que funcionam como título: Colecionador,
// Devorador, Lendário, Maratonista, Crítico. Inventar uma segunda lista
// significaria duas coisas para manter em sincronia e, pior, um título
// que não corresponde a nada que a pessoa fez.
//
// Assim a conquista deixa de ser só uma medalha numa tela que quase
// ninguém abre: ela vira algo que aparece no alto da estante, todo dia.

import { CONQUISTAS } from "./conquistas";

// O que quem nunca conquistou nada usa — e o que sobra quando um título
// escolhido deixa de valer.
export const TITULO_PADRAO = "Leitor";

// Os títulos que ESTA pessoa pode usar agora, na ordem da lista de
// conquistas (que vai do mais fácil ao mais difícil).
export function titulosDisponiveis(stats) {
  if (!stats) return [TITULO_PADRAO];
  return [TITULO_PADRAO, ...CONQUISTAS.filter((c) => c.test(stats)).map((c) => c.nome)];
}

// ---------- um título não pode sobreviver ao que o justificava ----------
// As conquistas são calculadas a partir das obras de agora, e algumas
// podem DESTRAVAR e voltar a travar: apagar obras derruba "Colecionador",
// tirar favoritos derruba "Coração dividido". Sem esta conferência, um
// título ganhado uma vez ficaria para sempre, e o selo passaria a
// afirmar algo que não é mais verdade.
//
// Quem confere é a tela, a cada desenho, e não uma gravação: o banco
// guarda a escolha; o direito de usá-la é recalculado.
export function tituloValido(titulo, stats) {
  if (!titulo || titulo === TITULO_PADRAO) return false;
  return titulosDisponiveis(stats).includes(titulo);
}

// O que o selo deve mostrar. Devolve sempre uma palavra — o cabeçalho
// nunca fica vazio.
export function tituloEmUso(titulo, stats) {
  return tituloValido(titulo, stats) ? titulo : TITULO_PADRAO;
}
