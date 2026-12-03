import { nomeDeGenero } from "../../lib/generos";
import { semRepetir } from "../../lib/tags";

// ---------- o gráfico vira porta da estante ----------
// As barras eram vitrine: dava para ver que "seinen" é o gênero mais
// lido, mas não para ver QUAIS obras são essas. Tocar numa barra fecha as
// estatísticas e abre a estante com o filtro correspondente — começando
// de filtros limpos, para o resultado ser exatamente o que a barra diz.

// As tags cruas que viram aquele gênero na estatística: "Ação", "acao" e
// "ação" são um gênero só lá, e o filtro tem de pegar as três.
//
// Sem repetir pela régua das TAGS, e não por um `Set` de grafia exata:
// "Ação", "ação" e "acao" já são um filtro só (lib/tags.js), e ligar as
// três, uma depois da outra, desligaria na segunda o que a primeira
// acabou de ligar. Entra mais de uma só quando é outra TAG do mesmo
// gênero — "Action", em inglês, é "Ação" para a estatística.
export const tagsDoGenero = (obras, genero) =>
  semRepetir(
    (obras || []).flatMap((o) => (o.tags || []).filter((t) => nomeDeGenero(t) === genero))
  );

export function irParaEstante(store, { tags = [], notaMin = 0 }) {
  const s = store.getState();
  s.fecharStats();
  s.limparFiltros();
  s.setSecao("lib");
  s.setAba("todos");
  if (tags.length) {
    s.setModoTag("ou");
    for (const t of tags) s.alternarTag(t);
  }
  if (notaMin) s.setNotaMin(notaMin);
}
