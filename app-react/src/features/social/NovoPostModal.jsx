import { useState } from "react";
import { useStore } from "../../store/useStore";
import Modal from "../../components/Modal";
import { encontrarPalavrao, censurar } from "../../lib/moderacao";
// O CSS do social viaja no pedaço do social: cada porta adiada da
// feature importa a folha, e o Vite a entrega uma vez só.
import "./social.css";

const LIMITE = 280;

// ---------- Compositor de um post livre ----------
// O botão "Publicar" do feed — ao contrário de todo outro post do app,
// este não nasce de mudar o status de uma obra. É a diferença entre
// `criarPost` (socialSlice) e `publicarComLegenda`/`salvarResenha`
// (estanteSlice): não há "evento que já aconteceu" esperando um
// complemento, então fechar sem publicar aqui NÃO publica nada — o
// oposto do LegendaModal, que já tem um post garantido por trás.
export default function NovoPostModal() {
  const novoPostAberto = useStore((s) => s.novoPostAberto);
  const fecharNovoPost = useStore((s) => s.fecharNovoPost);
  const criarPost = useStore((s) => s.criarPost);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const [texto, setTexto] = useState("");

  if (!novoPostAberto) return null;

  const fechar = () => {
    setTexto("");
    fecharNovoPost();
  };

  const podePublicar = texto.trim().length > 0;

  // O filtro trava ANTES de publicar, e de propósito não fecha o modal
  // nesse caso — a pessoa precisa poder corrigir o texto, e ele já teria
  // sumido da tela se `fechar()` rodasse aqui.
  const publicar = () => {
    if (!podePublicar) return;
    const palavrao = encontrarPalavrao(texto);
    if (palavrao) {
      mostrarToast(`Revise o texto: "${censurar(palavrao)}" não é permitido.`);
      return;
    }
    criarPost(texto);
    fechar();
  };

  return (
    <Modal onClose={fechar} rotulo="Publicar no feed">
      <h2 className="display">Publicar</h2>

      <div className="field">
        <label htmlFor="post-texto">O que você quer contar?</label>
        <textarea
          id="post-texto"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Fale sobre uma leitura, uma resenha, ou qualquer coisa…"
          maxLength={LIMITE}
          rows={4}
          autoFocus
        />
      </div>

      <div className="modal-actions">
        <button type="button" className="btn-ghost" onClick={fechar}>
          Cancelar
        </button>
        <button type="button" className="btn-fetch" disabled={!podePublicar} onClick={publicar}>
          Publicar
        </button>
      </div>
    </Modal>
  );
}
