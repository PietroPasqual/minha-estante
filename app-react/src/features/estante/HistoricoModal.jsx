import { useEffect, useState } from "react";
import { useStore } from "../../store/useStore";
import Modal from "../../components/Modal";
import { leiturasDaObra } from "../../services/statsService";
import { porMes, sessoes, ritmoDe, previsaoDe } from "../../lib/historico";
import { fmtChap, tipoDe } from "../../lib/helpers";
import { diaLocal } from "../../lib/datas";
import { linhasDeLeitura, vezesRelida } from "../../lib/releitura";

const dataCurta = (iso) => {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
};

// Com o ano, porque as releituras se espalham por anos — "06/08" sem o
// ano não distinguiria a 2ª da 3ª leitura da mesma obra.
const dataCheia = (iso) => {
  if (!iso) return "";
  const [a, m, d] = diaLocal(iso).split("-");
  return `${d}/${m}/${a}`;
};

// ---------- Histórico de leitura de uma obra ----------
// Usa a tabela `leituras`, que sempre guardou esses dados sem que
// nada no app os mostrasse.
export default function HistoricoModal() {
  const { historicoObra, fecharHistorico } = useStore();
  const obra = historicoObra;
  const [leituras, setLeituras] = useState(null);

  useEffect(() => {
    let vivo = true;
    leiturasDaObra(obra.id)
      .then((l) => vivo && setLeituras(l))
      .catch(() => vivo && setLeituras([]));
    return () => {
      vivo = false;
    };
  }, [obra.id]);

  const meses = leituras ? porMes(leituras) : [];
  const grupos = leituras ? sessoes(leituras) : [];
  const ritmo = leituras ? ritmoDe(leituras) : null;
  const previsao = leituras ? previsaoDe(obra, leituras) : null;
  // duas escalas diferentes: as barras de mês se comparam entre meses e
  // as de período entre períodos. Usar o teto do mês nas duas achatava
  // todo período contra o mês inteiro — quase sempre um tracinho.
  const maximo = Math.max(...meses.map((m) => m.total), 1);
  const maxSessao = Math.max(...grupos.map((g) => g.total), 1);
  const unidade = tipoDe(obra).unidade;

  return (
    <Modal onClose={fecharHistorico} rotulo={`Histórico de ${obra.name}`}>
      <h2 className="display">{obra.name}</h2>

      {/* ---------- As leituras ----------
          Fica FORA do bloco de baixo de propósito: aquele depende da
          tabela `leituras`, que só existe se você marcou capítulo pelo +.
          Uma obra pode ter sido relida sem nenhum registro de capítulo, e
          a releitura aconteceu do mesmo jeito. */}
      {vezesRelida(obra) > 0 && (
        <div className="hist-leituras">
          <p className="chart-title">{tipoDe(obra).reTitulo}</p>
          <div className="hist-lista">
            {/* `leituras` entra na conta: uma leitura registrada ANTES do
                `created_at` denuncia que o registro está errado (obra
                criada offline, backup restaurado) e puxa o início para
                trás. Ver `inicioDaPrimeira` em lib/releitura.js. */}
            {linhasDeLeitura(obra, leituras || []).map((l) => (
              <div className="hist-item leitura" key={l.n}>
                <span className="hist-leitura-n mono">{l.rotulo}</span>
                <span className="hist-leitura-quando mono">
                  {!l.quando
                    ? "início não registrado"
                    : l.exato
                      ? `começou em ${dataCheia(l.quando)}`
                      : `começou antes de ${dataCheia(l.quando)}`}
                  {/* A outra ponta, quando se sabe. Fica em branco para a
                      leitura em curso e para as que terminaram antes do
                      supabase/finalizacoes.sql — inventar uma data a
                      partir do `updated_at` seria pior que não ter. */}
                  {l.terminou && ` · terminou em ${dataCheia(l.terminou)}`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {!leituras ? (
        <div className="loading mono">carregando…</div>
      ) : !leituras.length ? (
        <p className="con-vazio">
          Ainda não há histórico desta obra. Ele começa a ser guardado quando você marca capítulos
          pelo + ou digitando o número.
        </p>
      ) : (
        <>
          <div className="stat-grid">
            <div className="stat-box">
              <div className="stat-num display">
                {fmtChap(leituras.reduce((s, l) => s + Math.max(0, Number(l.delta)), 0))}
              </div>
              <div className="stat-lab">{unidade} registrados</div>
            </div>
            <div className="stat-box">
              <div className="stat-num display">{grupos.length}</div>
              <div className="stat-lab">{grupos.length === 1 ? "período" : "períodos"}</div>
            </div>
            {ritmo && (
              <div className="stat-box">
                <div className="stat-num display">{ritmo.porDiaAtivo.toFixed(1)}</div>
                <div className="stat-lab">por dia de leitura</div>
              </div>
            )}
            {/* ---------- "para alcançar" não dizia alcançar o quê ----------
                O valor é "em 3 semanas" e o rótulo completava com "para
                alcançar" — uma frase pela metade, sobre um alvo que não
                estava escrito em lugar nenhum.

                O alvo é o `last_chapter`: o fim do que já saiu. Chegar lá
                é ficar EM DIA, que é a palavra que o próprio modal usa na
                mensagem logo abaixo ("Você está em dia com esta obra"). O
                rótulo passa a usar a mesma, e as duas viram uma dupla em
                vez de dois vocabulários.

                O `title` diz de onde sai o número, porque uma previsão
                sem premissa é chute: ela vem do ritmo da caixa ao lado. */}
            {previsao && previsao.texto && (
              <div
                className="stat-box"
                title={`No seu ritmo, faltam ${fmtChap(previsao.faltam)} ${unidade} para você ficar em dia.`}
              >
                <div className="stat-num display" style={{ fontSize: "1.1rem" }}>
                  {previsao.texto}
                </div>
                <div className="stat-lab">para ficar em dia</div>
              </div>
            )}
          </div>

          {previsao && previsao.emDia && (
            <p className="hist-emdia">✓ Você está em dia com esta obra.</p>
          )}

          {meses.length > 1 && (
            <>
              <p className="chart-title">Por mês</p>
              <div className="chart">
                {meses.map((m) => (
                  <div className="bar-col" key={m.mes}>
                    <span className="bar-val mono">{m.total}</span>
                    <div
                      className="bar"
                      style={{ height: `${Math.max(6, (m.total / maximo) * 100)}%` }}
                    />
                  </div>
                ))}
              </div>
              <div className="chart-labels">
                {meses.map((m) => (
                  <span className="bar-label mono" key={m.mes}>
                    {m.label}
                  </span>
                ))}
              </div>
            </>
          )}

          <p className="chart-title">Períodos de leitura</p>
          <div className="hist-lista">
            {grupos.slice(0, 12).map((g) => (
              <div className="hist-item" key={g.inicio}>
                <span className="hist-data mono">
                  {g.inicio === g.fim
                    ? dataCurta(g.inicio)
                    : `${dataCurta(g.inicio)} – ${dataCurta(g.fim)}`}
                </span>
                <span className="hist-barra">
                  <span style={{ width: `${Math.max(4, (g.total / maxSessao) * 100)}%` }} />
                </span>
                <span className="hist-total mono">
                  {fmtChap(g.total)} {unidade}
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="modal-actions">
        <button type="button" className="btn-primary" onClick={fecharHistorico}>
          Fechar
        </button>
      </div>
    </Modal>
  );
}
