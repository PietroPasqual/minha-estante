import { useStore } from "../../store/useStore";
import { STATUS, statusLabel } from "../../lib/helpers";

// ---------- Ações em lote ----------
// Aparece quando há obras marcadas e some quando a seleção é limpa.
export default function BarraSelecao() {
  const selecionadas = useStore((s) => s.selecionadas);
  const limparSelecao = useStore((s) => s.limparSelecao);
  const aplicarEmLote = useStore((s) => s.aplicarEmLote);
  const arquivarSelecionadas = useStore((s) => s.arquivarSelecionadas);

  if (!selecionadas.length) return null;

  const n = selecionadas.length;
  return (
    <div className="barra-selecao">
      <span className="sel-conta display">{n}</span>
      <span className="sel-txt">{n === 1 ? "obra marcada" : "obras marcadas"}</span>

      <span className="sel-acoes">
        {Object.keys(STATUS).map((k) => (
          <button
            key={k}
            className="con-btn"
            onClick={() => aplicarEmLote({ status: k }, "status")}
            title={`Mover para ${statusLabel({ tipo: "manga" }, k)}`}
          >
            {statusLabel({ tipo: "manga" }, k)}
          </button>
        ))}
        <button className="con-btn" onClick={() => aplicarEmLote({ favorite: true }, "favorito")}>
          ★
        </button>
        <button className="con-btn" onClick={arquivarSelecionadas}>
          Arquivar
        </button>
        <button
          className="con-btn sel-fechar"
          onClick={limparSelecao}
          aria-label="Cancelar seleção"
        >
          ✕
        </button>
      </span>
    </div>
  );
}
