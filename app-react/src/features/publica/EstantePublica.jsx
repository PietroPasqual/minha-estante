import { useEffect, useState } from "react";
import { estantePublica } from "../../services/publicaService";
import { registrarVisitaShare } from "../../services/socialService";
import { fmtChap, tipoDe, statusLabel, tempoRel, totalLido } from "../../lib/helpers";
import { IconeTipo } from "../../components/Icons";

// ---------- Estante pública (?share=...) ----------
// Aberta por link, sem login. Só leitura.
export default function EstantePublica({ shareId }) {
  const [obras, setObras] = useState([]);
  const [dono, setDono] = useState("");
  const [estado, setEstado] = useState("carregando"); // carregando | ok | vazia

  useEffect(() => {
    let vivo = true;
    registrarVisitaShare(shareId);
    estantePublica(shareId)
      .then((lista) => {
        if (!vivo) return;
        if (!lista.length) {
          setEstado("vazia");
          return;
        }
        setObras(lista);
        setDono(lista[0].dono || "Leitor");
        setEstado("ok");
      })
      .catch(() => vivo && setEstado("vazia"));
    return () => {
      vivo = false;
    };
  }, [shareId]);

  return (
    <div id="app-view">
      <header className="masthead">
        <div className="masthead-inner">
          <h1 className="display">
            Minha Estante
            <span className="bar" />
          </h1>
          <div className="user-row">
            <span className="user-badge">
              <span className="user-badge-label" id="user-badge-label">
                Estante de
              </span>
              <span id="user-name" className="display">
                {dono || "…"}
              </span>
            </span>
            <span className="spacer" />
            <span className="user-actions">
              <a className="logout-btn" href={location.pathname}>
                Criar a minha
              </a>
            </span>
          </div>
        </div>
      </header>

      <main className="container">
        {estado === "carregando" && <div className="loading mono">carregando…</div>}

        {estado === "vazia" && (
          <div className="empty">
            <div className="kao">(・_・;)</div>
            <div className="big display">Estante não encontrada</div>
            <p>O link pode estar errado, a estante foi desativada ou ainda está vazia.</p>
          </div>
        )}

        {estado === "ok" && (
          <>
            <p className="mono" style={{ marginTop: 16, opacity: 0.8 }}>
              {obras.length} obras{totalLido(obras) ? ` · ${totalLido(obras)} lidos` : ""}
            </p>
            <div className="cards">
              {obras.map((o) => (
                <article className={`card st-${o.status}`} key={o.id}>
                  <div className="card-top">
                    <span className={`status-static ${o.status}`}>{statusLabel(o, o.status)}</span>
                    {o.favorite && <span className="fav-static">★</span>}
                  </div>
                  <div className="card-main">
                    {o.cover_url ? (
                      <img className="cover" src={o.cover_url} alt="" loading="lazy" />
                    ) : (
                      <div className="cover cover-ph display">
                        {(o.name || "?")[0].toUpperCase()}
                      </div>
                    )}
                    <div className="card-content">
                      <h3 className="card-title display">{o.name}</h3>
                      <div className="badges">
                        {o.tipo && o.tipo !== "manga" && (
                          <span className="badge tipo">
                            <IconeTipo tipo={o.tipo} /> {tipoDe(o).label}
                          </span>
                        )}
                        {o.rating != null && (
                          <span className="badge rating">★ {fmtChap(o.rating)}/10</span>
                        )}
                      </div>
                      <div className="card-meta">
                        <span className="card-updated mono">{tempoRel(o.updated_at)}</span>
                      </div>
                    </div>
                  </div>
                  <div className="card-bottom">
                    <span className="cap-label">{tipoDe(o).unidade.toUpperCase()}</span>
                    <span className="cap-num-static display">{fmtChap(o.chapter)}</span>
                    {o.last_chapter != null && (
                      <span className="cap-total mono">/ {fmtChap(o.last_chapter)}</span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
