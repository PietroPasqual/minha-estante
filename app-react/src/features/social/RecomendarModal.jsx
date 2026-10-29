import { useState } from "react";
import { useCampos } from "../../store/useCampos";
import { TETO_DO_RECADO } from "../../lib/recomendacao";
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
  // ---------- um recado junto ----------
  // Tocar no amigo enviava na hora, sem chance de dizer "assiste esse fim
  // de semana!". O recado é opcional: quem não escreve nada envia com um
  // toque, como antes.
  const [recado, setRecado] = useState("");

  return (
    <Modal onClose={fecharRecomendar} rotulo="Recomendar obra">
      <h2 className="display">Recomendar</h2>
      <p className="sub">
        Enviar <strong>{recomendando.name}</strong> no chat de qual amigo?
      </p>

      <div className="field">
        <label htmlFor="recomendar-recado">
          Recado <span className="label-hint">(opcional)</span>
        </label>
        <textarea
          id="recomendar-recado"
          rows={2}
          maxLength={TETO_DO_RECADO}
          value={recado}
          onChange={(e) => setRecado(e.target.value)}
          placeholder="Por que você está recomendando?"
        />
      </div>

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
              onClick={() => enviarRecomendacao(uid, recomendando, nome, recado)}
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
