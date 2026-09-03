// ---------- Apagar a conta: as regras da tela ----------
// Função pura, testável sem tela e sem banco — o mesmo desenho do
// `lib/filtros.js` e do `lib/backup.js`. O plano inteiro está em
// `supabase/EXCLUSAO-DE-CONTA.md`.

// O que a pessoa vê antes de confirmar, na ordem em que ela pensa: o que
// ela escreveu primeiro, o que é dela, e por último o que envolve outras
// pessoas.
//
// As chaves são as do `lib/exportacao.js`. Contar a partir da MESMA
// consulta que a exportação já faz não é economia de código: é a
// garantia de que o relatório não promete apagar uma coisa e a
// exportação leva outra.
const LINHAS = [
  { chave: "obras", um: "obra", varios: "obras" },
  { chave: "anotacoes", um: "anotação", varios: "anotações" },
  { chave: "sessoes_de_leitura", um: "marcação de capítulo", varios: "marcações de capítulo" },
  { chave: "colecoes", um: "coleção", varios: "coleções" },
  { chave: "amizades", um: "amizade", varios: "amizades" },
  { chave: "seguidores", um: "seguidor", varios: "seguidores" },
  { chave: "mensagens", um: "mensagem", varios: "mensagens" },
  { chave: "grupos_mensagens", um: "mensagem em grupo", varios: "mensagens em grupo" },
  { chave: "publicacoes", um: "publicação", varios: "publicações" },
  { chave: "comentarios", um: "comentário", varios: "comentários" },
];

/**
 * O relatório do passo 2: contado, não estimado.
 *
 * O que está em zero não aparece. Uma lista com "0 coleções" no meio
 * gasta a atenção de quem está tomando uma decisão irreversível com uma
 * linha que não diz nada — e faz a lista parecer maior do que é.
 *
 * @param {Record<string, unknown[]>} dados o que o `reunirTodosOsDados` devolveu
 * @returns {{ rotulo: string, n: number }[]}
 */
export function contarParaApagar(dados) {
  const d = dados || {};
  return LINHAS.map(({ chave, um, varios }) => {
    const n = Array.isArray(d[chave]) ? d[chave].length : 0;
    return { rotulo: n === 1 ? um : varios, n };
  }).filter((l) => l.n > 0);
}

// ---------- digitar o @nick, e não "tem certeza?" ----------
// Um segundo clique é reflexo; escrever o próprio nome é uma frase que a
// pessoa lê. Está na seção 2, passo 5, do plano.
//
// O `@` é opcional e os espaços das pontas não contam: quem digita
// "@fulano" e quem digita "fulano " quiseram a mesma coisa, e recusar
// por causa disso é castigar acerto. O MEIO da palavra não é tolerado —
// aí já é outro nome.
//
// Maiúsculas contam? Não: o nick é único sem diferenciar caixa (ver o
// `limparNick`), então exigir a caixa exata seria inventar uma regra que
// o resto do app não tem.
export function nickConfere(digitado, nick) {
  const limpo = (s) =>
    String(s || "")
      .trim()
      .replace(/^@/, "")
      .toLowerCase();
  const alvo = limpo(nick);
  if (!alvo) return false;
  return limpo(digitado) === alvo;
}

// ---------- os passos, e por que a ordem é essa ----------
// Espelha a seção 2 do documento. Existe aqui para a tela não inventar
// uma ordem própria e para o teste poder cobrar a que foi decidida.
export const PASSOS = ["relatorio", "backup", "senha", "nick", "apagando"];

/** O passo seguinte, ou `null` quando não há mais. */
export function proximoPasso(atual) {
  const i = PASSOS.indexOf(atual);
  return i < 0 || i === PASSOS.length - 1 ? null : PASSOS[i + 1];
}
