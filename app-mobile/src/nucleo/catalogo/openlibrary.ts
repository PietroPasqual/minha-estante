import type { Sugestao } from "@/nucleo/catalogo/tipos";
import { generosConhecidos } from "@/nucleo/generos";

// A Open Library vai direto, sem Edge Function: a API é aberta, não pede
// chave e responde com CORS liberado. Foi o argumento que a escolheu — uma
// variável de ambiente a menos para o dono configurar.
//
// ⚠️ O formato abaixo veio da documentação, e não de uma resposta
// observada: o ambiente onde a web foi escrita bloqueia openlibrary.org. O
// desenho compensa isso — todo campo é lido com guarda, e um nome errado
// vira ausência, não erro. Uma resposta que não bate em nada devolve lista
// vazia, que é o mesmo que a fonte não existir.

// `-M` (médio, ~180px) e não `-L`: a linha da sugestão desenha a capa
// pequena, e a grande são cinco imagens pesadas por busca.
const capaDe = (id: unknown): string | null =>
  Number.isFinite(Number(id)) && Number(id) > 0
    ? `https://covers.openlibrary.org/b/id/${Number(id)}-M.jpg`
    : null;

// `/works/OL45804W` → `OL45804W`.
const idDaChave = (k: unknown): string | null => {
  const m = /OL\d+[A-Z]?/.exec(String(k ?? ""));
  return m ? m[0] : null;
};

const texto = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

// Inteiro positivo, ou 0 para "não sei" — o mesmo caminho de uma obra em
// lançamento. É a MEDIANA porque uma obra tem várias edições, com paginação
// diferente em cada uma.
const paginas = (v: unknown): number => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export function lerBuscaOpenLibrary(json: unknown, limite = 5): Sugestao[] {
  const envelope = (json ?? {}) as { docs?: unknown };
  const docs = Array.isArray(envelope.docs) ? (envelope.docs as Record<string, unknown>[]) : [];

  const saida: Sugestao[] = [];
  for (const d of docs) {
    if (!d) continue;
    const titulo = texto(d.title);
    const id = idDaChave(d.key);
    // Sem título não há o que mostrar; sem id não há o que catalogar depois
    // — a função do banco recusa registro sem id externo.
    if (!titulo || !id) continue;

    saida.push({
      id,
      titulo,
      total: paginas(d.number_of_pages_median),
      // Um livro que está no catálogo é um livro publicado. Não existe aqui
      // o "ainda saindo" de mangá e série.
      pub: "finalizada",
      capa: capaDe(d.cover_i),
      ano: Number(d.first_publish_year) || null,
      // A busca não traz descrição — ela só existe no detalhe, e buscá-la
      // seria uma requisição POR SUGESTÃO a cada pausa de digitação.
      sinopse: "",
      // ---------- os assuntos NÃO viram tag em bloco ----------
      // `subject` é lista aberta e enorme: um livro traz dezenas
      // ("Fiction", "Accessible book", "Protected DAISY"). O filtro é a
      // lista FECHADA de gêneros; o que ela não reconhece é descartado.
      generos: generosConhecidos(Array.isArray(d.subject) ? (d.subject as unknown[]) : []),
      altTitles: [],
      adulto: false,
      ids: { openlibrary: id },
    });
    if (saida.length >= limite) break;
  }
  return saida;
}
