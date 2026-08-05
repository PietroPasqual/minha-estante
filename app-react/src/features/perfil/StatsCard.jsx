import { useStore } from "../../store/useStore";
import { statusLabel } from "../../lib/helpers";

// ---------- Cartão de estatísticas (reutilizado para anime e mangá) ----------
// O selo diz a categoria do cartão e o título diz de que mídia ele fala.
// Os dois traziam o mesmo texto, palavra por palavra, um em cima do outro.
export default function StatsCard({ titulo, cor = "", dados, tipoRef, mostrarBotao = true }) {
  const abrirStats = useStore((s) => s.abrirStats);
  const { total, notaMedia, favoritos, arquivadas, porStatus } = dados;
  const somaBarra = total || 1;

  // Dourado para "em pausa" porque é a cor que o selo ⏸ do card já usa
  // para hiato — a ideia de "parado" fica com a mesma cor nos dois
  // lugares, mesmo sendo uma sobre a obra e outra sobre você.
  const segmentos = [
    { chave: "lendo", label: statusLabel(tipoRef, "lendo"), valor: porStatus.lendo, cor: "verde" },
    { chave: "finalizado", label: statusLabel(tipoRef, "finalizado"), valor: porStatus.finalizado, cor: "azul" },
    { chave: "comecar", label: statusLabel(tipoRef, "comecar"), valor: porStatus.comecar, cor: "cinza" },
    { chave: "em_pausa", label: statusLabel(tipoRef, "em_pausa"), valor: porStatus.em_pausa, cor: "dourado" },
    { chave: "arquivadas", label: "Arquivadas", valor: arquivadas, cor: "vermelho" },
  ];

  return (
    <section className="perfil-card">
      <span className={`perfil-handle ${cor}`}>Estatísticas</span>
      <h3 className="perfil-section-title display">{titulo}</h3>

      {total === 0 ? (
        <p className="perfil-empty">Nada por aqui ainda.</p>
      ) : (
        <>
          <div className="perfil-stats-top mono">
            <div className="perfil-stat-box">
              <span className="perfil-stat-box-num">{total}</span>
              <span className="perfil-stat-box-label">Total</span>
            </div>
            <div className="perfil-stat-box">
              <span className="perfil-stat-box-num">{notaMedia ? notaMedia.toFixed(2) : "—"}</span>
              <span className="perfil-stat-box-label">Nota média</span>
            </div>
            <div className="perfil-stat-box">
              <span className="perfil-stat-box-num">{favoritos}</span>
              <span className="perfil-stat-box-label">Favoritos</span>
            </div>
          </div>

          <div className="perfil-bar" role="img" aria-label={`Distribuição de status de ${titulo}`}>
            {segmentos.map((s) => s.valor > 0 && (
              <span
                key={s.chave}
                className={`perfil-bar-seg ${s.cor}`}
                style={{ width: `${(s.valor / somaBarra) * 100}%` }}
              />
            ))}
          </div>

          <div className="perfil-legend mono">
            {segmentos.map((s) => (
              <div className="perfil-legend-row" key={s.chave}>
                <span className={`perfil-dot ${s.cor}`} />
                <span className="perfil-legend-label">{s.label}</span>
                <span className="perfil-legend-val">{s.valor}</span>
              </div>
            ))}
          </div>
        </>
      )}

      {mostrarBotao && (
        <button className="perfil-btn-detail" onClick={abrirStats}>
          Ver estatísticas detalhadas
        </button>
      )}
    </section>
  );
}
