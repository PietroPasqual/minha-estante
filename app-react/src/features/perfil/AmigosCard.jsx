import { useEffect } from "react";
import { useStore } from "../../store/useStore";
import * as social from "../../services/socialService";
import { IconChatBalao, IconLivroFechado } from "../../components/Icons";

// ---------- Amigos reais, com ações de estante e chat ----------
export default function AmigosCard() {
  const {
    user, amizades, nomes, carregarSocial, abrirEstanteAmigo, abrirChat, naoLidas, abrirRanking,
  } = useStore();

  useEffect(() => { carregarSocial(); }, [carregarSocial]);

  const meuId = user?.id;
  const aceitos = amizades.filter((a) => a.status === "aceita");
  const nomeDe = (uid) => (nomes[uid] && nomes[uid].nome) || "Leitor";

  return (
    <section className="perfil-card">
      <span className="perfil-handle">Amigos</span>
      <div className="perfil-card-head">
        <h3 className="perfil-section-title display">Amigos {aceitos.length > 0 && `(${aceitos.length})`}</h3>
        {aceitos.length > 0 && (
          <button className="perfil-pill" onClick={abrirRanking}>🏆 Ver ranking</button>
        )}
      </div>

      {aceitos.length === 0 ? (
        <p className="perfil-empty">Nenhum amigo ainda — adicione alguém pelo @nick na aba Social.</p>
      ) : (
        <div className="perfil-friends">
          {aceitos.map((a) => {
            const uid = social.outroLado(a, meuId);
            const nome = nomeDe(uid);
            return (
              <div className="perfil-friend-card" key={a.id}>
                <div className="perfil-avatar-circle perfil-avatar-sm" aria-hidden="true">
                  {nome.slice(0, 1).toUpperCase()}
                </div>
                <div className="perfil-friend-info">
                  <span className="perfil-friend-nome">{nome}</span>
                </div>
                <div className="perfil-friend-actions">
                  <button className="perfil-pill social" onClick={() => abrirEstanteAmigo(uid, nome)}>
                    <IconLivroFechado /> Ver estante
                  </button>
                  <button
                    className={`perfil-pill ${naoLidas.includes(uid) ? "pulsa" : ""}`}
                    onClick={() => abrirChat("amigo", uid, nome)}
                    aria-label={`Conversar com ${nome}`}
                  >
                    <IconChatBalao />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
