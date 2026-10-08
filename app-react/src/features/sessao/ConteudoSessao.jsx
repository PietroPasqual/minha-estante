import Capa from "../../components/Capa";
import { tipoDe } from "../../lib/helpers";
import { capTravado } from "../../lib/releitura";
import { formatarDuracao, restanteDoTimer } from "../../lib/sessaoLeitura";
import { useStore } from "../../store/useStore";
import BotaoJanelinha from "./BotaoJanelinha";
import ConfigurarTimer from "./ConfigurarTimer";
import "./sessao.css";

// ---------- o mesmo conteúdo em dois tamanhos ----------
// Modo Foco e painel flutuante mostram a MESMA sessão: obra, estado,
// tempo e os dois cronômetros. O que muda é quanto cabe — daí o
// `compacto`, e não dois componentes.
//
// Manter um só é o que garante que o tempo restante no painel e no foco
// nunca discordem: eles leem a mesma linha de código.
const rotuloProgresso = (obra) =>
  `${tipoDe(obra).unidadeLonga} ${obra.chapter || 0}${obra.last_chapter != null ? ` de ${obra.last_chapter}` : ""}`;

const rotuloEstado = (estado, obra) =>
  ({ lendo: obra ? tipoDe(obra).verbo : "Lendo", pausado: "Pausado", intervalo: "Pausa" })[
    estado
  ] || "Sessão";

function ConteudoSessao({ obra, agora, compacto = false }) {
  const sessao = useStore((s) => s.sessaoLeitura);
  const mudarCap = useStore((s) => s.mudarCap);
  const reler = useStore((s) => s.reler);
  const alternarPausa = useStore((s) => s.alternarPausaSessao);
  const voltarParaLeitura = useStore((s) => s.voltarParaLeitura);
  const som = useStore((s) => s.somSessaoPermitido);
  const alternarSom = useStore((s) => s.alternarSomSessao);
  const abrirEscolha = useStore((s) => s.abrirEscolhaFoco);

  if (!sessao) return null;
  const tipo = obra && tipoDe(obra);
  const travado = obra && capTravado(obra);
  const timerRelevante =
    sessao.estado === "intervalo" ? sessao.cronometroPausa : sessao.limiteLeitura;
  const restante = restanteDoTimer(timerRelevante, agora);

  if (compacto) {
    return (
      <>
        <div className="sessao-painel-obra">
          {/* Sem obra a capa não vira um quadrado vazio: ela simplesmente
              não existe, e o nome da sessão ocupa a linha inteira. */}
          {obra && (
            <Capa
              url={obra.cover_url}
              nome={obra.name}
              baseClass="sessao-mini-capa"
              placeholderClassName="sessao-mini-capa sessao-mini-placeholder display"
            />
          )}
          <span>
            <strong>{obra ? obra.name : "Sessão de leitura"}</strong>
            <small>{rotuloEstado(sessao.estado, obra)}</small>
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
      {/* ---------- o cabeçalho depende de haver obra ----------
          A sessão pode ser só o cronômetro ("não precisa colocar uma
          obra em si, pode ser só o timer com o tempo"). Sem obra não há
          capa, nome nem capítulo para mostrar — e desenhar as três
          caixas vazias seria pior que não desenhar nada. No lugar entra
          uma linha que diz o que a sessão é e oferece pendurar uma obra,
          que é a única coisa que falta ali. */}
      {obra ? (
        <header className="sessao-foco-cabecalho">
          <Capa
            url={obra.cover_url}
            nome={obra.name}
            baseClass="sessao-foco-capa"
            placeholderClassName="sessao-foco-capa sessao-foco-placeholder display"
          />
          <div className="sessao-foco-obra">
            <span className={`sessao-estado mono ${sessao.estado}`}>
              {rotuloEstado(sessao.estado, obra)}
            </span>
            <h2>{obra.name}</h2>
            <button type="button" className="link-btn sessao-trocar" onClick={abrirEscolha}>
              Trocar obra
            </button>
          </div>

          {/* O stepper mora no cabeçalho, ao lado do capítulo que ele muda.
            Como faixa própria ele era uma caixa da largura toda com três
            controles no meio e vazio dos dois lados — o elemento mais
            pesado da tela para a ação menos usada dela.

            E o número aparece UMA vez. Antes o cabeçalho dizia "Capítulo 12
            de 12" e o stepper mostrava "12" a três centímetros dali; com os
            dois lado a lado, a repetição virou a primeira coisa que se vê.
            Agora a frase é o rótulo do grupo — quem lê pela tela ouve
            "Capítulo 12 de 12" inteiro, e quem lê com os olhos vê o número
            no lugar onde ele muda.

            `role="group"` não é enfeite: `aria-label` em `div` pelado não
            chega a leitor de tela nenhum, então o rótulo antigo
            ("Controles de progresso") não existia para ninguém. */}
          <div className="sessao-progresso" role="group" aria-label={rotuloProgresso(obra)}>
            <span className="sessao-progresso-rotulo">{tipo.unidadeLonga}</span>
            {!travado && (
              <button
                type="button"
                className="stepper"
                onClick={() => mudarCap(obra.id, -1)}
                aria-label={`Diminuir ${tipo.unidadeLonga.toLowerCase()}`}
              >
                −
              </button>
            )}
            <strong className="display">{obra.chapter || 0}</strong>
            <button
              type="button"
              className={travado ? "btn-reler" : "stepper"}
              onClick={() => (travado ? reler(obra.id) : mudarCap(obra.id, 1))}
              aria-label={
                travado
                  ? `${tipo.reVerbo} ${obra.name}`
                  : `Aumentar ${tipo.unidadeLonga.toLowerCase()}`
              }
            >
              {travado ? `↺ ${tipo.reVerbo}` : "+"}
            </button>
            {obra.last_chapter != null && (
              <span className="sessao-progresso-total">de {obra.last_chapter}</span>
            )}
          </div>
        </header>
      ) : (
        <header className="sessao-foco-cabecalho sem-obra">
          <div className="sessao-foco-obra">
            <span className={`sessao-estado mono ${sessao.estado}`}>
              {rotuloEstado(sessao.estado)}
            </span>
            <h2>Sessão de leitura</h2>
          </div>
          <button type="button" className="btn-ghost sessao-escolher" onClick={abrirEscolha}>
            Escolher obra
          </button>
        </header>
      )}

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
        {/* Ao lado de "Pausar", porque as duas respondem à mesma
            pergunta: o que fazer com a sessão AGORA que eu vou ler. Ele
            some sozinho onde o navegador não tem janelinha. */}
        <BotaoJanelinha />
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
