import { useStore } from "../../store/useStore";
import { TIPOS, fmtChap } from "../../lib/helpers";
import { IconGrafico, IconDado } from "../../components/Icons";

// ---------- Busca, filtros e contagem ----------
export default function Toolbar() {
  const {
    busca, setBusca, filtroTipo, setFiltroTipo, ordem, setOrdem,
    obras, viewMode, ciclarView, abrirForm, abrirStats, abrirRoleta, pendentes, conferirNovidades, conferindo, mostrarArquivadas, alternarArquivadas, selecionarPrimeira, selecionadas,
  } = useStore();

  const totalCaps = obras.reduce((s, o) => s + (Number(o.chapter) || 0), 0);
  const proximo = { lista: "Grade", grade: "Compacto", compacto: "Quadro", kanban: "Lista" };
  const icone = { lista: "▦", grade: "≡", compacto: "▤", kanban: "☰" };

  return (
    <>
      <div className="toolbar">
        <input
          className="search"
          type="search"
          placeholder="Buscar nome, #tag ou pasta…"
          aria-label="Buscar obra pelo nome"
          autoComplete="off"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        <button className="add-btn" onClick={() => abrirForm(null)}>+ Nova obra</button>
      </div>

      <div className="subbar">
        <span className="mono">{obras.length} obras · {fmtChap(totalCaps)} cap. lidos</span>
        {pendentes > 0 && (
          <span className="fila-badge" title="Alterações aguardando conexão">
            {pendentes === 1 ? "1 pendente" : `${pendentes} pendentes`}
          </span>
        )}
        <span className="spacer" />
        <button className="stats-btn" onClick={ciclarView} title="Alternar visualização">
          {icone[viewMode]}<span className="btn-txt"> {proximo[viewMode]}</span>
        </button>
        <button
          className="stats-btn"
          title="Conferir se saíram capítulos novos"
          onClick={conferirNovidades}
          disabled={!!conferindo}
        >
          🔎<span className="btn-txt"> {conferindo ? `${conferindo.feitas}/${conferindo.total}` : "Novidades"}</span>
        </button>
        <button className="stats-btn" title="Sortear o que ler" onClick={abrirRoleta}>
          <IconDado /><span className="btn-txt"> Sortear</span>
        </button>
        <button className="stats-btn" title="Estatísticas" onClick={abrirStats}>
          <IconGrafico /><span className="btn-txt"> Stats</span>
        </button>
        <select
          className="sort-select"
          value={filtroTipo}
          onChange={(e) => setFiltroTipo(e.target.value)}
          title="Filtrar por tipo de mídia"
        >
          <option value="">Todos os tipos</option>
          {Object.entries(TIPOS).map(([k, v]) => (
            <option value={k} key={k}>{v.emoji} {v.label}</option>
          ))}
        </select>
        <span className="ordenar-wrap">
          <button
          className={`stats-btn ${selecionadas.length ? "on" : ""}`}
          onClick={selecionarPrimeira}
          title="Selecionar várias obras"
        >
          ☑️<span className="btn-txt"> Selecionar</span>
        </button>
        <button
          className={`stats-btn ${mostrarArquivadas ? "on" : ""}`}
          onClick={alternarArquivadas}
          title={mostrarArquivadas ? "Voltar para a estante" : "Ver obras arquivadas"}
        >
          📦<span className="btn-txt"> {mostrarArquivadas ? "Estante" : "Arquivo"}</span>
        </button>
        <label htmlFor="sort">Ordenar:</label>
          <select id="sort" className="sort-select" value={ordem} onChange={(e) => setOrdem(e.target.value)}>
            <option value="recent">Recentes</option>
            <option value="behind">Atrasados</option>
            <option value="az">A–Z</option>
          </select>
        </span>
      </div>
    </>
  );
}
