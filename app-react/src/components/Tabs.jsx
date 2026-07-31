import { useCampos } from "../store/useCampos";
import { ABAS } from "../lib/helpers";

// ---------- Abas da estante ----------
export default function Tabs() {
  const { aba, setAba, obras, secao, setSecao } =
    useCampos("aba", "setAba", "obras", "secao", "setSecao");

  const contar = (id) => {
    if (id === "todos") return obras.length;
    if (id === "favoritos") return obras.filter((o) => o.favorite).length;
    return obras.filter((o) => o.status === id).length;
  };

  return (
    <div className="tabs" role="tablist">
      {ABAS.map((t) => (
        <button
          key={t.id}
          className={`tab ${secao === "lib" && aba === t.id ? "active" : ""}`}
          role="tab"
          aria-selected={secao === "lib" && aba === t.id}
          data-tab={t.id}
          onClick={() => { if (secao !== "lib") setSecao("lib"); setAba(t.id); }}
        >
          {t.label}<span className="count">{contar(t.id)}</span>
        </button>
      ))}
    </div>
  );
}
