import { useStore } from "../../store/useStore";
import { estaArquivada } from "../../lib/arquivo";
import Capa from "../../components/Capa";

// ---------- Obras favoritas — toque para abrir e editar ----------
export default function FavoritosCard({ obras }) {
  const abrirForm = useStore((s) => s.abrirForm);
  const registrarCapaQuebrada = useStore((s) => s.registrarCapaQuebrada);
  const confirmarCapaFuncionando = useStore((s) => s.confirmarCapaFuncionando);
  const favoritas = obras.filter((o) => o.favorite && !estaArquivada(o));

  return (
    <section className="perfil-card perfil-acervo">
      <span className="perfil-handle alt">Favoritos</span>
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
              <Capa
                url={o.cover_url}
                nome={o.name}
                onFalha={(url) => registrarCapaQuebrada(o.id, url)}
                onCarregou={(url) => confirmarCapaFuncionando(o.id, url)}
              />
              <span className="perfil-fav-nome">{o.name}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
