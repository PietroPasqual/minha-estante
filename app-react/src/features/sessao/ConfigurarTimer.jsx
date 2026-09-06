import { useState } from "react";
import { formatarDuracao, restanteDoTimer } from "../../lib/sessaoLeitura";
import { useStore } from "../../store/useStore";
import "./sessao.css";

// ---------- Um controle, dois cronômetros ----------
// O limite de leitura e o cronômetro de pausa são INDEPENDENTES por
// decisão do produto — pausar a leitura não é o mesmo que entrar em
// intervalo —, mas a interface dos dois é a mesma: valores rápidos, um
// campo personalizado, e iniciar/pausar/retomar/acrescentar/cancelar.
//
// Um componente só, parametrizado pelo `tipo`, em vez de dois quase
// iguais: são as ações da loja que diferem, e elas entram por nome.
// Duas cópias divergiriam no primeiro ajuste feito só de um lado.
const RAPIDOS = { leitura: [15, 25, 45], pausa: [5, 10, 15] };

function ConfigurarTimer({ titulo, tipo, timer, agora }) {
  const [personalizado, setPersonalizado] = useState("");
  const inicio = useStore((s) =>
    tipo === "leitura" ? s.iniciarLimiteLeitura : s.iniciarCronometroPausa
  );
  const pausar = useStore((s) =>
    tipo === "leitura" ? s.pausarLimiteLeitura : s.pausarCronometroPausa
  );
  const retomar = useStore((s) =>
    tipo === "leitura" ? s.retomarLimiteLeitura : s.retomarCronometroPausa
  );
  const cancelar = useStore((s) =>
    tipo === "leitura" ? s.cancelarLimiteLeitura : s.cancelarCronometroPausa
  );
  const acrescentar = useStore((s) =>
    tipo === "leitura" ? s.acrescentarLimiteLeitura : s.acrescentarCronometroPausa
  );
  const rapidos = tipo === "leitura" ? RAPIDOS.leitura : RAPIDOS.pausa;
  const ativo = ["em_andamento", "pausado"].includes(timer.estado);
  const restante = restanteDoTimer(timer, agora);

  return (
    // A faixa do topo diz QUAL cronômetro é, com os mesmos tokens que os
    // status das obras usam: vermelho é leitura, azul é pausa.
    <section className={`sessao-timer ${tipo === "pausa" ? "de-pausa" : ""}`} aria-label={titulo}>
      <div className="sessao-timer-topo">
        <strong>{titulo}</strong>
        {ativo && (
          <span
            className="sessao-relogio mono"
            role="timer"
            aria-label={`${titulo}: ${formatarDuracao(restante)}`}
          >
            {formatarDuracao(restante)}
          </span>
        )}
      </div>

      {!ativo && timer.estado !== "finalizado" && (
        <div className="sessao-rapidos">
          {rapidos.map((minutos) => (
            <button type="button" className="chip" onClick={() => inicio(minutos)} key={minutos}>
              {minutos} min
            </button>
          ))}
          <label className="sessao-personalizado">
            <span className="sr-only">Minutos personalizados</span>
            <input
              type="number"
              min="1"
              max="720"
              inputMode="numeric"
              value={personalizado}
              onChange={(e) => setPersonalizado(e.target.value)}
              placeholder="min"
            />
            <button
              type="button"
              className="btn-ghost"
              disabled={!Number(personalizado)}
              onClick={() => {
                if (inicio(personalizado)) setPersonalizado("");
              }}
            >
              Iniciar
            </button>
          </label>
        </div>
      )}

      {timer.estado === "finalizado" && (
        <div className="sessao-finalizado">
          <span role="status">Tempo concluído.</span>
          <button type="button" className="btn-ghost" onClick={() => inicio(rapidos[0])}>
            Reiniciar
          </button>
        </div>
      )}

      {ativo && (
        <div className="sessao-timer-acoes">
          <button
            type="button"
            className="btn-ghost"
            onClick={timer.estado === "pausado" ? retomar : pausar}
          >
            {timer.estado === "pausado" ? "Retomar" : "Pausar"}
          </button>
          <button type="button" className="btn-ghost" onClick={() => acrescentar(5)}>
            +5 min
          </button>
          <button type="button" className="btn-ghost danger" onClick={cancelar}>
            Cancelar
          </button>
        </div>
      )}
    </section>
  );
}

export default ConfigurarTimer;
