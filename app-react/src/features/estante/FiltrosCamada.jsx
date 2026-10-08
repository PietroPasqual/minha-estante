import { useCampos } from "../../store/useCampos";
import { useObrasFiltradas } from "../../hooks/useObrasFiltradas";
import PainelFiltros from "./PainelFiltros";

// ---------- Todos os filtros, num lugar só ----------
// Eles moravam em três lugares diferentes: o tipo de mídia e a ordenação
// em dois `<select>` no fim da `.subbar`, as tags e a nota mínima num
// painel que se abria dentro da `Tagbar`, e o modo E/OU escondido dentro
// desse painel. Três controles da mesma pergunta — "o que eu quero ver?"
// — em três gramáticas visuais e três lugares da tela.
//
// No celular era pior: a `.subbar` empilhava seis controles antes da
// primeira obra, e os dois `<select>` dividiam a linha com a contagem, o
// aviso de fila e dois botões.
//
// ---------- por que uma `Camada`, e nos DOIS tamanhos ----------
// A `Camada` é folha no celular e popover ancorado no PC. Manter os
// controles inline no PC e em camada no celular daria duas barras de
// trabalho diferentes para o mesmo app — e o documento pede o contrário:
// que busca, abas, tags, ordenar e visualização leiam como um
// instrumento só.
//
// ---------- escolher já FILTRA; o botão só fecha ----------
// Não há "aplicar" que confirme nada: cada escolha escreve na loja na
// hora, e a estante embaixo já responde. Um "aplicar" de verdade
// exigiria um segundo estado de filtro (o escolhido e o valendo), que é
// estado duplicado — e a primeira divergência entre os dois é um filtro
// que a pessoa acha que ligou e não ligou.
//
// O que o botão faz é dizer QUANTO sobrou antes de fechar, que é a
// pergunta que a pessoa tem na mão ao mexer num filtro.
export default function FiltrosCamada({ onFechar, ancora }) {
  const {
    obras,
    filtroTipo,
    setFiltroTipo,
    ordem,
    setOrdem,
    tagsAtivas,
    alternarTag,
    modoTag,
    setModoTag,
    notaMin,
    setNotaMin,
    limparFiltros,
  } = useCampos(
    "obras",
    "filtroTipo",
    "setFiltroTipo",
    "ordem",
    "setOrdem",
    "tagsAtivas",
    "alternarTag",
    "modoTag",
    "setModoTag",
    "notaMin",
    "setNotaMin",
    "limparFiltros"
  );

  const lista = useObrasFiltradas();
  return (
    <PainelFiltros
      onFechar={onFechar}
      ancora={ancora}
      quantidade={lista.length}
      modelo={{
        obras,
        filtroTipo,
        setFiltroTipo,
        ordem,
        setOrdem,
        tagsAtivas,
        alternarTag,
        modoTag,
        setModoTag,
        notaMin,
        setNotaMin,
        limparFiltros,
      }}
    />
  );
}
