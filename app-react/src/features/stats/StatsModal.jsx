import { useEffect, useState } from "react";
import { useCampos } from "../../store/useCampos";
import { CONQUISTAS, calcularStats, progressoDe } from "../../lib/conquistas";
import { SeisMeses } from "../../components/StreakBar";
import { leiturasPorSemana } from "../../services/statsService";
import { fmtChap } from "../../lib/helpers";
import { IconGrafico } from "../../components/Icons";
import { ICONES_CONQUISTA, IconTrancada } from "../../components/IconesConquista";
import Modal from "../../components/Modal";
import { useObrasAtivas } from "../../hooks/useObrasAtivas";
import { mediaEDesvio } from "../../lib/estatisticas";
import GraficoBarras from "./GraficoBarras";
import NotasCard from "./NotasCard";
import GenerosCard from "./GenerosCard";
import TempoCard from "./TempoCard";
import AnosCard from "./AnosCard";

const diaMes = (t) => {
  const d = new Date(t);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
};

// ---------- Modal de Estatísticas ----------
export default function StatsModal() {
  const { amizades, grupos, fecharStats, abrirWrapped } = useCampos(
    "amizades",
    "grupos",
    "fecharStats",
    "abrirWrapped"
  );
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
  const feitas = CONQUISTAS.filter((c) => c.test(stats)).length;

  // ---------- a média sai de lib/estatisticas.js ----------
  // Estava calculada à mão aqui, com um `.filter(n => n > 0)` próprio —
  // uma segunda definição de "o que conta como nota", ao lado da que já
  // existia na biblioteca. Duas contas para a mesma coisa divergem no
  // dia em que uma delas mudar, e aí ninguém sabe qual está certa.
  const resumoNotas = mediaEDesvio(obras);
  const media = resumoNotas.media === null ? "—" : resumoNotas.media;

  return (
    <Modal onClose={fecharStats} className="largo painel-stats" rotulo="Estatísticas de leitura">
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
        <GraficoBarras
          formatar={fmtChap}
          barras={semanas.valores.map((v, i) => ({
            chave: semanas.inicios[i],
            rotulo: diaMes(semanas.inicios[i]),
            valor: v,
            // a semana atual é sempre a última que o serviço devolve
            destaque: i === semanas.valores.length - 1,
          }))}
        />
      )}

      <SeisMeses />

      <NotasCard obras={obras} />
      <GenerosCard obras={obras} />
      <TempoCard obras={obras} />
      <AnosCard obras={obras} />

      <p className="achv-title">
        Conquistas · {feitas}/{CONQUISTAS.length}
      </p>
      <div className="achv-grid">
        {CONQUISTAS.map((c) => {
          const ok = c.test(stats);
          const prog = ok ? null : progressoDe(c, stats);
          const Icone = ICONES_CONQUISTA[c.nome];
          return (
            <div className={`achv ${ok ? "" : "locked"}`} key={c.nome} title={c.desc}>
              {/* Ícone traçado, e não o emoji: 📖 é chapado, 🏆 é
                  lustroso e 🐉 é 3D — três famílias de desenho lado a
                  lado, cada uma renderizada de um jeito diferente em
                  cada aparelho. Ver components/IconesConquista.jsx. */}
              <span className="emo" aria-hidden="true">
                {ok ? <Icone /> : <IconTrancada />}
              </span>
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
