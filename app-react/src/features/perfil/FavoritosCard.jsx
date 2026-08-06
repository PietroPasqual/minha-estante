import { useStore } from "../../store/useStore";
import { estaArquivada } from "../../lib/arquivo";

// ---------- Obras favoritas — toque para abrir e editar ----------
export default function FavoritosCard({ obras }) {
  const abrirForm = useStore((s) => s.abrirForm);
  const favoritas = obras.filter((o) => o.favorite && !estaArquivada(o));

  return (
    <section className="perfil-card">
      <span className="perfil-handle verde">Favoritos</span>
      <h3 className="perfil-section-title display">Obras favoritas</h3>

      {favoritas.length === 0 ? (
        <p className="perfil-empty">
          Toque na ★ de qualquer obra da sua estante para ela aparecer aqui.
        </p>
      ) : (
        <div className="perfil-fav-grid">
          {favoritas.map((o) => (
            <button
              className="perfil-fav-item"
              key={o.id}
              onClick={() => abrirForm(o)}
              title={`Editar ${o.name}`}
            >
              {o.cover_url ? (
                <img className="cover" src={o.cover_url} alt="" loading="lazy" />
              ) : (
                <div className="cover cover-ph display" aria-hidden="true">
                  {(o.name || "?").trim()[0]?.toUpperCase()}
                </div>
              )}
              <span className="perfil-fav-nome">{o.name}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
