import { useState } from "react";
import { useStore } from "../../store/useStore";
import { STATUS, statusLabel } from "../../lib/helpers";
import { opcoesDePasta } from "../../lib/hierarquiaPastas";
import "./estante.css";

// ---------- Ações em lote ----------
// Aparece quando há obras marcadas e some quando a seleção é limpa.
export default function BarraSelecao() {
  const selecionadas = useStore((s) => s.selecionadas);
  const limparSelecao = useStore((s) => s.limparSelecao);
  const aplicarEmLote = useStore((s) => s.aplicarEmLote);
  const arquivarSelecionadas = useStore((s) => s.arquivarSelecionadas);
  const pastas = useStore((s) => s.pastasHierarquicas);
  const pastasStatus = useStore((s) => s.pastasStatus);
  const moverObras = useStore((s) => s.moverObrasParaPasta);
  const [destino, setDestino] = useState("__escolher__");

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
        {pastasStatus === "disponivel" && (
          <label className="sel-pasta">
            <span className="sr-only">Mover obras para pasta</span>
            <select
              className="con-btn"
              value={destino}
              onChange={async (evento) => {
                const valor = evento.target.value;
                if (valor === "__escolher__") return;
                const ok = await moverObras(selecionadas, valor || null);
                if (!ok) setDestino("__escolher__");
              }}
            >
              <option value="__escolher__">Mover para pasta…</option>
              <option value="">Sem pasta</option>
              {opcoesDePasta(pastas).map((pasta) => (
                <option value={pasta.id} key={pasta.id}>{pasta.rotulo}</option>
              ))}
            </select>
          </label>
        )}
        {/* ---------- o ✕ não exclui nada ----------
            O usuário leu este botão como exclusão em lote: "não dá aviso
            caso eu clique em excluir". Exclusão em lote não existe em
            lugar nenhum do app — ele limpa a seleção e pronto.

            Mas ele era um ✕ vermelho, sem rótulo, no fim de uma fileira
            de sete ações. Não faltava aviso: faltava o botão parar de
            mentir. Botão que não destrói não pode ter a cor de destruir,
            e o rótulo por extenso é o que separa "saio do modo seleção"
            de "apago as obras marcadas" — o `aria-label` de antes só
            dizia isso a quem usa leitor de tela. */}
        <button className="con-btn sel-fechar" onClick={limparSelecao}>
          ✕ Cancelar
        </button>
      </span>
    </div>
  );
}
