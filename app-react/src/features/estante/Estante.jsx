import { useMemo } from "react";
import { useStore } from "../../store/useStore";
import Card from "../../components/Card";
import { IconeTipo } from "../../components/Icons";
import { VAZIO, fmtChap, tipoDe } from "../../lib/helpers";

// Uma linha do modo compacto.
function LinhaCompacta({ obra }) {
  const mudarCap = useStore((s) => s.mudarCap);
  const total = obra.last_chapter !== null && obra.last_chapter !== undefined
    ? ` / ${fmtChap(obra.last_chapter)}` : "";
  return (
    <div className="lc-row" data-id={obra.id}>
      <span className={`lc-status ${obra.status}`} />
      <span className="lc-nome">
        {obra.favorite && <span className="lc-fav">★</span>}
        {obra.name}
      </span>
      <span className="lc-tipo"><IconeTipo tipo={obra.tipo} /></span>
      <span className="lc-cap">
        <button className="lc-btn" onClick={() => mudarCap(obra.id, -1)} aria-label="Diminuir">−</button>
        <span className="lc-num">{fmtChap(obra.chapter)}{total}</span>
        <button className="lc-btn" onClick={() => mudarCap(obra.id, +1)} aria-label="Aumentar">+</button>
      </span>
    </div>
  );
}

// Um tile do modo grade.
function Tile({ obra }) {
  const abrirForm = useStore((s) => s.abrirForm);
  const inicial = ((obra.name || "?").trim()[0] || "?").toUpperCase();
  return (
    <button className={`tile st-${obra.status}`} onClick={() => abrirForm(obra)} data-id={obra.id}>
      {obra.cover_url
        ? <img className="tile-cover" src={obra.cover_url} alt="" loading="lazy" decoding="async" />
        : <div className="tile-cover cover-ph display">{inicial}</div>}
      <div className="tile-nome">{obra.name}</div>
      <div className="tile-cap mono">{fmtChap(obra.chapter)} {tipoDe(obra).unidade}</div>
    </button>
  );
}

// ---------- Lista principal ----------
export default function Estante() {
  const { obras, aba, busca, filtroTipo, ordem, viewMode, carregando } = useStore();

  const lista = useMemo(() => {
    let r = [...obras];

    if (aba === "favoritos") r = r.filter((o) => o.favorite);
    else if (aba !== "todos") r = r.filter((o) => o.status === aba);

    if (filtroTipo) r = r.filter((o) => (o.tipo || "manga") === filtroTipo);

    const q = busca.trim().toLowerCase();
    if (q) {
      const soTag = q.startsWith("#") ? q.slice(1) : null;
      r = r.filter((o) =>
        soTag
          ? (o.tags || []).some((t) => t.toLowerCase() === soTag)
          : o.name.toLowerCase().includes(q) ||
            (o.tags || []).some((t) => t.toLowerCase().includes(q)) ||
            (o.serie || "").toLowerCase().includes(q)
      );
    }

    if (ordem === "az") r.sort((a, b) => a.name.localeCompare(b.name));
    else if (ordem === "behind") {
      const atraso = (o) => (o.last_chapter ? Number(o.last_chapter) - Number(o.chapter || 0) : -1);
      r.sort((a, b) => atraso(b) - atraso(a));
    } else r.sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));

    return r;
  }, [obras, aba, busca, filtroTipo, ordem]);

  if (carregando) return <div className="loading mono">carregando…</div>;

  if (!lista.length) {
    const [titulo, sub, kao] = busca.trim() ? VAZIO.busca : (VAZIO[aba] || VAZIO.todos);
    return (
      <div className="empty">
        <div className="kao">{kao}</div>
        <div className="big display">{titulo}</div>
        <p>{sub}</p>
      </div>
    );
  }

  if (viewMode === "grade") {
    return <div className="grade">{lista.map((o) => <Tile obra={o} key={o.id} />)}</div>;
  }
  if (viewMode === "compacto") {
    return <div className="lista-compacta">{lista.map((o) => <LinhaCompacta obra={o} key={o.id} />)}</div>;
  }
  return <div className="cards">{lista.map((o) => <Card obra={o} key={o.id} />)}</div>;
}
