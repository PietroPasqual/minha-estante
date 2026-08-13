import { useEffect, useMemo, useState } from "react";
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
  const user = useStore((s) => s.user);
  const amizades = useStore((s) => s.amizades);
  const nomes = useStore((s) => s.nomes);
  const obras = useStore((s) => s.obras);
  const fecharRanking = useStore((s) => s.fecharRanking);

  const [estantes, setEstantes] = useState(null);

  const ids = useMemo(
    () => amizades.filter((a) => a.status === "aceita").map((a) => outroLado(a, user.id)),
    [amizades, user.id]
  );
  // a chave é o texto dos ids: `obras` e `nomes` ganham identidade nova a
  // cada atualização da estante ou do social, e como dependências do
  // efeito faziam o ranking rebuscar as estantes dos amigos à toa
  const chave = ids.join(",");

  useEffect(() => {
    let vivo = true;
    estantesDe(chave ? chave.split(",") : [])
      .then((porPessoa) => vivo && setEstantes(porPessoa))
      .catch(() => vivo && setEstantes({}));
    return () => {
      vivo = false;
    };
  }, [chave]);

  // o seu total sai da estante que já está na memória: muda na hora, sem
  // ir à rede de novo
  const linhas = useMemo(
    () => (estantes ? montarRanking({ ...estantes, [user.id]: obras }, nomes, user.id) : null),
    [estantes, obras, nomes, user.id]
  );

  return (
    <Modal onClose={fecharRanking} className="medio" rotulo="Ranking entre amigos">
      <h2 className="display">
        <IconTrofeu /> Ranking
      </h2>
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
                {l.lido || `${fmtChap(l.caps)}`} · {l.obras} {l.obras === 1 ? "obra" : "obras"}
                {l.ativas > 0 && (
                  <span className="rank-ativo">
                    {" "}
                    · {l.ativas} {l.ativas === 1 ? "ativa" : "ativas"}
                  </span>
                )}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="modal-actions">
        <button type="button" className="btn-primary" onClick={fecharRanking}>
          Fechar
        </button>
      </div>
    </Modal>
  );
}
