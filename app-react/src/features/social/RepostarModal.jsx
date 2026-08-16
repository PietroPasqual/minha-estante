import { useState } from "react";
import { useStore } from "../../store/useStore";
import Modal from "../../components/Modal";
import FeedPostCorpo from "./FeedPostCorpo";
import { encontrarPalavrao, censurar } from "../../lib/moderacao";
// O CSS do social viaja no pedaço do social: cada porta adiada da
// feature importa a folha, e o Vite a entrega uma vez só.
import "./social.css";

const LIMITE = 280;

// ---------- Repostar, com ou sem citação ----------
// O botão "Citar" do rodapé do feed abre isto; o 🔁 simples (um toque,
// sem texto) nem passa por aqui — chama `repostar(atividadeId)` direto
// do FeedCard. As duas formas terminam na mesma ação do socialSlice:
// `legenda` vazia é o repost simples, preenchida é a citação (ver
// supabase/repost.sql).
//
// `info` chega pronto do FeedCard, do mesmo jeito que `comentandoEm` —
// já resolvido para o post ORIGINAL, nunca para uma linha de repost
// (não dá para citar um repost; cita-se o post de baixo dele).
export default function RepostarModal() {
  const repostarAberto = useStore((s) => s.repostarAberto);
  const fecharRepostar = useStore((s) => s.fecharRepostar);
  const repostar = useStore((s) => s.repostar);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const [texto, setTexto] = useState("");

  if (!repostarAberto) return null;
  const { atividadeId, ...corpo } = repostarAberto;

  const fechar = () => {
    setTexto("");
    fecharRepostar();
  };

  // O filtro trava ANTES de publicar, e de propósito não fecha o modal
  // nesse caso — a pessoa precisa poder corrigir o texto, e ele já teria
  // sumido da tela se `fechar()` rodasse aqui. Mesmo desenho de
  // NovoPostModal/LegendaModal/ComentariosModal.
  const enviar = () => {
    const palavrao = encontrarPalavrao(texto);
    if (palavrao) {
      mostrarToast(`Revise o texto: "${censurar(palavrao)}" não é permitido.`);
      return;
    }
    repostar(atividadeId, texto);
    fechar();
  };

  return (
    <Modal onClose={fechar} rotulo="Repostar">
      <h2 className="display">Repostar</h2>

      <div className="field">
        <label htmlFor="repost-texto">Adicione um comentário (opcional)</label>
        <textarea
          id="repost-texto"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="O que você achou disso?"
          maxLength={LIMITE}
          rows={3}
          autoFocus
        />
      </div>

      <div className="feed-post-aninhado">
        <FeedPostCorpo {...corpo} />
      </div>

      <div className="modal-actions">
        <button type="button" className="btn-ghost" onClick={fechar}>
          Cancelar
        </button>
        <button type="button" className="btn-fetch" onClick={enviar}>
          Repostar
        </button>
      </div>
    </Modal>
  );
}
