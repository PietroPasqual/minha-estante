import Capa from "../../components/Capa";
import { IconEstrela, IconeTipo } from "../../components/Icons";
import { STATUS, tipoDe, statusLabel } from "../../lib/helpers";
import { CAPAS_DEMONSTRACAO } from "./capasDemonstracao";

// Mesmas peças e classes visuais do card da estante. As ações são
// controladas pela demonstração; este cartão não acessa a loja.
export default function CardDemonstracao({ obra, aoAvancar, aoFavoritar, aoStatus }) {
  const midia = tipoDe(obra);
  const faltam = obra.last_chapter - obra.chapter;
  return (
    <article className={`card demo-card st-${obra.status}`} aria-labelledby={`${obra.id}-titulo`}>
      <div className="card-top">
        <span className="status-wrap">
          <select
            className={`status-select ${obra.status}`}
            value={obra.status}
            onChange={(e) => aoStatus(e.target.value)}
            aria-label={`Status de ${obra.name}`}
          >
            {Object.keys(STATUS).map((status) => (
              <option key={status} value={status}>
                {statusLabel(obra, status)}
              </option>
            ))}
          </select>
        </span>
        <button
          type="button"
          className={`fav-btn ${obra.favorite ? "on" : ""}`}
          aria-label={`Favoritar ${obra.name}`}
          aria-pressed={obra.favorite}
          onClick={aoFavoritar}
        >
          <IconEstrela className="fav-ico" aria-hidden="true" />
        </button>
      </div>
      <div className="card-main">
        <Capa
          nome={obra.name}
          url={CAPAS_DEMONSTRACAO[obra.tipo]}
          alt={`Ilustração de exemplo para ${obra.name}`}
        />
        <div className="card-content">
          <h3 className="card-title display" id={`${obra.id}-titulo`}>
            {obra.name}
          </h3>
          <div className="badges">
            <span className="badge tipo">
              <IconeTipo tipo={obra.tipo} aria-hidden="true" /> {midia.label}
              {obra.temporada ? ` · T${obra.temporada}` : ""}
            </span>
            {obra.rating != null && <span className="badge rating">★ {obra.rating}/10</span>}
            <span className={`badge ${faltam > 0 ? "behind" : "uptodate"}`}>
              {faltam > 0 ? `Faltam ${faltam}` : "Em dia ✓"}
            </span>
            {obra.tags?.map((tag) => (
              <span className="tagchip" key={tag}>
                #{tag}
              </span>
            ))}
          </div>
          <div className="card-meta">
            <span className="card-updated mono">Dados de exemplo</span>
          </div>
        </div>
      </div>
      <div className="card-bottom">
        <div className="cap-controls">
          <span className="cap-label">
            {obra.temporada ? `T${obra.temporada} · ` : ""}
            {midia.unidade.toUpperCase()}
          </span>
          <button
            type="button"
            className="stepper"
            aria-label={`Diminuir progresso de ${obra.name}`}
            disabled={obra.chapter === 0}
            onClick={() => aoAvancar(-1)}
          >
            −
          </button>
          <output className="cap-num-static display" aria-label={`Progresso de ${obra.name}`}>
            {obra.chapter}
            <span className="sr-only"> de {obra.last_chapter}</span>
          </output>
          <button
            type="button"
            className="stepper"
            aria-label={`Aumentar progresso de ${obra.name}`}
            disabled={obra.chapter === obra.last_chapter}
            onClick={() => aoAvancar(1)}
          >
            +
          </button>
          <span className="cap-total mono" aria-hidden="true">
            / {obra.last_chapter}
          </span>
        </div>
      </div>
      <progress
        className={`progress ${obra.chapter === obra.last_chapter ? "done" : ""}`}
        value={obra.chapter}
        max={obra.last_chapter}
        aria-label={`Progresso de ${obra.name}`}
      />
    </article>
  );
}
