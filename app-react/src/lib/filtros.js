// ---------- Filtros da estante ----------
// Função pura: recebe as obras e os critérios, devolve a lista final.
// Fica fora dos componentes para poder ser testada sem tela nem banco.

const texto = (s) => String(s || "").toLowerCase();

import { estaArquivada } from "./arquivo";

export function filtrarObras(obras, criterios = {}) {
  const {
    aba = "todos",
    busca = "",
    tipo = "",
    tags = [],
    modoTag = "e",     // "e" = precisa ter todas | "ou" = basta uma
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

  // tipo de mídia
  if (tipo) r = r.filter((o) => (o.tipo || "manga") === tipo);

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
  const q = texto(busca).trim();
  if (q) {
    const soTag = q.startsWith("#") ? q.slice(1) : null;
    r = r.filter((o) =>
      soTag
        ? (o.tags || []).some((t) => texto(t) === soTag)
        : texto(o.name).includes(q) ||
          (o.tags || []).some((t) => texto(t).includes(q)) ||
          texto(o.serie).includes(q)
    );
  }

  // ordenação
  if (ordem === "az") r.sort((a, b) => a.name.localeCompare(b.name));
  else if (ordem === "nota") r.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
  else if (ordem === "behind") {
    const atraso = (o) => (o.last_chapter ? Number(o.last_chapter) - Number(o.chapter || 0) : -1);
    r.sort((a, b) => atraso(b) - atraso(a));
  } else r.sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));

  return r;
}

// Quantos critérios estão ativos (para mostrar o "limpar filtros").
export function contarFiltros({ tipo = "", tags = [], notaMin = 0, busca = "" } = {}) {
  return (tipo ? 1 : 0) + tags.length + (notaMin > 0 ? 1 : 0) + (busca.trim() ? 1 : 0);
}
