import { lazy, Suspense, useState } from "react";
import { useStore } from "../../store/useStore";
import { adiar } from "../../lib/adiado";
import { STATUS, statusLabel } from "../../lib/helpers";
import "./estante.css";

const LoteOrganizar = lazy(() => adiar(() => import("./LoteOrganizar")));

// ---------- Ações em lote ----------
// Aparece quando há obras marcadas e some quando a seleção é limpa.
export default function BarraSelecao() {
  const selecionadas = useStore((s) => s.selecionadas);
  const limparSelecao = useStore((s) => s.limparSelecao);
  const aplicarEmLote = useStore((s) => s.aplicarEmLote);
  const arquivarSelecionadas = useStore((s) => s.arquivarSelecionadas);
  const [organizar, setOrganizar] = useState(null); // null | "pasta" | "tag"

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
        <button className="con-btn" onClick={() => setOrganizar("pasta")}>
          Pasta…
        </button>
        <button className="con-btn" onClick={() => setOrganizar("tag")}>
          #Tag…
        </button>
        <button className="con-btn" onClick={arquivarSelecionadas}>
          Arquivar
        </button>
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
      {organizar && (
        <Suspense fallback={null}>
          <LoteOrganizar modo={organizar} aoFechar={() => setOrganizar(null)} />
        </Suspense>
      )}
    </div>
  );
}
