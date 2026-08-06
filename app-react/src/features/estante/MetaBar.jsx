import { useState } from "react";
import { useStore } from "../../store/useStore";
import { definirAlvo } from "../../lib/meta";
import { IconAlvo, IconLapis } from "../../components/Icons";

// ---------- Barra da meta semanal ----------
// A meta era definida por um prompt() do navegador: caixa cinza do
// sistema no meio de uma tela desenhada, e em alguns navegadores dentro
// de apps o prompt é bloqueado — aí o botão simplesmente não fazia nada.
// Agora o número é editado no lugar, como o capítulo no card.
export default function MetaBar() {
  const meta = useStore((s) => s.meta);
  const atualizarMeta = useStore((s) => s.atualizarMeta);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const [editando, setEditando] = useState(false);

  const pct = meta.alvo > 0 ? Math.min(100, Math.round((meta.lidos / meta.alvo) * 100)) : 0;
  const completa = meta.lidos >= meta.alvo;

  const salvar = (valor) => {
    setEditando(false);
    const n = parseInt(valor, 10);
    if (isNaN(n) || n < 1) {
      mostrarToast("Digite um número de 1 para cima.");
      return;
    }
    if (n === meta.alvo) return;
    definirAlvo(n);
    atualizarMeta();
    mostrarToast(`Meta definida: ${n} capítulos por semana.`);
  };

  return (
    <div className="meta-bar">
      <div className="meta-info">
        <span className="meta-titulo">
          <IconAlvo /> Meta semanal
        </span>
        {editando ? (
          <span className="meta-progresso mono">
            {meta.lidos} /{" "}
            <input
              className="meta-input mono"
              type="number"
              inputMode="numeric"
              min="1"
              autoFocus
              defaultValue={meta.alvo}
              onBlur={(e) => salvar(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.target.blur();
                if (e.key === "Escape") setEditando(false);
              }}
              aria-label="Capítulos por semana"
            />
          </span>
        ) : (
          <span className="meta-progresso mono">
            {meta.lidos} / {meta.alvo}
          </span>
        )}
        <button
          className="meta-editar"
          onClick={() => setEditando(true)}
          title="Definir meta"
          aria-label="Definir meta"
        >
          <IconLapis />
        </button>
      </div>
      <div className="meta-track">
        <div className={`meta-fill ${completa ? "completa" : ""}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
