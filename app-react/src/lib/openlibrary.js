import { nomeDeGenero } from "./generos";

// ---------- Open Library: a tradução, sem rede ----------
// Livro era o único tipo sem fonte própria. Ele caía no AniList com
// `type: MANGA`, que só conhece light novel — procurar "Dom Casmurro"
// ali não devolve nada, e a pessoa cadastra tudo à mão.
//
// ---------- por que a Open Library, e não o Google Books ----------
// Decisão do dono, entre as duas. A Open Library não pede chave: é uma
// variável de ambiente a menos, nenhum painel para configurar e nenhuma
// cota para estourar. O Google Books cobre melhor o livro brasileiro, e
// fica anotado como segunda fonte se a cobertura decepcionar — no mesmo
// padrão de "só para o que está faltando" que o `completar()` do
// importService.js já usa.
//
// ---------- ATENÇÃO: este formato NÃO foi conferido contra a API ----------
// O ambiente onde este arquivo foi escrito bloqueia `openlibrary.org`
// (403 no CONNECT, como o `estanty.com.br` e o `graphql.anilist.co`).
// Os nomes de campo abaixo vêm da documentação da API, não de uma
// resposta observada — e essa diferença já mordeu neste repositório.
//
// O desenho compensa isso: TODO campo é lido com guarda, e um nome
// errado vira ausência, não erro. Uma resposta que não bate em nada
// devolve lista vazia, e a lista vazia faz o `buscarSugestoes` cair no
// AniList — que é exatamente o comportamento de hoje. Ou seja: o pior
// caso desta tradução estar errada é o app continuar como está, sem
// quebrar nada. Quem confere contra a API de verdade é o dono.

// ---------- a capa mora noutro host ----------
// A busca devolve `cover_i`, um id; a imagem se monta a partir dele. `-M`
// (médio, ~180px de largura) e não `-L`: a linha da sugestão desenha a
// capa pequena, e a grande são cinco imagens pesadas por busca.
const capaDe = (id) =>
  Number.isFinite(Number(id)) && Number(id) > 0
    ? `https://covers.openlibrary.org/b/id/${Number(id)}-M.jpg`
    : null;

// `/works/OL45804W` → `OL45804W`. O id limpo é o que vai para `ids`, e é
// por ele que a obra é reconhecida numa busca futura.
const idDaChave = (k) => {
  const m = String(k || "").match(/OL\d+[A-Z]?/);
  return m ? m[0] : null;
};

const texto = (v) => (typeof v === "string" ? v.trim() : "");

// Inteiro positivo, ou 0 para "não sei". Zero é o que a tela já entende
// como sem contagem — o mesmo caminho de uma obra em lançamento.
const paginas = (v) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

// ---------- os assuntos NÃO viram tag em bloco ----------
// `subject` da Open Library é lista aberta e enorme: um livro traz
// dezenas ("Fiction", "Dune (Imaginary place)", "Accessible book",
// "Protected DAISY"). Despejar isso na estante é o mesmo defeito que fez
// o `tags { … }` do AniList ficar de fora do importador.
//
// O filtro é o `lib/generos.js`, que já tem a lista FECHADA que o app
// entende e já devolve o nome em português. O que ele não reconhece é
// descartado: um assunto de catalogação de biblioteca não é gênero, e
// não vira tag de ninguém.
function generosDeAssuntos(assuntos) {
  const saida = [];
  const vistos = new Set();
  for (const a of Array.isArray(assuntos) ? assuntos : []) {
    const nome = nomeDeGenero(a);
    if (!nome || vistos.has(nome)) continue;
    vistos.add(nome);
    saida.push(nome);
  }
  return saida;
}

// ---------- uma linha da busca vira uma sugestão ----------
// O formato de saída é o mesmo das outras fontes (ver `sugestoesViaTmdb`
// e `sugestoesViaAniList`): quem consome não sabe de onde veio.
export function lerBuscaOpenLibrary(json, limite = 5) {
  const docs = json && Array.isArray(json.docs) ? json.docs : [];

  return docs
    .map((d) => {
      if (!d) return null;
      const titulo = texto(d.title);
      const id = idDaChave(d.key);
      // Sem título não há o que mostrar; sem id não há o que catalogar
      // depois — a função do banco recusa registro sem id externo.
      if (!titulo || !id) return null;

      return {
        id,
        titulo,
        // ---------- e agora a contagem SERVE ----------
        // Ela entrava zerada, e o motivo estava escrito aqui: a coluna de
        // `livro` contava CAPÍTULO, e converter página em capítulo seria
        // inventar um número que ninguém disse.
        //
        // O dono mudou a unidade do tipo (`TIPOS.livro` agora é página,
        // ver helpers.js), então o campo que a Open Library já mandava
        // passou a ser exatamente o que o app quer. O número deixou de
        // ser uma conversão para virar o dado.
        //
        // É `median` porque uma obra tem várias edições, com paginação
        // diferente em cada uma — a mediana é o representante honesto de
        // "quantas páginas tem esse livro", e quem tiver a edição na mão
        // corrige no campo.
        total: paginas(d.number_of_pages_median),
        // Um livro que está no catálogo é um livro publicado. Não existe
        // aqui o "ainda saindo" de mangá e série.
        pub: "finalizada",
        capa: capaDe(d.cover_i),
        ano: Number(d.first_publish_year) || null,
        // A busca não traz descrição — ela só existe no detalhe da obra,
        // e buscá-la seria uma requisição POR SUGESTÃO a cada pausa de
        // digitação. A linha já trata sinopse vazia (ver o teste da
        // sugestão sem sinopse).
        sinopse: "",
        generos: generosDeAssuntos(d.subject),
        altTitles: [],
        adulto: false,
        ids: { openlibrary: id },
      };
    })
    .filter(Boolean)
    .slice(0, limite);
}
