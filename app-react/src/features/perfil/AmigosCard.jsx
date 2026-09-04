import { useEffect } from "react";
import { useStore } from "../../store/useStore";
import * as social from "../../services/socialService";
import { IconPerfil, IconTrofeu } from "../../components/Icons";

// ---------- Amigos reais: foto, nome e um atalho pro perfil ----------
// Só "ver perfil": conversar e ver a estante são coisas da aba Social,
// e aqui o cartão é uma vitrine, não um painel de controle.
export default function AmigosCard() {
  const user = useStore((s) => s.user);
  const amizades = useStore((s) => s.amizades);
  const nomes = useStore((s) => s.nomes);
  const carregarSocial = useStore((s) => s.carregarSocial);
  const abrirPerfilAmigo = useStore((s) => s.abrirPerfilAmigo);
  const abrirRanking = useStore((s) => s.abrirRanking);

  useEffect(() => {
    carregarSocial();
  }, [carregarSocial]);

  const meuId = user?.id;
  const aceitos = amizades.filter((a) => a.status === "aceita");
  const nomeDe = (uid) => (nomes[uid] && nomes[uid].nome) || "Leitor";

  return (
    <section className="perfil-card perfil-acervo">
      <span className="perfil-handle">Amigos</span>
      <div className="perfil-card-head">
        <h3 className="perfil-section-title display">
          Quem você acompanha {aceitos.length > 0 && `(${aceitos.length})`}
        </h3>
        {aceitos.length > 0 && (
          <button className="perfil-pill" onClick={abrirRanking}>
            <IconTrofeu /> Ver ranking
          </button>
        )}
      </div>

      {aceitos.length === 0 ? (
        <p className="perfil-empty">
          Nenhum amigo ainda — adicione alguém pelo @nick na aba Social.
        </p>
      ) : (
        <div className="perfil-friends">
          {aceitos.map((a) => {
            const uid = social.outroLado(a, meuId);
            const nome = nomeDe(uid);
            const avatarUrl = nomes[uid]?.avatarUrl;
            return (
              <div className="perfil-friend-card" key={a.id}>
                <div className="perfil-avatar-circle perfil-avatar-sm" aria-hidden="true">
                  {avatarUrl ? <img src={avatarUrl} alt="" /> : nome.slice(0, 1).toUpperCase()}
                </div>
                <div className="perfil-friend-info">
                  <span className="perfil-friend-nome">{nome}</span>
                </div>
                <div className="perfil-friend-actions">
                  <button
                    className="perfil-pill social"
                    onClick={() => abrirPerfilAmigo(uid, nome)}
                  >
                    <IconPerfil /> Ver perfil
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
