import { IconChevronBaixo, IconChevronCima } from "./Icons";

// ---------- Cabeçalho de bloco ----------
// A peça que traz a organização POR BLOCOS para o Estanty: um título,
// uma linha curta de contexto, o controle daquele bloco ao lado do
// título — e não numa barra global longe dele — e o botão de recolher.
//
// ---------- por que o controle mora aqui, e não numa barra global ----------
// A estante tem hoje UMA barra de trabalho (`.subbar`) que carrega o
// filtro de tipo, a ordenação, o modo de visualização e a contagem, para
// a lista inteira. Funciona porque só existe uma lista. No Perfil, que
// tem nove blocos de naturezas diferentes, o mesmo arranjo obrigaria uma
// barra por bloco ou um controle que não descreve o que está embaixo
// dele. Cabeçalho com o controle DENTRO resolve os dois casos com uma
// peça só.
//
// ---------- e por que o recolher é controlado de fora ----------
// Quem recolhe um bloco quer que ele continue recolhido na próxima
// visita. Guardar esse estado aqui dentro o perderia a cada remontagem,
// e a decisão de persistir (ou não) é de quem usa — a loja sabe, este
// componente não.
//
// Sem `onAlternar` não há botão: um bloco que não recolhe não ganha um
// controle morto no canto.
export default function CabecalhoSecao({
  titulo,
  subtitulo,
  id,
  nivel = 2,
  recolhido = false,
  onAlternar,
  children,
}) {
  const Titulo = `h${nivel}`;
  const idTitulo = id ? `${id}-titulo` : undefined;
  const idCorpo = id ? `${id}-corpo` : undefined;

  return (
    <div className="cab-secao">
      <div className="cab-secao-texto">
        <Titulo className="cab-secao-titulo" id={idTitulo}>
          {titulo}
        </Titulo>
        {/* Uma linha, e curta. O subtítulo aqui é contexto — "12 obras",
            "desde março" —, não descrição: descrição longa empurra o
            conteúdo do bloco para fora da primeira dobra, que é
            exatamente o que a organização por blocos existe para
            evitar. */}
        {subtitulo && <p className="cab-secao-sub">{subtitulo}</p>}
      </div>

      {/* O slot. Recebe um `Segmentado`, um botão de ação, um link — o
          que aquele bloco precisa. Fica ao lado do título e antes do
          recolher, que é a ordem de leitura: o que é, o que dá para
          escolher, e por último some. */}
      {children && <div className="cab-secao-controle">{children}</div>}

      {onAlternar && (
        <button
          type="button"
          className={`cab-secao-recolher ${recolhido ? "recolhido" : ""}`}
          onClick={onAlternar}
          aria-expanded={!recolhido}
          aria-controls={idCorpo}
        >
          {/* O ícone é `aria-hidden` e o nome vem do texto fora da tela:
              uma seta sozinha como nome acessível deixaria o botão sem
              dizer o que ele abre. É a mesma receita do `.sr-only` do
              BottomNav e do rail recolhido. */}
          {recolhido ? (
            <IconChevronBaixo aria-hidden="true" />
          ) : (
            <IconChevronCima aria-hidden="true" />
          )}
          <span className="sr-only">{recolhido ? `Mostrar ${titulo}` : `Recolher ${titulo}`}</span>
        </button>
      )}
    </div>
  );
}
