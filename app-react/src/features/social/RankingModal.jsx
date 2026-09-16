import { useEffect, useMemo, useState } from "react";
import { useStore } from "../../store/useStore";
import Modal from "../../components/Modal";
import { estantesDe, outroLado, resumoDosAmigos } from "../../services/socialService";
import { montarRanking, montarRankingDeResumos } from "../../lib/ranking";
import { fmtChap } from "../../lib/helpers";
import { IconTrofeu, IconMedalha } from "../../components/Icons";
import NomeComSelo from "../../components/NomeComSelo";
// O CSS do social viaja no pedaço do social: cada porta adiada da
// feature importa a folha, e o Vite a entrega uma vez só.
import "./social.css";
import { insigniasGuardadas } from "../../lib/insignias";

const POSICOES_COM_MEDALHA = 3;

// ---------- Ranking entre amigos ----------
// Montado com as estantes (legíveis entre amigos). A tabela de leituras
// é privada de cada um, então a comparação usa o total acumulado.
export default function RankingModal() {
  const user = useStore((s) => s.user);
  const amizades = useStore((s) => s.amizades);
  const nomes = useStore((s) => s.nomes);
  const perfil = useStore((s) => s.perfil);
  const obras = useStore((s) => s.obras);
  const fecharRanking = useStore((s) => s.fecharRanking);

  // `resumos` é o caminho novo (o banco soma); `estantes` é o antigo (o
  // navegador soma, baixando a estante inteira de cada amigo). Só um dos
  // dois fica preenchido.
  const [resumos, setResumos] = useState(null);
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
    const ids = chave ? chave.split(",") : [];
    // ---------- os números vêm somados, quando o banco souber ----------
    // `estantesDe` baixa TODA obra de TODO amigo para o navegador somar:
    // 30 amigos de 200 obras são 6.000 linhas para produzir 30 números.
    // Ver supabase/resumo-dos-amigos.sql.
    resumoDosAmigos(ids)
      .then((porPessoa) => {
        if (!vivo) return;
        // `null` é "este banco ainda não tem a função" — aí vale o
        // caminho de sempre.
        if (porPessoa) return setResumos(porPessoa);
        return estantesDe(ids)
          .then((estantesPorPessoa) => vivo && setEstantes(estantesPorPessoa))
          .catch(() => vivo && setEstantes({}));
      })
      .catch(() => vivo && setEstantes({}));
    return () => {
      vivo = false;
    };
  }, [chave]);

  // o seu total sai da estante que já está na memória: muda na hora, sem
  // ir à rede de novo
  const linhas = useMemo(() => {
    if (resumos) return montarRankingDeResumos(resumos, obras, nomes, user.id);
    if (estantes) return montarRanking({ ...estantes, [user.id]: obras }, nomes, user.id);
    return null;
  }, [resumos, estantes, obras, nomes, user.id]);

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
          {linhas.map((l) => (
            <div className={`rank-linha ${l.eu ? "eu" : ""}`} key={l.uid}>
              {/* Medalha até o 3º, número do 4º em diante. A posição vem
                  do total, não da ordem na lista: empatados dividem o
                  lugar. */}
              <span className="rank-pos display">
                {l.pos <= POSICOES_COM_MEDALHA ? (
                  <IconMedalha
                    className={`rank-medalha pos-${l.pos}`}
                    role="img"
                    aria-label={`${l.pos}º lugar`}
                  />
                ) : (
                  `${l.pos}º`
                )}
              </span>
              {/* Nome em cima, números embaixo. Lado a lado, a linha de
                  números (que pode ter três unidades e dois contadores)
                  espremia o nome até ele quebrar no meio da palavra —
                  "Você" saía como "Vo / cê". */}
              <div className="rank-corpo">
                {/* O selo é do dono DAQUELA linha, e a cor idem: um
                    ranking é dez pessoas empilhadas, e a assinatura de
                    cada uma não pode escorrer para a linha de baixo. A
                    sua própria linha usa o seu perfil, que está na
                    memória — ver o mesmo par no FeedCard. */}
                <NomeComSelo
                  classeNome="rank-nome"
                  nome={l.nome}
                  titulo={
                    (l.eu ? perfil && perfil.titulo : nomes[l.uid] && nomes[l.uid].titulo) || null
                  }
                  cor={
                    (l.eu ? perfil && perfil.cor_destaque : nomes[l.uid] && nomes[l.uid].cor) ||
                    null
                  }
                  insignias={insigniasGuardadas(
                    l.eu ? perfil && perfil.insignias : nomes[l.uid] && nomes[l.uid].insignias
                  )}
                />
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
