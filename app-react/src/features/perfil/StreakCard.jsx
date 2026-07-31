import { useStore } from "../../store/useStore";
import { StreakBar, Heatmap } from "../../components/StreakBar";

// ---------- Sequência de leitura, completa (a versão resumida vira
// um selo no cabeçalho — aqui fica o detalhe: recorde e mapa do ano) ----------
export default function StreakCard() {
  const { streak, melhor, leituras } = useStore();
  if (!streak.atual && !melhor && !leituras.length) return null;

  return (
    <section className="perfil-card">
      <span className="perfil-handle verde">Sequência</span>
      <h3 className="perfil-section-title display">Sequência de leitura</h3>
      <StreakBar />
      <Heatmap />
    </section>
  );
}
