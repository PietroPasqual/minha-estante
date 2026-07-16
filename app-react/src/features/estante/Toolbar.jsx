import { useStore } from "../../store/useStore";
import { TIPOS } from "../../lib/helpers";

// ---------- Barra de ferramentas ----------
// Busca + filtro de tipo + ordenação + contagem.
export default function Toolbar() {
  const { busca, setBusca, filtroTipo, setFiltroTipo, ordem, setOrdem, obras } = useStore();

  const totalCap = obras.reduce((s, o) => s + (o.chapter || 0), 0);

  return (
    <>
      <div className="toolbar">
        <input
          className="search"
          type="text"
          placeholder="Buscar nome, #tag ou pasta…"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </div>

      <div className="subbar">
        <select
          className="sort-select"
          value={filtroTipo}
          onChange={(e) => setFiltroTipo(e.target.value)}
        >
          <option value="">Todos os tipos</option>
          {Object.entries(TIPOS).map(([k, v]) => (
            <option key={k} value={k}>{v.emoji} {v.label}</option>
          ))}
        </select>

        <select
          className="sort-select"
          value={ordem}
          onChange={(e) => setOrdem(e.target.value)}
        >
          <option value="recentes">Recentes</option>
          <option value="nome">Nome</option>
          <option value="nota">Nota</option>
        </select>
      </div>

      <p className="contagem">
        {obras.length} obras · {totalCap} cap. lidos
      </p>
    </>
  );
}
