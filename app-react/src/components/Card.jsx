import { useStore } from "../store/useStore";
import { tipoDe, statusLabel, fmtChap, tempoRel } from "../lib/helpers";

// ---------- Componente Card ----------
// Compare com o app antigo: lá isso era uma STRING gigante montada
// dentro de render() com innerHTML, e cada botão precisava de listener
// manual via delegação de eventos.
//
// Aqui é declarativo: descrevo COMO o card deve ser, e o onClick já
// está "colado" no botão. O React atualiza só o que muda (ex.: o número
// do capítulo) sem recriar o card inteiro. É por isso que os bugs de
// "card quebrando" somem.

export default function Card({ obra }) {
  const { atualizarCap, toggleFavorito } = useStore();
  const t = tipoDe(obra);

  // barra de progresso (só aparece se tiver capítulo final)
  const temMeta = obra.last_chapter && obra.last_chapter > 0;
  const pct = temMeta
    ? Math.min(100, Math.round((obra.chapter / obra.last_chapter) * 100))
    : 0;
  const faltam = temMeta ? obra.last_chapter - obra.chapter : null;

  return (
    <article className="card">
      <div className="card-top">
        <span className={`status-static ${obra.status}`}>
          {statusLabel(obra, obra.status)}
        </span>
        <button
          className={`fav-btn ${obra.favorite ? "on" : ""}`}
          onClick={() => toggleFavorito(obra.id)}
          aria-label="Favoritar"
        >
          {obra.favorite ? "★" : "☆"}
        </button>
      </div>

      <div className="card-main">
        {obra.cover_url && (
          <img
            className="cover"
            src={obra.cover_url}
            alt=""
            loading="lazy"
            decoding="async"
          />
        )}
        <div className="card-info">
          <h3 className="card-title">{obra.name}</h3>
          <div className="card-meta">
            {obra.rating != null && <span className="rating">★ {obra.rating}/10</span>}
            {faltam != null && faltam > 0 && (
              <span className="faltam">Faltam {faltam}</span>
            )}
            {(obra.tags || []).map((tag) => (
              <span key={tag} className="tag">#{tag}</span>
            ))}
          </div>
          {obra.link && (
            <a className="ler-btn" href={obra.link} target="_blank" rel="noreferrer">
              LER ↗ {new URL(obra.link).hostname.replace("www.", "")}
            </a>
          )}
          <span className="tempo">{tempoRel(obra.updated_at)}</span>
        </div>
      </div>

      <div className="card-bottom">
        <span className="cap-controls">
          <span className="cap-label">
            {obra.temporada ? `T${obra.temporada} · ` : ""}
            {t.unidade.toUpperCase()}
          </span>
          <button className="stepper" onClick={() => atualizarCap(obra.id, -1)}>−</button>
          <span className="cap-num">{fmtChap(obra.chapter)}</span>
          <button className="stepper" onClick={() => atualizarCap(obra.id, +1)}>+</button>
          {temMeta && <span className="cap-total">/ {obra.last_chapter}</span>}
        </span>
        <span className="card-tools">
          <button className="icon-btn" aria-label="Editar">✎</button>
          <button className="icon-btn danger" aria-label="Excluir">🗑</button>
        </span>
      </div>

      {temMeta && (
        <div className="progress">
          <div
            className={`progress-fill ${pct >= 100 ? "done" : ""}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
    </article>
  );
}
