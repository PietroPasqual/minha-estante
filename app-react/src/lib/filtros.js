// ---------- Filtros da estante ----------
// Função pura: recebe as obras e os critérios, devolve a lista final.
// Fica fora dos componentes para poder ser testada sem tela nem banco.

const texto = (s) => String(s || "").toLowerCase();

import { estaArquivada } from "./arquivo";

// A lista e as ações da estante usam os mesmos critérios da loja.
export function criteriosDaEstante({
  aba,
  busca,
  filtroTipo,
  tagsAtivas,
  modoTag,
  notaMin,
  ordem,
  mostrarArquivadas,
}) {
  return {
    aba,
    busca,
    tipo: filtroTipo,
    tags: tagsAtivas,
    modoTag,
    notaMin,
    ordem,
    mostrarArquivadas,
  };
}

// ---------- a regra da busca, sozinha ----------
// Ela saiu de dentro do `filtrarObras` para a estante PÚBLICA poder usar
// a mesma coisa. Repetir "nome, #tag ou pasta" numa segunda tela seria
// duas regras para o mesmo botão: a primeira vez que alguém mudasse uma
// delas, a outra ficaria para trás sem ninguém notar.
//
// `#alguma` procura a tag EXATA; sem `#`, procura pedaço de nome, de tag
// ou de pasta.
//
// `tagsDa` existe por causa da tag reservada `_arquivada`. Na estante
// privada ela é buscável e isso é irrelevante — são as suas obras, e a
// tela de Arquivo é justamente onde elas aparecem. Na pública, buscar
// nas tags cruas deixaria um estranho digitar `_arquivada` e encontrar o
// que o dono escondeu. Lá se passa o `tagsVisiveis`.
// ---------- os dois grupos do filtro rápido ----------
// Quem acompanha seis mídias misturadas filtra por "o que se lê" e "o que
// se assiste" tão seguido quanto por status. Os grupos são valores do
// MESMO `filtroTipo` (um tipo só ou um destes nomes), então o painel de
// filtros, a contagem de filtros e a preferência guardada no aparelho
// continuam valendo sem um segundo campo.
export const GRUPOS_DE_MIDIA = {
  leitura: ["manga", "livro"],
  video: ["anime", "serie", "dorama", "filme"],
};

// ---------- por que "Ler" e "Assistir" ----------
// "Leitura" e "Vídeo" eram dois substantivos de natureza diferente (um é
// o ato, o outro é o formato), e "Vídeo" soa a YouTube — não a anime,
// série e filme. Os verbos são os do próprio app (`verbo` em TIPOS:
// "Lendo", "Vendo") e respondem à pergunta que a pessoa faz: o que eu
// leio, o que eu assisto. O `titulo` diz o que cada um traz.
//
// Os ids (`leitura`, `video`) NÃO mudam: são o que a preferência guardada
// no aparelho e o filtro da loja já usam.
export const OPCOES_DE_MIDIA = [
  { id: "", rotulo: "Tudo" },
  { id: "leitura", rotulo: "Ler", titulo: "Mangá, manhwa e livros" },
  { id: "video", rotulo: "Assistir", titulo: "Anime, séries, doramas e filmes" },
];

// O rótulo do filtro ativo (o chip da barra), mais descritivo que o do
// seletor: sozinho, "Ler" não diz do que se trata.
export const ROTULO_DO_GRUPO = {
  leitura: "Mangás e livros",
  video: "Anime, séries e filmes",
};

export function combinaComBusca(obra, busca, tagsDa = (o) => o.tags || []) {
  const q = texto(busca).trim();
  if (!q) return true;
  const soTag = q.startsWith("#") ? q.slice(1) : null;
  const tags = tagsDa(obra) || [];
  return soTag
    ? tags.some((t) => texto(t) === soTag)
    : texto(obra.name).includes(q) ||
        tags.some((t) => texto(t).includes(q)) ||
        texto(obra.serie).includes(q);
}

export function filtrarObras(obras, criterios = {}) {
  const {
    aba = "todos",
    busca = "",
    tipo = "",
    tags = [],
    modoTag = "e", // "e" = precisa ter todas | "ou" = basta uma
    notaMin = 0,
    ordem = "recent",
    mostrarArquivadas = false,
  } = criterios;

  let r = [...obras];

  // arquivadas ficam fora da lista, a não ser que você peça para ver
  r = mostrarArquivadas ? r.filter(estaArquivada) : r.filter((o) => !estaArquivada(o));

  // aba
  if (aba === "favoritos") r = r.filter((o) => o.favorite);
  else if (aba !== "todos") r = r.filter((o) => o.status === aba);

  // tipo de mídia — um tipo, ou um GRUPO deles (ver GRUPOS_DE_MIDIA)
  if (tipo) {
    const aceitos = GRUPOS_DE_MIDIA[tipo] || [tipo];
    r = r.filter((o) => aceitos.includes(o.tipo || "manga"));
  }

  // tags combinadas
  if (tags.length) {
    r = r.filter((o) => {
      const dela = (o.tags || []).map(texto);
      return modoTag === "ou"
        ? tags.some((t) => dela.includes(texto(t)))
        : tags.every((t) => dela.includes(texto(t)));
    });
  }

  // nota mínima
  if (notaMin > 0) r = r.filter((o) => Number(o.rating) >= notaMin);

  // busca por nome, #tag ou pasta
  if (texto(busca).trim()) r = r.filter((o) => combinaComBusca(o, busca));

  // ordenação
  if (ordem === "az") r.sort((a, b) => a.name.localeCompare(b.name));
  else if (ordem === "nota") r.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
  else if (ordem === "behind") {
    const atraso = (o) => (o.last_chapter ? Number(o.last_chapter) - Number(o.chapter || 0) : -1);
    r.sort((a, b) => atraso(b) - atraso(a));
  } else {
    // ---------- favorito primeiro, e só nesta ordenação ----------
    // Pedido do dono: "na estante tem que deixar os favoritos no topo".
    // Aqui, e não nas outras três, porque foi o que ele escolheu quando
    // perguntado — e porque as outras três são ordens que a pessoa PEDE
    // explicitamente: quem escolhe A–Z quer o alfabeto, e ver cinco
    // favoritos na frente do "A" seria a lista desobedecendo.
    //
    // A estrela é o único critério que sobe: dentro dos favoritos, e
    // dentro do resto, continua valendo a data — é a mesma lista de
    // sempre, cortada em duas.
    //
    // A aba "Favoritos" não muda nada com isto (lá todos são
    // favoritos), e a pasta acompanha sozinha: ela entra na posição da
    // primeira obra dela (ver lib/pastas.js), então uma pasta com
    // favorito dentro sobe junto.
    const estrela = (o) => (o.favorite ? 1 : 0);
    r.sort((a, b) => estrela(b) - estrela(a) || new Date(b.updated_at) - new Date(a.updated_at));
  }

  return r;
}

// Quantos critérios estão ativos (para mostrar o "limpar filtros").
export function contarFiltros({ tipo = "", tags = [], notaMin = 0, busca = "" } = {}) {
  return (tipo ? 1 : 0) + tags.length + (notaMin > 0 ? 1 : 0) + (busca.trim() ? 1 : 0);
}
