import { useStore } from "../store/useStore";
import { useCampos } from "../store/useCampos";
import { mapaDeCalor } from "../lib/streak";
import { IconChama } from "./Icons";

// ---------- Sequência de leitura e mapa do ano ----------
// A sequência aparece na estante; o mapa completo fica nas estatísticas.
export function StreakBar() {
  const { streak, melhor } = useCampos("streak", "melhor");
  if (!streak.atual && !melhor) return null;

  return (
    <div className="streak-bar">
      {/* decorativa: o número e o texto ao lado já dizem tudo, e um
          "chama" lido em voz alta antes de "5 dias seguidos" só atrapalha */}
      <span className={`streak-chama ${streak.hojeLido ? "aceso" : ""}`} aria-hidden="true">
        <IconChama />
      </span>
      <span className="streak-num display">{streak.atual}</span>
      <span className="streak-txt">
        {streak.atual === 1 ? "dia seguido" : "dias seguidos"}
        {!streak.hojeLido && streak.atual > 0 && " — leia hoje para manter"}
      </span>
      {melhor > streak.atual && <span className="streak-melhor mono">recorde: {melhor}</span>}
    </div>
  );
}

// ---------- Mapa de calor ----------
export function Heatmap() {
  const leituras = useStore((s) => s.leituras);
  const dias = mapaDeCalor(leituras, 182);
  if (!leituras.length) return null;

  // agrupa em semanas (colunas de 7 dias)
  const semanas = [];
  for (let i = 0; i < dias.length; i += 7) semanas.push(dias.slice(i, i + 7));

  return (
    <>
      <p className="chart-title">Últimos 6 meses</p>
      <div className="heatmap">
        {semanas.map((semana, i) => (
          <div className="hm-semana" key={i}>
            {semana.map((d) => (
              <span
                key={d.dia}
                className={`hm-dia n${d.nivel}`}
                title={`${d.dia}: ${d.total} capítulo${d.total === 1 ? "" : "s"}`}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="hm-legenda mono">
        <span>menos</span>
        {[0, 1, 2, 3, 4].map((n) => (
          <span className={`hm-dia n${n}`} key={n} />
        ))}
        <span>mais</span>
      </div>
    </>
  );
}
