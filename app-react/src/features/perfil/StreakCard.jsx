import { useCampos } from "../../store/useCampos";
import { StreakBar, SeisMeses } from "../../components/StreakBar";

// ---------- Sequência de leitura, completa (a versão resumida vira
// um selo no cabeçalho — aqui fica o detalhe: recorde e mapa do ano) ----------
export default function StreakCard() {
  const { streak, melhor, leituras } = useCampos("streak", "melhor", "leituras");
  if (!streak.atual && !melhor && !leituras.length) return null;

  return (
    <section className="perfil-card perfil-identidade">
      {/* sem título grande: o selo já diz "sequência" e a barra logo
          abaixo diz quantos dias — três vezes a mesma palavra era demais */}
      <span className="perfil-handle alt">Sequência de leitura</span>
      <StreakBar />
      <SeisMeses />
    </section>
  );
}
