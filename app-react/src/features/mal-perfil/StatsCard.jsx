// ---------- Cartão de estatísticas (reutilizado para anime e mangá) ----------
export default function StatsCard({ titulo, handle, dias, media, contagens, onVerDetalhes }) {
  const total = contagens.reduce((soma, c) => soma + c.valor, 0) || 1;

  return (
    <section className="mal-card">
      <span className={`mal-handle ${handle === "verde" ? "verde" : ""}`} aria-hidden="true">{titulo}</span>
      <h3 className="mal-section-title display">{titulo}</h3>

      <div className="mal-stats-top mono">
        <div className="mal-stat-box">
          <span className="mal-stat-box-num">{dias}</span>
          <span className="mal-stat-box-label">Dias</span>
        </div>
        <div className="mal-stat-box">
          <span className="mal-stat-box-num">{media}</span>
          <span className="mal-stat-box-label">Nota média</span>
        </div>
      </div>

      <div className="mal-bar" role="img" aria-label={`Distribuição de status de ${titulo}`}>
        {contagens.map((c) => (
          c.valor > 0 && (
            <span
              key={c.chave}
              className={`mal-bar-seg ${c.cor}`}
              style={{ width: `${(c.valor / total) * 100}%` }}
            />
          )
        ))}
      </div>

      <div className="mal-legend mono">
        {contagens.map((c) => (
          <div className="mal-legend-row" key={c.chave}>
            <span className={`mal-dot ${c.cor}`} />
            <span className="mal-legend-label">{c.label}</span>
            <span className="mal-legend-val">{c.valor}</span>
          </div>
        ))}
      </div>

      <button className="mal-btn-detail" onClick={onVerDetalhes}>
        Ver estatísticas detalhadas
      </button>
    </section>
  );
}
