import Modal from "../../../components/Modal";

// ---------- "Descartar alterações?" ----------
// Os dois painéis de formulário (Sua conta e Segurança) perguntam isto
// antes de voltar ao índice com algo digitado e não salvo. É o
// `Modal.jsx` do app, e não `window.confirm`: o nativo não segue o tema,
// não anima como o resto, e no PWA instalado do Android aparece com a
// cara de outro programa.
//
// A ação de descartar fica à DIREITA e em vermelho, como o "Bloquear" e
// o "Apagar": é a que perde trabalho, então é a que precisa de leitura
// antes do toque. "Continuar editando" é o caminho de quem tocou na
// volta por engano — e o Escape e o toque fora fazem o mesmo.
export default function ConfirmarDescarte({ aoFicar, aoDescartar }) {
  return (
    <Modal onClose={aoFicar} className="pequeno" rotulo="Descartar alterações">
      <h2>Descartar alterações?</h2>
      <p>O que você mudou aqui ainda não foi salvo e vai se perder.</p>
      <div className="modal-actions">
        <button type="button" className="btn-ghost" onClick={aoFicar}>
          Continuar editando
        </button>
        <button type="button" className="btn-primary danger" onClick={aoDescartar}>
          Descartar
        </button>
      </div>
    </Modal>
  );
}
