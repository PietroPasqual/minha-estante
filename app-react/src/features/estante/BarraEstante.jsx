import { IconEtiqueta, IconPasta } from "../../components/Icons";
import "./estante.css";

// A mesma estrutura de busca, contagem e controles na estante e na demo.
export default function BarraEstante({
  busca,
  aoBuscar,
  aoAdicionar,
  campo,
  resumo,
  contagemNaAba = false,
  children,
}) {
  return (
    <div className="barra-trabalho">
      <div className="toolbar">
        <input
          className="search"
          type="search"
          ref={campo}
          aria-label="Buscar obra pelo nome"
          placeholder="Buscar nome, #tag ou pasta…"
          autoComplete="off"
          value={busca}
          onChange={(e) => aoBuscar(e.target.value)}
        />
        <button type="button" className="add-btn" onClick={aoAdicionar}>
          + Nova obra
        </button>
      </div>
      <div className="subbar">
        <span className={`mono${contagemNaAba ? " contagem-na-aba" : ""}`}>{resumo}</span>
        {children}
      </div>
    </div>
  );
}

export function BotaoFiltrosEstante({
  referencia,
  aberto,
  quantidade = 0,
  aoAbrir,
  id = "filtros-estante",
}) {
  return (
    <button
      type="button"
      id={id}
      ref={referencia}
      className={`stats-btn ${quantidade ? "on" : ""}`}
      onClick={aoAbrir}
      aria-expanded={aberto}
      aria-haspopup="dialog"
    >
      <IconEtiqueta aria-hidden="true" />
      <span className="btn-txt">Filtros</span>
      {quantidade > 0 && <span className="con-badge">{quantidade}</span>}
    </button>
  );
}

// Pastas ficava dentro do "⋯ Mais" (e, no PC, entre os atalhos do rail).
// Ao lado de Filtros, ela está à vista na mesma barra em todas as larguras.
export function BotaoPastasEstante({ aberto, aoAbrir }) {
  return (
    <button
      type="button"
      className="stats-btn botao-pastas"
      onClick={aoAbrir}
      aria-expanded={aberto}
      aria-haspopup="dialog"
    >
      <IconPasta aria-hidden="true" />
      <span className="btn-txt">Pastas</span>
    </button>
  );
}

export function BotaoArquivoEstante({ ativo, aoAlternar }) {
  return (
    <button
      type="button"
      className={`stats-btn ${ativo ? "on" : ""}`}
      aria-pressed={ativo}
      onClick={aoAlternar}
    >
      Arquivadas
    </button>
  );
}
