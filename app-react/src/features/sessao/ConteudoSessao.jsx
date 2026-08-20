import Capa from "../../components/Capa";
import { formatarDuracao, restanteDoTimer } from "../../lib/sessaoLeitura";
import { useStore } from "../../store/useStore";
import ConfigurarTimer from "./ConfigurarTimer";
import "./sessao.css";

// ---------- o mesmo conteúdo em dois tamanhos ----------
// Modo Foco e painel flutuante mostram a MESMA sessão: obra, estado,
// tempo e os dois cronômetros. O que muda é quanto cabe — daí o
// `compacto`, e não dois componentes.
//
// Manter um só é o que garante que o tempo restante no painel e no foco
// nunca discordem: eles leem a mesma linha de código.
const rotuloEstado = (estado) =>
  ({ lendo: "Lendo", pausado: "Pausado", intervalo: "Pausa" })[estado] || "Sessão";

function ConteudoSessao({ obra, agora, compacto = false }) {
  const sessao = useStore((s) => s.sessaoLeitura);
  const mudarCap = useStore((s) => s.mudarCap);
  const alternarPausa = useStore((s) => s.alternarPausaSessao);
  const voltarParaLeitura = useStore((s) => s.voltarParaLeitura);
  const som = useStore((s) => s.somSessaoPermitido);
  const alternarSom = useStore((s) => s.alternarSomSessao);

  if (!sessao || !obra) return null;
  const timerRelevante =
    sessao.estado === "intervalo" ? sessao.cronometroPausa : sessao.limiteLeitura;
  const restante = restanteDoTimer(timerRelevante, agora);

  if (compacto) {
    return (
      <>
        <div className="sessao-painel-obra">
          <Capa
            url={obra.cover_url}
            nome={obra.name}
            baseClass="sessao-mini-capa"
            placeholderClassName="sessao-mini-capa sessao-mini-placeholder display"
          />
          <span>
            <strong>{obra.name}</strong>
            <small>{rotuloEstado(sessao.estado)}</small>
          </span>
        </div>
        {timerRelevante.estado === "em_andamento" || timerRelevante.estado === "pausado" ? (
          <span className="sessao-painel-tempo mono">{formatarDuracao(restante)}</span>
        ) : null}
      </>
    );
  }

  return (
    <>
      <header className="sessao-foco-cabecalho">
        <Capa
          url={obra.cover_url}
          nome={obra.name}
          baseClass="sessao-foco-capa"
          placeholderClassName="sessao-foco-capa sessao-foco-placeholder display"
        />
        <div className="sessao-foco-obra">
          <span className="sessao-estado mono">{rotuloEstado(sessao.estado)}</span>
          <h2>{obra.name}</h2>
          <p>
            Capítulo {obra.chapter || 0}
            {obra.last_chapter != null ? ` de ${obra.last_chapter}` : ""}
          </p>
        </div>

        {/* O stepper mora no cabeçalho, ao lado do capítulo que ele muda.
            Como faixa própria ele era uma caixa da largura toda com três
            controles no meio e vazio dos dois lados — o elemento mais
            pesado da tela para a ação menos usada dela. */}
        <div className="sessao-progresso" aria-label="Controles de progresso">
          <button type="button" className="stepper" onClick={() => mudarCap(obra.id, -1)} aria-label="Diminuir capítulo">
            −
          </button>
          <strong className="display">{obra.chapter || 0}</strong>
          <button type="button" className="stepper" onClick={() => mudarCap(obra.id, 1)} aria-label="Aumentar capítulo">
            +
          </button>
        </div>
      </header>

      <div className="sessao-estado-acoes">
        {sessao.estado === "intervalo" ? (
          <button type="button" className="btn-primary" onClick={voltarParaLeitura}>
            Voltar à leitura
          </button>
        ) : (
          <button type="button" className="btn-ghost" onClick={alternarPausa}>
            {sessao.estado === "pausado" ? "Retomar sessão" : "Pausar sessão"}
          </button>
        )}
      </div>

      <div className="sessao-timers">
        <ConfigurarTimer
          titulo="Limite de leitura"
          tipo="leitura"
          timer={sessao.limiteLeitura}
          agora={agora}
        />
        <ConfigurarTimer
          titulo="Cronômetro de pausa"
          tipo="pausa"
          timer={sessao.cronometroPausa}
          agora={agora}
        />
      </div>

      {/* Fica embaixo dos dois cronômetros porque é deles que ele fala —
          o som toca quando um TERMINA. Ao lado de "Pausar sessão", numa
          linha com `space-between`, ele lia como se pertencesse ao botão
          e ainda ficava a meia tela de distância dele. */}
      <label className="sessao-som">
        <input type="checkbox" checked={som} onChange={alternarSom} /> Som ao terminar
      </label>
    </>
  );
}

export default ConteudoSessao;
