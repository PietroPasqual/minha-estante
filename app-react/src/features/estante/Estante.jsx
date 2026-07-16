import { useMemo } from "react";
import { useStore } from "../../store/useStore";
import Card from "../../components/Card";
import { EMPTY_COPY } from "../../lib/helpers";

// ---------- Feature: Estante ----------
// A lista de obras, já com busca, filtro e ordenação aplicados.
// useMemo recalcula a lista filtrada SÓ quando algo relevante muda
// (obras, busca, aba…) — em vez de recalcular a cada render.
export default function Estante() {
  const { obras, tab, busca, filtroTipo, ordem } = useStore();

  const lista = useMemo(() => {
    let r = [...obras];

    // filtro por aba
    if (tab === "favoritos") r = r.filter((o) => o.favorite);
    else if (tab !== "todos") r = r.filter((o) => o.status === tab);

    // filtro por tipo de mídia
    if (filtroTipo) r = r.filter((o) => o.tipo === filtroTipo);

    // busca por nome, tag ou pasta
    if (busca.trim()) {
      const q = busca.toLowerCase();
      r = r.filter(
        (o) =>
          o.name.toLowerCase().includes(q) ||
          (o.tags || []).some((t) => t.toLowerCase().includes(q)) ||
          (o.serie || "").toLowerCase().includes(q)
      );
    }

    // ordenação
    if (ordem === "nome") r.sort((a, b) => a.name.localeCompare(b.name));
    else if (ordem === "nota") r.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    else r.sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));

    return r;
  }, [obras, tab, busca, filtroTipo, ordem]);

  // estado vazio
  if (lista.length === 0) {
    const [titulo, sub, emoji] = EMPTY_COPY[tab] || EMPTY_COPY.todos;
    return (
      <div className="empty">
        <div className="empty-emoji">{emoji}</div>
        <p className="empty-title">{titulo}</p>
        <p className="empty-sub">{sub}</p>
      </div>
    );
  }

  return (
    <div className="cards">
      {lista.map((obra) => (
        <Card key={obra.id} obra={obra} />
      ))}
    </div>
  );
}
