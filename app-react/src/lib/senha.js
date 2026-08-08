// ---------- A regra da senha, do lado de cá ----------
// Função pura. Espelha o que o Auth do Supabase vai exigir, para a
// pessoa saber ANTES de enviar em vez de depois de tomar um "não".
//
// A regra do servidor está em Authentication -> Sign In / Providers ->
// Email: "Minimum password length: 6" e "Password requirements: Letters
// and digits". Se um dia mudar lá, muda aqui — e o erroAuth.js continua
// de rede de proteção para o intervalo entre as duas mudanças.
//
// ---------- por que a-z e 0-9, e não \p{L} e \p{N} ----------
// Isto parece um detalhe e não é. O preset "Letters and digits" do
// GoTrue é uma lista LITERAL de caracteres:
//
//   abcdefghijklmnopqrstuvwxyz : ABCDEFGHIJKLMNOPQRSTUVWXYZ : 0123456789
//
// Letra acentuada NÃO está nela. Um `\p{L}` aqui aceitaria "áéíóú1" como
// tendo letra, o servidor recusaria assim mesmo, e a pessoa ficaria
// olhando para uma tela que disse que estava tudo certo. Num app em
// português, onde acento é o que se digita sem pensar, esse caso não é
// hipotético.
//
// O acento não é proibido: "senhã1" passa, porque tem s, n e h. O que
// não pode é a senha depender SÓ de caractere acentuado para ter letra.

export const MINIMO_SENHA = 6;

// O que a tela escreve embaixo do campo. Sai daqui para as duas telas
// (entrada e Configurações) não divergirem — elas já tinham divergido
// uma vez, quando só o ConfiguracoesTab traduzia erro de Auth.
export const DICA_SENHA = "6+ caracteres, com letras e números";

const TEM_LETRA = /[a-zA-Z]/;
const TEM_DIGITO = /[0-9]/;

// Devolve a frase do problema, ou null quando está boa.
//
// A ordem importa: quem digitou "ab" tem dois problemas, e dizer os dois
// de uma vez ("curta E sem número") é mais confuso do que resolver um
// por vez. Tamanho primeiro, porque é o que a pessoa conserta digitando
// mais — e digitando mais ela costuma resolver o resto sozinha.
export function problemaNaSenha(senha) {
  const s = String(senha || "");

  if (s.length < MINIMO_SENHA) {
    return `A senha precisa ter ao menos ${MINIMO_SENHA} caracteres.`;
  }
  if (!TEM_LETRA.test(s)) {
    return "A senha precisa ter pelo menos uma letra (a–z, sem contar acento).";
  }
  if (!TEM_DIGITO.test(s)) {
    return "A senha precisa ter pelo menos um número.";
  }
  return null;
}
