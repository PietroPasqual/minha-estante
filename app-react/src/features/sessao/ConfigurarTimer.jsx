import { useState } from "react";
import Segmentado from "../../components/Segmentado";
import { formatarDuracao, restanteDoTimer } from "../../lib/sessaoLeitura";
import { useStore } from "../../store/useStore";
import { timerEmCena } from "./derivados";
import "./sessao.css";

// ---------- Um cartão, dois cronômetros ----------
// O limite de leitura (o Foco) e o cronômetro de pausa continuam
// INDEPENDENTES na máquina de estados — pausar a leitura não é o mesmo
// que entrar em intervalo, e um sobrevive ao outro. O que acabou foi a
// tela com dois formulários iguais empilhados: eles ficavam mortos ali
// mesmo quando ninguém tinha ligado alarme nenhum, e ocupavam mais
// espaço que a obra.
//
// Agora é um cartão só, em três formas:
//
//   parado     o seletor [ Foco | Pausa ], uma fileira de atalhos e o
//              "Outro", que revela o campo de minutos só para quem pede;
//   correndo   o relógio grande, a barra que esvazia e as três ações;
//   terminou   o que fazer agora, em um toque ("Fazer pausa de 5 min",
//              "+5 min de leitura"), em vez do "Tempo concluído" seco.
const RAPIDOS = { foco: [15, 25, 45], pausa: [5, 10, 15] };
const MODOS = [
  { id: "foco", rotulo: "Foco" },
  { id: "pausa", rotulo: "Pausa" },
];
const HORA = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });

function ConfigurarTimer({ sessao, agora }) {
  const [escolhido, setEscolhido] = useState("foco");
  const [outro, setOutro] = useState(false);
  const [personalizado, setPersonalizado] = useState("");
  const iniciarFoco = useStore((s) => s.iniciarLimiteLeitura);
  const iniciarPausa = useStore((s) => s.iniciarCronometroPausa);
  const voltarParaLeitura = useStore((s) => s.voltarParaLeitura);
  const alternarPausaSessao = useStore((s) => s.alternarPausaSessao);
  // Um seletor por ação, e não um objeto montado no seletor: o Zustand 5
  // compara o retorno por identidade, e um objeto novo a cada leitura
  // redesenharia o cartão sem parar.
  const pausarFoco = useStore((s) => s.pausarLimiteLeitura);
  const retomarFoco = useStore((s) => s.retomarLimiteLeitura);
  const cancelarFoco = useStore((s) => s.cancelarLimiteLeitura);
  const acrescentarFoco = useStore((s) => s.acrescentarLimiteLeitura);
  const pausarPausa = useStore((s) => s.pausarCronometroPausa);
  const retomarPausa = useStore((s) => s.retomarCronometroPausa);
  const cancelarPausa = useStore((s) => s.cancelarCronometroPausa);
  const acrescentarPausa = useStore((s) => s.acrescentarCronometroPausa);
  const acoes = {
    foco: {
      pausar: pausarFoco,
      retomar: retomarFoco,
      cancelar: cancelarFoco,
      acrescentar: acrescentarFoco,
    },
    pausa: {
      pausar: pausarPausa,
      retomar: retomarPausa,
      cancelar: cancelarPausa,
      acrescentar: acrescentarPausa,
    },
  };

  // Começar um Foco no meio do intervalo é voltar a ler: sem isso o
  // limite nasceria com a sessão parada no intervalo.
  const iniciar = (modo, minutos) => {
    if (modo === "pausa") return iniciarPausa(minutos);
    if (sessao.estado === "intervalo") voltarParaLeitura();
    return iniciarFoco(minutos);
  };

  const cena = timerEmCena(sessao);
  const correndo = cena && !cena.terminou;

  if (correndo) {
    const { modo, timer } = cena;
    const restante = restanteDoTimer(timer, agora);
    const fracao = timer.duracaoMs > 0 ? Math.min(1, Math.max(0, restante / timer.duracaoMs)) : 0;
    const titulo = modo === "pausa" ? "Pausa" : "Foco";
    const pausado = timer.estado === "pausado";
    const { pausar, cancelar, acrescentar } = acoes[modo];
    // Com a SESSÃO pausada, o foco parou junto com ela. Retomar só o
    // cronômetro deixaria a contagem andando com a sessão parada — o
    // botão retoma as duas coisas.
    const retomar =
      modo === "foco" && sessao.estado === "pausado" ? alternarPausaSessao : acoes[modo].retomar;
    return (
      <section
        className={`sessao-timer rodando ${modo === "pausa" ? "de-pausa" : ""}`}
        aria-label="Cronômetro da sessão"
      >
        <div className="sessao-timer-topo">
          <strong>{titulo}</strong>
          {/* O horário do fim só existe correndo: pausado, ele andaria
              junto com a pausa e seria uma promessa falsa. */}
          {!pausado && restante > 0 && (
            <span className="sessao-timer-fim mono">
              termina {HORA.format(new Date(agora + restante))}
            </span>
          )}
          {pausado && <span className="sessao-timer-fim mono">em pausa</span>}
        </div>
        <span
          className="sessao-relogio mono"
          role="timer"
          aria-label={`${titulo}: ${formatarDuracao(restante)}`}
        >
          {formatarDuracao(restante)}
        </span>
        {/* A barra esvazia com o tempo, na cor do modo. Ela é decorativa:
            o relógio logo acima já diz o número a quem lê pela tela. */}
        <div className="sessao-timer-barra" aria-hidden="true">
          <span style={{ transform: `scaleX(${fracao})` }} />
        </div>
        <div className="sessao-timer-acoes">
          <button type="button" className="btn-ghost" onClick={pausado ? retomar : pausar}>
            {pausado ? "Retomar" : "Pausar"}
          </button>
          <button type="button" className="btn-ghost" onClick={() => acrescentar(5)}>
            +5 min
          </button>
          <button type="button" className="btn-ghost danger" onClick={cancelar}>
            Cancelar
          </button>
        </div>
      </section>
    );
  }

  const modo = escolhido;
  const rapidos = RAPIDOS[modo];
  const comecarPersonalizado = () => {
    if (iniciar(modo, personalizado)) {
      setPersonalizado("");
      setOutro(false);
    }
  };

  return (
    <section
      className={`sessao-timer ${modo === "pausa" ? "de-pausa" : ""}`}
      aria-label="Cronômetro da sessão"
    >
      {cena?.terminou && cena.modo === "foco" && (
        // ---------- o fim do foco já diz o próximo passo ----------
        // "Tempo concluído. [Reiniciar]" deixava a decisão inteira para
        // depois. Os dois caminhos que quase todo mundo toma estão aqui,
        // a um toque: descansar cinco minutos ou ler mais cinco.
        <div className="sessao-finalizado">
          <span role="status">Tempo de foco concluído.</span>
          <div className="sessao-finalizado-acoes">
            <button
              type="button"
              className="btn-ghost de-pausa"
              onClick={() => iniciar("pausa", 5)}
            >
              Fazer pausa de 5 min
            </button>
            <button type="button" className="btn-ghost" onClick={() => iniciar("foco", 5)}>
              +5 min de leitura
            </button>
          </div>
        </div>
      )}
      {cena?.terminou && cena.modo === "pausa" && (
        <div className="sessao-finalizado">
          <span role="status">Pausa concluída. Volte quando estiver pronto.</span>
        </div>
      )}

      <div className="sessao-timer-topo">
        <Segmentado
          opcoes={MODOS}
          valor={modo}
          onChange={(novo) => {
            setEscolhido(novo);
            setOutro(false);
          }}
          rotulo="Tipo de cronômetro"
          className="sessao-modos"
        />
      </div>

      <div className="sessao-rapidos">
        {rapidos.map((minutos) => (
          <button
            type="button"
            className="chip"
            onClick={() => iniciar(modo, minutos)}
            key={minutos}
          >
            {minutos} min
          </button>
        ))}
        <button
          type="button"
          className="chip"
          aria-expanded={outro}
          onClick={() => setOutro((aberto) => !aberto)}
        >
          Outro
        </button>
        {outro && (
          <label className="sessao-personalizado">
            <span className="sr-only">Minutos personalizados</span>
            <input
              type="number"
              min="1"
              max="720"
              inputMode="numeric"
              value={personalizado}
              onChange={(e) => setPersonalizado(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && Number(personalizado)) comecarPersonalizado();
              }}
              placeholder="min"
              // Abrir o "Outro" é pedir para digitar: o foco já vai para
              // o campo, sem um segundo toque.
              autoFocus
            />
            <button
              type="button"
              className="btn-ghost"
              disabled={!Number(personalizado)}
              onClick={comecarPersonalizado}
            >
              Iniciar
            </button>
          </label>
        )}
      </div>
    </section>
  );
}

export default ConfigurarTimer;
