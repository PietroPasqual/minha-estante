// ---------- Sinopse vinda de catálogo externo ----------
// As duas fontes mandam texto sujo, cada uma do seu jeito, e nenhuma
// avisa isso na documentação:
//
//   AniList  — `description(asHtml: false)` MENTE. Vem com <br>, <i>,
//              <b> e entidades (&amp;, &#039;) do mesmo jeito.
//   MangaDex — `description` é um mapa por idioma, em Markdown, quase
//              sempre com um rodapé de links depois de uma linha de
//              hífens.
//
// Nada disso pode virar HTML na tela: `dangerouslySetInnerHTML` com
// texto de terceiro é injeção de script servida de bandeja, e hoje o
// repositório inteiro não tem uma única ocorrência dele — não vai ser
// a sinopse a estrear. Aqui a saída é sempre texto puro.

// Só as entidades que aparecem de verdade nessas descrições. Uma tabela
// completa seria enfeite: o que não estiver aqui cai no tratamento
// numérico abaixo ou fica como está, que é feio mas não quebra nada.
const ENTIDADES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  mdash: "—",
  ndash: "–",
  hellip: "…",
  rsquo: "’",
  lsquo: "‘",
  ldquo: "“",
  rdquo: "”",
};

const decodificar = (txt) =>
  txt.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (inteiro, corpo) => {
    if (corpo[0] === "#") {
      const n =
        corpo[1] === "x" || corpo[1] === "X"
          ? parseInt(corpo.slice(2), 16)
          : parseInt(corpo.slice(1), 10);
      // Fora da faixa válida de Unicode o fromCodePoint estoura. Texto
      // de catálogo não deveria chegar aqui, mas devolver o original é
      // melhor do que derrubar a lista de sugestões inteira.
      return isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : inteiro;
    }
    const c = ENTIDADES[corpo.toLowerCase()];
    return c === undefined ? inteiro : c;
  });

export function limpar(texto) {
  if (!texto || typeof texto !== "string") return "";

  let t = texto;

  // 1. Spoiler do AniList: `~!texto escondido!~`. Some INTEIRO, não só a
  //    marcação. Numa lista de sugestões ninguém pediu para ler aquilo,
  //    e revelar o final de uma obra que a pessoa está prestes a
  //    adicionar é o pior erro possível nesta tela.
  t = t.replace(/~!([\s\S]*?)!~/g, "");

  // 2. Rodapé do MangaDex: uma linha só de hífens (ou underscores) e o
  //    que vem depois é sempre links, créditos de scan e títulos em
  //    outros idiomas — nunca sinopse.
  t = t.split(/^[ \t]*[-_*]{3,}[ \t]*$/m)[0];

  // 3. <br> e </p> viram quebra de linha antes de as tags sumirem, senão
  //    o texto vira um parágrafo só, grudado.
  t = t.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n\n");

  // 4. Tags fora ANTES de decodificar entidade. Na ordem inversa,
  //    `&lt;script&gt;` viraria `<script>` depois da limpeza e sairia
  //    inteiro do outro lado.
  t = t.replace(/<[^>]*>/g, "");
  t = decodificar(t);

  // 5. Markdown do MangaDex: `[texto](url)` guarda o texto e joga a url
  //    fora; ênfase perde os asteriscos.
  t = t.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
  t = t.replace(/(\*\*|__|\*|_)(\S[\s\S]*?\S|\S)\1/g, "$2");

  // 6. URL solta que sobrou não é sinopse, é ruído de rodapé.
  t = t.replace(/https?:\/\/\S+/g, "");

  // 7. Espaço em excesso por último, para varrer o que os passos
  //    anteriores deixaram para trás.
  return t
    .replace(/[ \t]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Corta sem partir palavra no meio. O "…" só entra quando houve corte de
// verdade — colocar reticência em texto completo faz parecer que falta
// coisa que não falta.
export function cortar(texto, max = 160) {
  const t = (texto || "").trim();
  if (!t || max <= 0) return "";
  if (t.length <= max) return t;

  const pedaco = t.slice(0, max);
  // O corte caiu bem no fim de uma palavra: ela está inteira, não há o
  // que recuar. Sem esta linha, "…de demônios" com o limite exatamente
  // no "s" perderia a palavra completa por engano.
  const cortouEmPalavraInteira = /\s/.test(t[max]);

  const espaco = pedaco.lastIndexOf(" ");
  // Palavra única maior que o limite (acontece com url ou nome longo):
  // aí corta no seco mesmo, senão devolveria vazio.
  const base = cortouEmPalavraInteira || espaco <= max * 0.5 ? pedaco : pedaco.slice(0, espaco);

  return base.replace(/[\s,;:.!?—–-]+$/, "") + "…";
}

// O que a lista de sugestões usa: uma linha, sem quebra, curta.
export const resumo = (texto, max = 160) => cortar(limpar(texto).replace(/\n+/g, " "), max);
