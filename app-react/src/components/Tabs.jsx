import { useStore } from "../store/useStore";
import { TABS } from "../lib/helpers";

// ---------- Abas ----------
// Mostra as abas do grupo ativo (biblioteca ou social).
// No React, "qual aba está ativa" é só uma comparação com o estado —
// nada de manipular classes na mão nem risco de duplicação.
export default function Tabs() {
  const { tab, setTab, navSecao, obras } = useStore();

  // conta quantas obras em cada aba (pro numerozinho)
  const contar = (id) => {
    if (id === "todos") return obras.length;
    if (id === "favoritos") return obras.filter((o) => o.favorite).length;
    return obras.filter((o) => o.status === id).length;
  };

  const visiveis = TABS.filter((t) => t.group === navSecao);

  return (
    <div className="tabs" role="tablist">
      {visiveis.map((t) => (
        <button
          key={t.id}
          className={`tab ${t.group === "social" ? "tab-social" : ""} ${tab === t.id ? "active" : ""}`}
          onClick={() => setTab(t.id)}
          role="tab"
        >
          {t.label}
          {t.group === "lib" && <span className="count">{contar(t.id)}</span>}
        </button>
      ))}
    </div>
  );
}
