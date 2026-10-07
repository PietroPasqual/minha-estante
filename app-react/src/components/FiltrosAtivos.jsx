import { contarFiltros } from "../lib/filtros";
import { TIPOS } from "../lib/helpers";

export default function FiltrosAtivos({ modelo, id = "tagbar" }) {
  const {
    tagsAtivas,
    alternarTag,
    notaMin,
    setNotaMin,
    limparFiltros,
    filtroTipo,
    setFiltroTipo,
    busca,
    setBusca,
  } = modelo;
  const ativos = contarFiltros({ tipo: filtroTipo, tags: tagsAtivas, notaMin, busca });
  if (!ativos) return null;

  // Um chip por filtro ligado. O `✕` não é decoração: o chip inteiro é o
  // botão que desliga aquele filtro, e o nome acessível diz isso por
  // extenso — "Remover o filtro …" —, porque "mangá ✕" sozinho não
  // explica o que o toque vai fazer.
  const chip = (chave, rotulo, desligar) => (
    <button
      type="button"
      key={chave}
      className="tagchip on"
      onClick={desligar}
      aria-label={`Remover o filtro ${rotulo}`}
    >
      <span className="filtro-rotulo">{rotulo}</span> <span aria-hidden="true">✕</span>
    </button>
  );

  return (
    <div className="tagbar" id={id} aria-label="Filtros ativos">
      {busca.trim() && chip("busca", `"${busca.trim()}"`, () => setBusca(""))}
      {filtroTipo && chip("tipo", TIPOS[filtroTipo]?.label || filtroTipo, () => setFiltroTipo(""))}
      {tagsAtivas.map((t) => chip(`tag-${t}`, `#${t}`, () => alternarTag(t)))}
      {notaMin > 0 && chip("nota", `★ ${notaMin}+`, () => setNotaMin(0))}

      {/* Só com dois ou mais: com um filtro só, "limpar 1 filtro" é o
          mesmo toque que o ✕ do chip ao lado, com o dobro de palavras. */}
      {ativos > 1 && (
        <button type="button" className="tagchip tagchip-limpar" onClick={limparFiltros}>
          ✕ limpar {ativos} filtros
        </button>
      )}
    </div>
  );
}
