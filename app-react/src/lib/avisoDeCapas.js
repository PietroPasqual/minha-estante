// ---------- o aviso de capas: a regra, sem React ----------
// A regra de QUAL estado mostrar fica aqui, pura; o hook que a liga à
// loja e ao "calar" mora em hooks/useAvisoDeCapas.js (lib/ não importa
// React — ver camadas.test.js).
//
// Ela saiu do `AvisoCapas` porque a `HomePage` precisa saber se o aviso
// está no ar para deixar a dica da `Tipbar` esperar: a tela abria com
// DUAS faixas tracejadas empilhadas antes da primeira obra.
export const CHAVE_AVISO_CAPAS = "estante:aviso-capas-off";

// A partir de quantas obras sem capa o aviso aparece. Uma ou duas é o
// normal de quem acabou de cadastrar à mão; a partir de três a estante
// já parece um mural de iniciais.
export const MINIMO_SEM_CAPA = 3;

// `"buscando"` (mostra o andamento), `"falta"` (oferece buscar) ou `null`
// (não há o que dizer). A busca em andamento passa na frente da
// contagem: quem tocou em "Buscar capas" quer ver o andamento mesmo que
// o número já tenha caído abaixo do mínimo. Calado, nada aparece.
export function estadoDoAvisoDeCapas({ calado, preenchendo, faltando }) {
  if (calado) return null;
  if (preenchendo) return "buscando";
  return faltando >= MINIMO_SEM_CAPA ? "falta" : null;
}
