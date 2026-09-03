import { useCampos } from "../../store/useCampos";
import Modal from "../../components/Modal";
import { outroLado } from "../../services/socialService";
// O CSS do social viaja no pedaço do social: cada porta adiada da
// feature importa a folha, e o Vite a entrega uma vez só.
import "./social.css";

// ---------- Recomendar obra para um amigo ----------
// Manda a obra como mensagem no chat, com a sua nota e o link.
export default function RecomendarModal() {
  const { user, amizades, nomes, recomendando, fecharRecomendar, enviarRecomendacao } = useCampos(
    "user",
    "amizades",
    "nomes",
    "recomendando",
    "fecharRecomendar",
    "enviarRecomendacao"
  );
  const amigos = amizades.filter((a) => a.status === "aceita");

  return (
    <Modal onClose={fecharRecomendar} rotulo="Recomendar obra">
      <h2 className="display">Recomendar</h2>
      <p className="sub">
        Enviar <strong>{recomendando.name}</strong> no chat de qual amigo?
      </p>

      <div className="conexoes">
        {/* sem amigos a lista ficava só um vazio silencioso embaixo da
            pergunta "de qual amigo?" */}
        {amigos.length === 0 && (
          <p className="con-vazio">
            Você ainda não tem amigos para recomendar. Adicione alguém pelo @nick na aba Social.
          </p>
        )}
        {amigos.map((a) => {
          const uid = outroLado(a, user.id);
          const nome = (nomes[uid] && nomes[uid].nome) || "Leitor";
          return (
            <button
              key={uid}
              className="con-item con-escolha"
              onClick={() => enviarRecomendacao(uid, recomendando, nome)}
            >
              <span className="ini display">{(nome.trim()[0] || "?").toUpperCase()}</span>
              <span className="con-nome">{nome}</span>
              <span className="con-btn">Enviar →</span>
            </button>
          );
        })}
      </div>

      <div className="modal-actions">
        <button type="button" className="btn-ghost" onClick={fecharRecomendar}>
          Cancelar
        </button>
      </div>
    </Modal>
  );
}
