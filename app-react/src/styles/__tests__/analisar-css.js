// ---------- ler o CSS como estrutura, não como texto ----------
// Vários testes deste diretório precisam da mesma pergunta respondida:
// "esta regra está dentro de qual `@media`?". Uma regex com `[^}]*` não
// serve — ela para na primeira `}` de dentro do bloco e lê o contexto
// errado. É o mesmo motivo explicado no declaracao-morta.test.js, que
// tem a sua própria cópia deste percurso porque lá ele também coleta
// posições de linha para a mensagem de erro.
//
// Devolve uma entrada por SELETOR: a lista `a, b { }` vira duas, porque
// em CSS cada seletor de uma lista vale por si.
//
// Não é um parser de CSS de verdade e não precisa ser: ele existe para
// responder "onde esta regra mora", num arquivo que este repositório
// escreve à mão.
export function analisarCss(css) {
  const fora = [];
  const pilha = [];
  const semComentario = (s) => s.replace(/\/\*[\s\S]*?\*\//g, " ").trim();
  let i = 0;
  let inicio = 0;

  while (i < css.length) {
    if (css.startsWith("/*", i)) {
      const f = css.indexOf("*/", i);
      i = f === -1 ? css.length : f + 2;
      continue;
    }
    const c = css[i];
    if (c === "{") {
      const cabeca = semComentario(css.slice(inicio, i));
      if (cabeca.startsWith("@")) pilha.push(cabeca);
      else {
        // o corpo vai até a chave que fecha ESTA regra
        let prof = 1;
        let j = i + 1;
        for (; j < css.length && prof > 0; j++) {
          if (css[j] === "{") prof++;
          else if (css[j] === "}") prof--;
        }
        const corpo = css.slice(i + 1, j - 1);
        const linha = css.slice(0, i).split("\n").length;
        const contexto = pilha.filter((p) => p.startsWith("@")).join(" > ");
        for (const bruto of cabeca.split(",")) {
          const sel = bruto.replace(/\s+/g, " ").trim();
          if (sel) fora.push({ sel, contexto, corpo, linha });
        }
        pilha.push("\0regra");
      }
      inicio = i + 1;
    } else if (c === "}") {
      pilha.pop();
      inicio = i + 1;
    } else if (c === ";") {
      inicio = i + 1;
    }
    i++;
  }
  return fora;
}
