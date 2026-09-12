const ENTIDADES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
};

const decodificar = (t: string): string =>
  t
    .replace(/&(amp|lt|gt|quot|apos|nbsp);|&#39;/g, (m) => ENTIDADES[m] ?? m)
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)));

// ---------- a sinopse vem suja de três fontes diferentes ----------
// O spoiler do AniList (`~!texto!~`) some INTEIRO, e não só a marcação:
// revelar o final de uma obra que a pessoa está prestes a adicionar é o
// pior erro possível nesta tela. O rodapé do MangaDex (uma linha de
// hífens e o que vem depois) é sempre link e crédito de scan.
//
// A ordem — tags fora, depois entidades — é a da web, e o vetor a fixa. O
// comentário de lá diz que essa ordem impede `&lt;script&gt;` de "sair
// inteiro do outro lado"; medido, não impede: não há tag para o passo
// remover, e o passo seguinte decodifica a entidade. A saída é mesmo
// `<script>alerta</script>`. Não é brecha em nenhum dos dois — no React é
// nó de texto e aqui o `<Text>` não interpreta marcação —, e o porte segue
// a web em vez de divergir sozinho.
export function limpar(texto: string | null | undefined): string {
  if (!texto || typeof texto !== "string") return "";

  let t = texto;
  t = t.replace(/~!([\s\S]*?)!~/g, "");
  t = t.split(/^[ \t]*[-_*]{3,}[ \t]*$/m)[0] ?? "";
  t = t.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n\n");
  t = t.replace(/<[^>]*>/g, "");
  t = decodificar(t);
  return t
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
