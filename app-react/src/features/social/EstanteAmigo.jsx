import { useEffect, useState } from "react";
import { useStore } from "../../store/useStore";
import * as social from "../../services/socialService";
import { fmtChap, tipoDe, statusLabel, tempoRel } from "../../lib/helpers";
import { IconeTipo } from "../../components/Icons";

// ---------- Estante de um amigo (somente leitura) ----------
// Reaproveita as classes do card, mas sem nenhum controle de edição.
export default function EstanteAmigo() {
  const { amigoAberto, fecharEstanteAmigo, mostrarToast } = useStore();
  const [obras, setObras] = useState([]);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    let vivo = true;
    setCarregando(true);
    social.obrasDoAmigo(amigoAberto.id)
      .then((o) => vivo && setObras(o))
      .catch(() => mostrarToast("Não foi possível abrir a estante."))
      .finally(() => vivo && setCarregando(false));
    return () => { vivo = false; };
  }, [amigoAberto.id, mostrarToast]);

  return (
    <>
      <div className="amigos-switcher">
        <button className="con-btn" onClick={fecharEstanteAmigo}>← Voltar</button>
        <span className="con-nome">Estante de {amigoAberto.nome}</span>
      </div>

      {carregando ? (
        <div className="loading mono">carregando…</div>
      ) : obras.length === 0 ? (
        <div className="empty">
          <div className="kao">(・_・;)</div>
          <div className="big display">Estante vazia</div>
          <p>Esse amigo ainda não cadastrou nenhuma obra.</p>
        </div>
      ) : (
        <div className="cards">
          {obras.map((o) => (
            <article className={`card st-${o.status}`} key={o.id}>
              <div className="card-top">
                <span className={`status-static ${o.status}`}>{statusLabel(o, o.status)}</span>
                {o.favorite && <span className="fav-static" aria-label="Favorito">★</span>}
              </div>
              <div className="card-main">
                {o.cover_url
                  ? <img className="cover" src={o.cover_url} alt="" loading="lazy" />
                  : <div className="cover cover-ph display">{(o.name || "?")[0].toUpperCase()}</div>}
                <div className="card-content">
                  <h3 className="card-title display">{o.name}</h3>
                  <div className="badges">
                    {o.tipo && o.tipo !== "manga" && (
                      <span className="badge tipo"><IconeTipo tipo={o.tipo} /> {tipoDe(o).label}</span>
                    )}
                    {o.rating != null && <span className="badge rating">★ {fmtChap(o.rating)}/10</span>}
                  </div>
                  <div className="card-meta">
                    <span className="card-updated mono">{tempoRel(o.updated_at)}</span>
                  </div>
                </div>
              </div>
              <div className="card-bottom">
                <span className="cap-label">{tipoDe(o).unidade.toUpperCase()}</span>
                <span className="cap-num-static display">{fmtChap(o.chapter)}</span>
                {o.last_chapter != null && <span className="cap-total mono">/ {fmtChap(o.last_chapter)}</span>}
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
