import { useState } from "react";
import { useStore } from "../../store/useStore";
import Modal from "../../components/Modal";
import { encontrarPalavrao, censurar } from "../../lib/moderacao";

const LIMITE = 280;

// ---------- Legenda opcional do post ----------
// Abre quando alguém toca em "Adicionar legenda" no toast que aparece ao
// marcar uma obra como lendo ou finalizada pelo <select> do card (ver
// `publicarComLegenda` no estanteSlice). É a ÚNICA chance de comentar
// esse post: não existe como editá-lo depois — não há policy de UPDATE
// em atividades.sql, de propósito.
//
// Toda saída SEM legenda pendente publica, inclusive fechar sem
// escrever nada (ESC, clique fora, arrastar para baixo): o post já ia
// sair sem legenda antes deste recurso existir, e fechar o modal não
// pode fazê-lo sumir.
export default function LegendaModal() {
  const legendaAberto = useStore((s) => s.legendaAberto);
  const fecharLegenda = useStore((s) => s.fecharLegenda);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const [texto, setTexto] = useState("");

  if (!legendaAberto) return null;
  const { frase, onPublicar } = legendaAberto;

  // O filtro trava ANTES de publicar, e de propósito não fecha o modal
  // nesse caso — sem legenda nenhuma (comTexto false, ou "Publicar sem
  // legenda") não há o que checar, e sempre publica; só o texto escrito
  // passa pelo filtro.
  const publicar = (comTexto) => {
    const limpo = comTexto ? texto.trim() : "";
    const palavrao = limpo && encontrarPalavrao(limpo);
    if (palavrao) {
      mostrarToast(`Revise o texto: "${censurar(palavrao)}" não é permitido.`);
      return;
    }
    onPublicar(limpo || null);
    fecharLegenda();
  };

  return (
    <Modal onClose={() => publicar(false)} rotulo="Adicionar legenda ao post">
      <h2 className="display">{frase}</h2>
      <p className="sub">Quer contar mais alguma coisa nesse post?</p>

      <div className="field">
        <label htmlFor="legenda-texto">Legenda (opcional)</label>
        <textarea
          id="legenda-texto"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Ex.: finalmente terminei essa!"
          maxLength={LIMITE}
          rows={3}
          autoFocus
        />
      </div>

      <div className="modal-actions">
        <button type="button" className="btn-ghost" onClick={() => publicar(false)}>
          Publicar sem legenda
        </button>
        <button type="button" className="btn-fetch" onClick={() => publicar(true)}>
          Publicar
        </button>
      </div>
    </Modal>
  );
}
