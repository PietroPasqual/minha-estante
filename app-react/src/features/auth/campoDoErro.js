// ---------- o erro diz o que houve; isto diz ONDE olhar ----------
// `mensagemDeAuth` traduz o erro do servidor numa frase em português, e a
// frase sai embaixo do botão. Ela conta o que aconteceu — "Esse e-mail já
// tem conta", "Senha curta demais" — e a tela não contava a outra metade:
// os quatro campos acima continuavam idênticos, e a pessoa relia o
// formulário inteiro para achar qual deles a frase estava xingando.
//
// ---------- por que a chave é a FRASE, e não o erro cru ----------
// Reconhecer "already registered" aqui seria copiar para cá as onze
// expressões regulares do `lib/erroAuth.js` — duas cópias da mesma
// decisão, que é exatamente o defeito que o `Marca.jsx` e o `SUBTITULO`
// existem para não ter. A frase traduzida é a saída ÚNICA daquele
// arquivo, então é nela que se pergunta.
//
// O preço é um acoplamento: mudar a redação lá deixa a marcação órfã
// aqui. Ele é pago com barulho, e não com silêncio — o
// `campo-do-erro.test.js` alimenta erros de verdade ao `mensagemDeAuth` e
// confere o campo que sai. Mudou a frase lá, o teste quebra aqui e diz
// qual linha desta tabela ficou para trás.
//
// ---------- e o que NÃO tem campo ----------
// "Sem conexão com o servidor", "Muitas tentativas seguidas" e "Espere 47
// segundos" não são culpa de campo nenhum: marcar um deles mandaria a
// pessoa consertar o que está certo. Erro sem linha na tabela devolve
// lista vazia, e nada é marcado.

// Uma LISTA, e não um campo só: "E-mail ou senha incorretos" fala dos
// dois, e o servidor não diz qual. Marcar um deles inventaria uma certeza
// que a resposta não tem. Com lista, o caso de dois campos é o mesmo
// código do caso de um — sem um valor "ambos" que cada leitor teria de
// saber destrinchar.
//
// Ordem importa: a primeira que casar decide.
const TABELA = [
  [/e-?mail ou senha incorretos/i, ["email", "senha"]],
  [/vazamentos conhecidos|senha curta demais|misturar mais tipos|nova senha precisa/i, ["senha"]],
  [/já tem conta|não parece válido/i, ["email"]],
];

/**
 * Quais campos a pessoa tem de olhar, dada a frase que `mensagemDeAuth`
 * devolveu. Lista vazia quando o erro não é de campo nenhum.
 *
 * @param {string} frase
 * @returns {Array<"email" | "senha">}
 */
export function camposDoErro(frase) {
  const texto = String(frase || "");
  for (const [padrao, campos] of TABELA) if (padrao.test(texto)) return campos;
  return [];
}

/** O campo `alvo` está marcado pelo erro atual? */
export const marcado = (msg, alvo) => msg?.tipo === "err" && !!msg.campos?.includes(alvo);
