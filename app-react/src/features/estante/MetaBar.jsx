import { useStore } from "../../store/useStore";
import { definirAlvo } from "../../lib/meta";
import { IconAlvo, IconLapis } from "../../components/Icons";

// ---------- Barra da meta semanal ----------
export default function MetaBar() {
  const { meta, atualizarMeta, mostrarToast } = useStore();
  const pct = meta.alvo > 0 ? Math.min(100, Math.round((meta.lidos / meta.alvo) * 100)) : 0;
  const completa = meta.lidos >= meta.alvo;

  const editar = () => {
    const resp = prompt("Quantos capítulos você quer ler por semana?", meta.alvo);
    if (resp === null) return;
    const n = parseInt(resp, 10);
    if (isNaN(n) || n < 1) { mostrarToast("Digite um número válido."); return; }
    definirAlvo(n);
    atualizarMeta();
    mostrarToast(`Meta definida: ${n} capítulos por semana.`);
  };

  return (
    <div className="meta-bar">
      <div className="meta-info">
        <span className="meta-titulo"><IconAlvo /> Meta semanal</span>
        <span className="meta-progresso mono">{meta.lidos} / {meta.alvo}</span>
        <button className="meta-editar" onClick={editar} title="Definir meta" aria-label="Definir meta">
          <IconLapis />
        </button>
      </div>
      <div className="meta-track">
        <div className={`meta-fill ${completa ? "completa" : ""}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
