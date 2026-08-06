import { useEffect, useState } from "react";
import { useStore } from "../../store/useStore";
import { CONQUISTAS, calcularStats, progressoDe } from "../../lib/conquistas";
import { SeisMeses } from "../../components/StreakBar";
import { leiturasPorSemana } from "../../services/statsService";
import { fmtChap } from "../../lib/helpers";
import { IconGrafico } from "../../components/Icons";
import Modal from "../../components/Modal";
import { useObrasAtivas } from "../../hooks/useObrasAtivas";

const diaMes = (t) => {
  const d = new Date(t);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
};

// ---------- Modal de Estatísticas ----------
export default function StatsModal() {
  const { amizades, grupos, fecharStats, abrirWrapped } = useStore();
  const obras = useObrasAtivas();
  const [semanas, setSemanas] = useState(null);

  useEffect(() => {
    let vivo = true;
    leiturasPorSemana()
      .then((s) => vivo && setSemanas(s))
      .catch(() => vivo && setSemanas({ inicios: [], valores: [] }));
    return () => {
      vivo = false;
    };
  }, []);

  const amigos = amizades.filter((a) => a.status === "aceita").length;
  const maxSemana = semanas ? Math.max(...semanas.valores, 0) : 0;
  const stats = calcularStats(obras, { amigos, grupos: grupos.length, maxSemana });
  const notas = obras.map((o) => Number(o.rating)).filter((n) => !isNaN(n) && n > 0);
  const media = notas.length ? (notas.reduce((a, b) => a + b, 0) / notas.length).toFixed(1) : "—";
  const feitas = CONQUISTAS.filter((c) => c.test(stats)).length;
  const maximo = semanas ? Math.max(...semanas.valores, 1) : 1;

  return (
    <Modal onClose={fecharStats} rotulo="Estatísticas de leitura">
      <h2 className="display">
        <IconGrafico /> Estatísticas
      </h2>

      <div className="stat-grid">
        <div className="stat-box">
          <div className="stat-num display">{stats.totalObras}</div>
          <div className="stat-lab">Obras</div>
        </div>
        <div className="stat-box">
          <div className="stat-num display">{fmtChap(stats.totalCaps)}</div>
          <div className="stat-lab">Cap. lidos</div>
        </div>
        <div className="stat-box">
          <div className="stat-num display">{stats.finalizadas}</div>
          <div className="stat-lab">Finalizadas</div>
        </div>
        <div className="stat-box">
          <div className="stat-num display">{media}</div>
          <div className="stat-lab">Nota média</div>
        </div>
      </div>

      <p className="chart-title">Capítulos lidos por semana</p>
      {!semanas ? (
        <div className="loading mono">carregando…</div>
      ) : (
        <>
          <div className="chart">
            {semanas.valores.map((v, i) => (
              <div className="bar-col" key={i}>
                <span className="bar-val mono">{v > 0 ? fmtChap(v) : ""}</span>
                <div
                  // a semana atual é sempre a última que o serviço devolve
                  className={`bar ${i === semanas.valores.length - 1 ? "now" : ""}`}
                  style={{ height: v > 0 ? `${Math.max(6, (v / maximo) * 100)}%` : 0 }}
                />
              </div>
            ))}
          </div>
          <div className="chart-labels">
            {semanas.inicios.map((t) => (
              <span className="bar-label mono" key={t}>
                {diaMes(t)}
              </span>
            ))}
          </div>
        </>
      )}

      <SeisMeses />

      <p className="achv-title">
        Conquistas · {feitas}/{CONQUISTAS.length}
      </p>
      <div className="achv-grid">
        {CONQUISTAS.map((c) => {
          const ok = c.test(stats);
          const prog = ok ? null : progressoDe(c, stats);
          return (
            <div className={`achv ${ok ? "" : "locked"}`} key={c.nome} title={c.desc}>
              <span className="emo">{ok ? c.emo : "🔒"}</span>
              <span>
                <span className="nm">{c.nome}</span>
                <br />
                <span className="ds">{c.desc}</span>
                {prog && (
                  <>
                    <span className="achv-prog">
                      <span style={{ width: `${prog.pct}%` }} />
                    </span>
                    <span className="achv-num mono">
                      {prog.atual}/{prog.alvo}
                    </span>
                  </>
                )}
              </span>
            </div>
          );
        })}
      </div>

      <button className="btn-wrapped" onClick={abrirWrapped}>
        ✨ Ver minha retrospectiva
      </button>

      <div className="modal-actions">
        <button type="button" className="btn-primary" onClick={fecharStats}>
          Fechar
        </button>
      </div>
    </Modal>
  );
}
