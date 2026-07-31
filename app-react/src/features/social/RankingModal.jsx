import { useEffect, useState } from "react";
import { useStore } from "../../store/useStore";
import Modal from "../../components/Modal";
import { estantesDe, outroLado } from "../../services/socialService";
import { montarRanking } from "../../lib/ranking";
import { fmtChap } from "../../lib/helpers";
import { IconTrofeu } from "../../components/Icons";

const MEDALHA = ["🥇", "🥈", "🥉"];

// ---------- Ranking entre amigos ----------
// Montado com as estantes (legíveis entre amigos). A tabela de leituras
// é privada de cada um, então a comparação usa o total acumulado.
export default function RankingModal() {
  const { user, amizades, nomes, obras, fecharRanking } = useStore();
  const [linhas, setLinhas] = useState(null);

  useEffect(() => {
    let vivo = true;
    const ids = amizades.filter((a) => a.status === "aceita").map((a) => outroLado(a, user.id));

    estantesDe(ids)
      .then((porPessoa) => {
        if (!vivo) return;
        porPessoa[user.id] = obras;      // inclui você na disputa
        setLinhas(montarRanking(porPessoa, nomes, user.id));
      })
      .catch(() => vivo && setLinhas([]));
    return () => { vivo = false; };
  }, [amizades, nomes, obras, user.id]);

  return (
    <Modal onClose={fecharRanking} rotulo="Ranking entre amigos">
      <h2 className="display"><IconTrofeu /> Ranking</h2>
      <p className="sub">Comparação por capítulos acumulados nas estantes.</p>

      {!linhas ? (
        <div className="loading mono">carregando…</div>
      ) : linhas.length <= 1 ? (
        <p className="con-vazio">Adicione amigos para comparar as estantes.</p>
      ) : (
        <div className="rank-lista">
          {linhas.map((l, i) => (
            <div className={`rank-linha ${l.eu ? "eu" : ""}`} key={l.uid}>
              <span className="rank-pos display">{MEDALHA[i] || `${i + 1}º`}</span>
              <span className="rank-nome">{l.nome}</span>
              <span className="rank-dados mono">
                {fmtChap(l.caps)} cap. · {l.obras} obras
                {l.ativas > 0 && <span className="rank-ativo"> · {l.ativas} ativas</span>}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="modal-actions">
        <button type="button" className="btn-primary" onClick={fecharRanking}>Fechar</button>
      </div>
    </Modal>
  );
}
