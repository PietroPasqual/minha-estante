import { useStore } from "../../store/useStore";
import { fmtChap, tempoRel, atividadeDe, tipoDe } from "../../lib/helpers";

// ---------- Últimas atualizações dos amigos ----------
export default function AtividadeCard() {
  const { amizades, nomes, atividade, user } = useStore();
  const meuId = user?.id;

  const aceitos = amizades
    .filter((a) => a.status === "aceita")
    .map((a) => (a.de === meuId ? a.para : a.de))
    .filter((uid) => atividade[uid])
    .sort((a, b) => new Date(atividade[b].updated_at) - new Date(atividade[a].updated_at))
    .slice(0, 6);

  if (aceitos.length === 0) return null;

  return (
    <section className="perfil-card">
      <span className="perfil-handle verde">Atividade</span>
      <h3 className="perfil-section-title display">Últimas atualizações</h3>

      <div className="perfil-list">
        {aceitos.map((uid, i) => {
          const u = atividade[uid];
          const nome = (nomes[uid] && nomes[uid].nome) || "Leitor";
          // a obra vai junto: "está lendo" num dorama é o mesmo erro
          // que "cap." num anime
          const verbo = atividadeDe(u.status, u).verbo;
          return (
            <div className={`perfil-list-item ${i % 2 ? "verde" : ""}`} key={uid}>
              <span className="perfil-list-title">
                {nome} {verbo} {u.name}
              </span>
              <p className="perfil-list-sub mono">
                {tipoDe(u).unidade} {fmtChap(u.chapter)} · {tempoRel(u.updated_at)}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
