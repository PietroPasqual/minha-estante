import { useState } from "react";

// ---------- Cartão principal: avatar, nome, bio e atividade ----------
export default function ProfileHeroCard({ usuario }) {
  const [bioAberta, setBioAberta] = useState(false);
  const bioCurta = usuario.bio.length > 90 && !bioAberta
    ? usuario.bio.slice(0, 90).trimEnd() + "…"
    : usuario.bio;

  return (
    <section className="mal-card">
      <span className="mal-handle">Membro MAL</span>
      <div className="mal-hero-top">
        <div className="mal-avatar" aria-hidden="true">
          {usuario.nome.slice(0, 1).toUpperCase()}
        </div>
        <div>
          <h2 className="mal-hero-nome display">{usuario.nome}</h2>
          <span className="mal-badge-membro">
            <span>Membro MAL</span>
            <span>desde {usuario.joined}</span>
          </span>
        </div>
      </div>

      <p className="mal-bio">
        {bioCurta}
        {usuario.bio.length > 90 && (
          <button onClick={() => setBioAberta(!bioAberta)}>
            {bioAberta ? "ler menos" : "ler mais"}
          </button>
        )}
      </p>

      <div className="mal-activity mono">
        <div className="mal-activity-item">
          <span className="mal-activity-label">Entrou</span>
          <span className="mal-activity-value">{usuario.joined}</span>
        </div>
        <div className="mal-activity-item">
          <span className="mal-activity-label">Última vez online</span>
          <span className="mal-activity-value">{usuario.lastOnline}</span>
        </div>
        <div className="mal-activity-item">
          <span className="mal-activity-label">Comentários</span>
          <span className="mal-activity-value">{usuario.comentarios}</span>
        </div>
        <div className="mal-activity-item">
          <span className="mal-activity-label">Posts no fórum</span>
          <span className="mal-activity-value">{usuario.postsForum}</span>
        </div>
      </div>
    </section>
  );
}
