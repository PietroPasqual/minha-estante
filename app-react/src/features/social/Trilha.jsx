import { useEffect } from "react";
import { useStore } from "../../store/useStore";
import { fmtChap, tipoDe } from "../../lib/helpers";
import { useTrilhas } from "../../hooks/useTrilhas";
import { IconBandeira } from "../../components/Icons";

// ---------- Trilha ----------
// Mostra, para cada obra que você e algum amigo têm em comum, quem está
// mais adiantado. A conta em si mora em lib/trilha.js: a aba do topo
// precisa do mesmo número para o contador.
export default function Trilha() {
  const carregarSocial = useStore((s) => s.carregarSocial);
  const { trilhas, carregando } = useTrilhas();

  useEffect(() => {
    carregarSocial();
  }, [carregarSocial]);

  if (carregando) return <div className="loading mono">carregando…</div>;

  if (!trilhas.length) {
    return (
      <p className="con-vazio">
        Nenhuma obra em comum ainda. Quando você e um amigo acompanharem a mesma obra, ela aparece
        aqui com a comparação de capítulos.
      </p>
    );
  }

  return (
    <div className="cards">
      {trilhas.map(({ obra, partes, final }) => {
        const maximo = Math.max(final || 0, ...partes.map((p) => p.cap), 1);
        const inicial = ((obra.name || "?").trim()[0] || "?").toUpperCase();
        // a unidade é da obra: numa trilha de anime, "cap." era o nome
        // errado do mesmo número que o card mostra como "EP."
        const un = tipoDe(obra).unidade;
        return (
          <article className={`card st-${obra.status}`} key={obra.id}>
            <div className="trilha-head">
              {obra.cover_url ? (
                <img className="cover" src={obra.cover_url} alt="" loading="lazy" />
              ) : (
                <div className="cover cover-ph display" aria-hidden="true">
                  {inicial}
                </div>
              )}
              <div style={{ minWidth: 0 }}>
                <h3 className="card-title display">{obra.name}</h3>
                <div className="pasta-meta mono">
                  {partes.length} na corrida
                  {final ? (
                    <>
                      {" "}
                      · <IconBandeira /> {un} {fmtChap(final)}
                    </>
                  ) : (
                    ""
                  )}
                </div>
              </div>
            </div>
            <div className="trilha-rows">
              {partes.map((p, i) => (
                <div className="trilha-row" key={p.nome + i}>
                  <span className="trilha-nome" title={p.nome}>
                    {i === 0 && p.cap > 0 ? "👑 " : ""}
                    {p.nome}
                  </span>
                  <div className="trilha-bar">
                    <div
                      className={`trilha-fill ${p.eu ? "eu" : ""}`}
                      style={{ width: `${Math.min(100, (p.cap / maximo) * 100)}%` }}
                    />
                  </div>
                  <span className="trilha-cap mono">
                    {un} {fmtChap(p.cap)}
                  </span>
                </div>
              ))}
            </div>
          </article>
        );
      })}
    </div>
  );
}
