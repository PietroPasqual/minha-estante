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

const semAcento = (s) =>
  texto(s)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export function combinaComBusca(obra, busca, tagsDa = (o) => o.tags || []) {
  const q = texto(busca).trim();
  if (!q) return true;
  const soTag = q.startsWith("#") ? q.slice(1) : null;
  const tags = tagsDa(obra) || [];
  if (soTag) return tags.some((t) => texto(t) === soTag);
  const termo = semAcento(q);
  return (
    semAcento(obra.name).includes(termo) ||
    tags.some((t) => semAcento(t).includes(termo)) ||
    semAcento(obra.serie).includes(termo)
  );
}

export function toleranciaDaBusca(busca) {
  const q = texto(busca).trim();
  if (q.startsWith("#") || q.length < 5) return 0;
  return q.length < 9 ? 1 : 2;
}

export function distanciaNoTrecho(termo, alvo) {
  const n = termo.length;
  let antes = null;
  let ant = Array.from({ length: n + 1 }, (_, i) => i);
  let melhor = ant[n];
  for (let j = 1; j <= alvo.length; j++) {
    const atual = [0];
    for (let i = 1; i <= n; i++) {
      const igual = termo[i - 1] === alvo[j - 1];
      let custo = Math.min(ant[i] + 1, atual[i - 1] + 1, ant[i - 1] + (igual ? 0 : 1));
      if (antes && i > 1 && j > 1 && termo[i - 1] === alvo[j - 2] && termo[i - 2] === alvo[j - 1])
        custo = Math.min(custo, antes[i - 2] + 1);
      atual[i] = custo;
    }
    melhor = Math.min(melhor, atual[n]);
    antes = ant;
    ant = atual;
  }
  return melhor;
}

export function quaseCombina(obra, busca) {
  const limite = toleranciaDaBusca(busca);
  if (!limite) return false;
  const termo = semAcento(busca).trim();
  return [obra.name, obra.serie].some(
    (campo) => campo && distanciaNoTrecho(termo, semAcento(campo)) <= limite
  );
}

export function filtrarPorBusca(obras, busca, tagsDa) {
  if (!texto(busca).trim()) return obras;
  const exatas = obras.filter((o) => combinaComBusca(o, busca, tagsDa));
  if (exatas.length || !toleranciaDaBusca(busca)) return exatas;
  return obras.filter((o) => quaseCombina(o, busca));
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
  r = filtrarPorBusca(r, busca);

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
