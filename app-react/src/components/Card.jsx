import { useState } from "react";
import { useStore } from "../store/useStore";
import { STATUS, fmtChap, tipoDe, statusLabel, tempoRel, hostOf, progressoDe } from "../lib/helpers";
import { IconLapis, IconLixeira, IconeTipo } from "./Icons";

// ---------- Selos do card (tipo, nota, atraso, tags) ----------
function Badges({ obra }) {
  const alternarTag = useStore((s) => s.alternarTag);
  const t = tipoDe(obra);
  const partes = [];

  if (obra.tipo && obra.tipo !== "manga") {
    partes.push(
      <span className="badge tipo" key="tipo">
        <IconeTipo tipo={obra.tipo} /> {t.label}
        {obra.temporada ? ` · T${obra.temporada}` : ""}
      </span>
    );
  }
  if (obra.rating !== null && obra.rating !== undefined) {
    partes.push(<span className="badge rating" key="nota">★ {fmtChap(obra.rating)}/10</span>);
  }
  if (obra.last_chapter !== null && obra.last_chapter !== undefined) {
    const faltam = Number(obra.last_chapter) - Number(obra.chapter || 0);
    partes.push(
      faltam > 0
        ? <span className="badge behind" key="falta">Faltam {fmtChap(faltam)}</span>
        : <span className="badge uptodate" key="emdia">Em dia ✓</span>
    );
  }
  (obra.tags || []).forEach((tag) => {
    partes.push(
      <button className="tagchip" key={"t" + tag} onClick={() => alternarTag(tag)} title="Filtrar por esta tag">
        #{tag}
      </button>
    );
  });
  if (obra.pub_status === "pausada") {
    partes.push(<span className="badge pausada" key="pausada">⏸ Pausada</span>);
  }

  if (!partes.length) return null;
  return <div className="badges">{partes}</div>;
}

// ---------- Card da obra ----------
// Antes isso era uma string gigante montada com innerHTML, e todo botão
// dependia de delegação de evento. Aqui cada botão carrega sua própria
// ação, e o React redesenha só o pedaço que mudou.
export default function Card({ obra }) {
  const { mudarCap, toggleFavorito, mudarStatus, abrirForm, pedirExclusao, confirmarId, definirCap } = useStore();
  const [editandoCap, setEditandoCap] = useState(false);
  const [notasAbertas, setNotasAbertas] = useState(false);
  const t = tipoDe(obra);
  const inicial = ((obra.name || "?").trim()[0] || "?").toUpperCase();
  const pct = progressoDe(obra);

  return (
    <article className={`card st-${obra.status}`} data-id={obra.id}>
      <div className="card-top">
        <span className="status-wrap">
          <select
            className={`status-select ${obra.status}`}
            value={obra.status}
            onChange={(e) => mudarStatus(obra.id, e.target.value)}
            aria-label={`Status de ${obra.name}`}
          >
            {Object.keys(STATUS).map((k) => (
              <option value={k} key={k}>{statusLabel(obra, k)}</option>
            ))}
          </select>
        </span>
        <button
          className={`fav-btn ${obra.favorite ? "on" : ""}`}
          onClick={() => toggleFavorito(obra.id)}
          aria-pressed={!!obra.favorite}
          title={obra.favorite ? "Remover dos favoritos" : "Favoritar"}
        >
          {obra.favorite ? "★" : "☆"}
        </button>
      </div>

      <div className="card-main">
        {obra.cover_url
          ? <img className="cover" src={obra.cover_url} alt={`Capa de ${obra.name}`} loading="lazy" decoding="async" />
          : <div className="cover cover-ph display" aria-hidden="true">{inicial}</div>}
        <div className="card-content">
          <h3 className="card-title display">{obra.name}</h3>
          <Badges obra={obra} />
          <div className="card-meta">
            {obra.link && (
              <a className="card-link" href={obra.link} target="_blank" rel="noopener noreferrer">
                Ler ↗ <span className="host">{hostOf(obra.link)}</span>
              </a>
            )}
            <span className="card-updated mono">{tempoRel(obra.updated_at)}</span>
          </div>
        </div>
      </div>

      {obra.notes && (
        <button
          className={`card-notes ${notasAbertas ? "aberta" : ""}`}
          onClick={() => setNotasAbertas(!notasAbertas)}
          title={notasAbertas ? "Toque para recolher" : "Toque para expandir"}
        >
          {obra.notes}
        </button>
      )}

      <div className="card-bottom">
        <span className="cap-controls">
          <span className="cap-label">
            {obra.temporada ? `T${obra.temporada} · ` : ""}{t.unidade.toUpperCase()}
          </span>
          <button className="stepper" onClick={() => mudarCap(obra.id, -1)} aria-label="Diminuir capítulo">−</button>
          {editandoCap ? (
            <input
              className="cap-input"
              type="number"
              inputMode="numeric"
              min="0"
              autoFocus
              defaultValue={obra.chapter}
              onBlur={(e) => { definirCap(obra.id, e.target.value); setEditandoCap(false); }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.target.blur();
                if (e.key === "Escape") setEditandoCap(false);
              }}
              aria-label="Digite o capítulo"
            />
          ) : (
            <button
              className="cap-num display"
              onClick={() => setEditandoCap(true)}
              title="Toque para digitar o capítulo"
            >
              {fmtChap(obra.chapter)}
            </button>
          )}
          <button className="stepper" onClick={() => mudarCap(obra.id, +1)} aria-label="Aumentar capítulo">+</button>
          {obra.last_chapter !== null && obra.last_chapter !== undefined && (
            <span className="cap-total mono">/ {fmtChap(obra.last_chapter)}</span>
          )}
        </span>
        <span className="card-tools">
          <button className="icon-btn" onClick={() => abrirForm(obra)} title="Editar" aria-label={`Editar ${obra.name}`}>
            <IconLapis />
          </button>
          <button
            className={`icon-btn danger ${confirmarId === obra.id ? "confirm" : ""}`}
            onClick={() => pedirExclusao(obra.id)}
            title="Excluir"
            aria-label={`Excluir ${obra.name}`}
          >
            {confirmarId === obra.id ? "Confirmar?" : <IconLixeira />}
          </button>
        </span>
      </div>

      {pct !== null && (
        <div className="progress" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
          {pct > 0 && <div className={`progress-fill ${pct >= 100 ? "done" : ""}`} style={{ width: `${pct}%` }} />}
        </div>
      )}
    </article>
  );
}
