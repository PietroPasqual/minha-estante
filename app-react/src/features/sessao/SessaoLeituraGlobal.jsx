import { useEffect, useMemo, useRef, useState } from "react";
import Modal from "../../components/Modal";
import Capa from "../../components/Capa";
import { IconLivroAberto } from "../../components/Icons";
import { formatarDuracao, restanteDoTimer } from "../../lib/sessaoLeitura";
import { useStore } from "../../store/useStore";
import "./sessao.css";

const RAPIDOS_LEITURA = [15, 25, 45];
const RAPIDOS_PAUSA = [5, 10, 15];

const rotuloEstado = (estado) =>
  ({ lendo: "Lendo", pausado: "Pausado", intervalo: "Pausa" })[estado] || "Sessão";

function avisarConclusao(tipo, comSom) {
  const titulo = tipo === "pausa" ? "Pausa concluída" : "Tempo de leitura concluído";
  if (typeof Notification !== "undefined" && Notification.permission === "granted") {
    try {
      new Notification(titulo, { body: "Abra o Estanty para continuar sua sessão." });
    } catch {
      // A permissão pode ser revogada entre a conferência e a criação.
    }
  }
  if (!comSom) return;
  try {
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return;
    const contexto = new AudioCtx();
    const oscilador = contexto.createOscillator();
    const ganho = contexto.createGain();
    oscilador.frequency.value = 660;
    ganho.gain.setValueAtTime(0.05, contexto.currentTime);
    ganho.gain.exponentialRampToValueAtTime(0.001, contexto.currentTime + 0.35);
    oscilador.connect(ganho).connect(contexto.destination);
    oscilador.start();
    oscilador.stop(contexto.currentTime + 0.35);
  } catch {
    // Som é melhoria opcional: sessão e aviso visual continuam funcionando.
  }
}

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
  const rapidos = tipo === "leitura" ? RAPIDOS_LEITURA : RAPIDOS_PAUSA;
  const ativo = ["em_andamento", "pausado"].includes(timer.estado);
  const restante = restanteDoTimer(timer, agora);

  return (
    <section className="sessao-timer" aria-label={titulo}>
      <div className="sessao-timer-topo">
        <strong>{titulo}</strong>
        {ativo && (
          <span className="sessao-relogio mono" role="timer" aria-label={`${titulo}: ${formatarDuracao(restante)}`}>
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
          <button type="button" className="btn-ghost" onClick={timer.estado === "pausado" ? retomar : pausar}>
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
        <div>
          <span className="sessao-estado mono">{rotuloEstado(sessao.estado)}</span>
          <h2>{obra.name}</h2>
          <p>
            Capítulo {obra.chapter || 0}
            {obra.last_chapter != null ? ` de ${obra.last_chapter}` : ""}
          </p>
        </div>
      </header>

      <div className="sessao-progresso" aria-label="Controles de progresso">
        <button type="button" className="stepper" onClick={() => mudarCap(obra.id, -1)} aria-label="Diminuir capítulo">
          −
        </button>
        <strong className="display">{obra.chapter || 0}</strong>
        <button type="button" className="stepper" onClick={() => mudarCap(obra.id, 1)} aria-label="Aumentar capítulo">
          +
        </button>
      </div>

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
        <label className="sessao-som">
          <input type="checkbox" checked={som} onChange={alternarSom} /> Som ao terminar
        </label>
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
    </>
  );
}

function ModoFoco({ obra, agora }) {
  const fechar = useStore((s) => s.fecharModoFoco);
  const pedirEncerrar = useStore((s) => s.pedirEncerrarSessao);
  return (
    <Modal onClose={fechar} className="sessao-foco" rotulo="Modo Foco">
      <button type="button" className="sessao-sair-foco" onClick={fechar}>
        Sair do foco
      </button>
      <ConteudoSessao obra={obra} agora={agora} />
      <div className="modal-actions fixa">
        <button type="button" className="btn-ghost danger" onClick={pedirEncerrar}>
          Encerrar sessão
        </button>
        <button type="button" className="btn-primary" onClick={fechar}>
          Continuar no painel
        </button>
      </div>
    </Modal>
  );
}

function PainelFlutuante({ obra, agora }) {
  const painel = useStore((s) => s.painelSessao);
  const atualizarPainel = useStore((s) => s.atualizarPainelSessao);
  const abrirFoco = useStore((s) => s.abrirModoFoco);
  const alternarPausa = useStore((s) => s.alternarPausaSessao);
  const voltarParaLeitura = useStore((s) => s.voltarParaLeitura);
  const pedirEncerrar = useStore((s) => s.pedirEncerrarSessao);
  const sessao = useStore((s) => s.sessaoLeitura);
  const caixa = useRef(null);
  const arraste = useRef(null);
  const [posicao, setPosicao] = useState({ x: painel.x, y: painel.y });
  const posicaoAtual = useRef(posicao);

  const limitar = (x, y) => {
    const largura = caixa.current?.offsetWidth || (painel.minimizado ? 58 : 290);
    const altura = caixa.current?.offsetHeight || (painel.minimizado ? 58 : 150);
    const margem = 10;
    const reservaInferior = window.innerWidth <= 559 ? 86 : 12;
    return {
      x: Math.min(Math.max(margem, x), Math.max(margem, window.innerWidth - largura - margem)),
      y: Math.min(
        Math.max(margem, y),
        Math.max(margem, window.innerHeight - altura - reservaInferior)
      ),
    };
  };

  const garantirPosicao = () => {
    const largura = caixa.current?.offsetWidth || (painel.minimizado ? 58 : 290);
    const altura = caixa.current?.offsetHeight || (painel.minimizado ? 58 : 150);
    const inicial = {
      x: posicao.x ?? window.innerWidth - largura - 16,
      y: posicao.y ?? window.innerHeight - altura - (window.innerWidth <= 559 ? 92 : 16),
    };
    const segura = limitar(inicial.x, inicial.y);
    posicaoAtual.current = segura;
    setPosicao(segura);
    atualizarPainel(segura);
  };

  useEffect(() => {
    garantirPosicao();
    const redimensionar = () => garantirPosicao();
    window.addEventListener("resize", redimensionar);
    return () => window.removeEventListener("resize", redimensionar);
    // A posição é recalculada quando o tamanho visual do painel muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [painel.minimizado]);

  const iniciarArraste = (e) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    arraste.current = { id: e.pointerId, x: e.clientX, y: e.clientY, origem: posicao };
  };
  const mover = (e) => {
    const atual = arraste.current;
    if (!atual || atual.id !== e.pointerId) return;
    const nova = limitar(atual.origem.x + e.clientX - atual.x, atual.origem.y + e.clientY - atual.y);
    posicaoAtual.current = nova;
    setPosicao(nova);
  };
  const terminar = (e) => {
    if (arraste.current?.id !== e.pointerId) return;
    arraste.current = null;
    atualizarPainel(posicaoAtual.current);
  };
  const moverTeclado = (e) => {
    const delta = e.shiftKey ? 24 : 8;
    const direcoes = { ArrowLeft: [-delta, 0], ArrowRight: [delta, 0], ArrowUp: [0, -delta], ArrowDown: [0, delta] };
    if (!direcoes[e.key]) return;
    e.preventDefault();
    const [dx, dy] = direcoes[e.key];
    const nova = limitar(posicao.x + dx, posicao.y + dy);
    posicaoAtual.current = nova;
    setPosicao(nova);
    atualizarPainel(nova);
  };

  if (!sessao || !obra) return null;
  return (
    <aside
      ref={caixa}
      className={`sessao-painel ${painel.minimizado ? "minimizado" : ""}`}
      style={{ left: posicao.x ?? 16, top: posicao.y ?? 16 }}
      aria-label="Sessão de leitura em andamento"
    >
      <button
        type="button"
        className="sessao-arrastar"
        aria-label="Mover painel da sessão"
        title="Arraste ou use as setas para mover"
        onPointerDown={iniciarArraste}
        onPointerMove={mover}
        onPointerUp={terminar}
        onPointerCancel={terminar}
        onKeyDown={moverTeclado}
      >
        ⠿
      </button>
      {painel.minimizado ? (
        <button type="button" className="sessao-bolha" onClick={() => atualizarPainel({ minimizado: false })} aria-label="Expandir sessão de leitura">
          <IconLivroAberto />
        </button>
      ) : (
        <>
          <div className="sessao-painel-conteudo">
            <ConteudoSessao obra={obra} agora={agora} compacto />
          </div>
          <div className="sessao-painel-acoes">
            <button type="button" onClick={abrirFoco}>Expandir</button>
            <button type="button" onClick={sessao.estado === "intervalo" ? voltarParaLeitura : alternarPausa}>
              {sessao.estado === "lendo" ? "Pausar" : "Retomar"}
            </button>
            <button type="button" onClick={() => atualizarPainel({ minimizado: true })}>Minimizar</button>
            <button type="button" className="danger" onClick={pedirEncerrar}>Encerrar</button>
          </div>
        </>
      )}
    </aside>
  );
}

export default function SessaoLeituraGlobal() {
  const sessao = useStore((s) => s.sessaoLeitura);
  const obras = useStore((s) => s.obras);
  // ---------- "a obra sumiu" e "a estante ainda não chegou" ----------
  // As duas situações têm o MESMO formato: `obras` vazio e nenhuma linha
  // com este id. Sem separá-las, quem reabria o app com sessão ativa
  // recebia "A obra desta sessão não está mais na estante" em TODA
  // abertura — porque a sessão é restaurada no import do módulo e a
  // estante só chega depois, por efeito (`obras: []`, `carregando: true`).
  //
  // O aviso oferece "Encerrar sessão" como ação principal, então o preço
  // do engano era a pessoa perder a sessão que acabou de reabrir.
  const carregando = useStore((s) => s.carregando);
  const user = useStore((s) => s.user);
  const foco = useStore((s) => s.modoFocoAberto);
  const antiga = useStore((s) => s.sessaoLeituraAntiga);
  const troca = useStore((s) => s.trocaSessaoPendente);
  const confirmarEncerrar = useStore((s) => s.confirmarEncerrarSessao);
  const reconciliar = useStore((s) => s.reconciliarCronometrosSessao);
  const evento = useStore((s) => s.eventoSessaoFinalizado);
  const limparEvento = useStore((s) => s.limparEventoSessao);
  const comSom = useStore((s) => s.somSessaoPermitido);
  const aceitarAntiga = useStore((s) => s.aceitarSessaoAntiga);
  const encerrar = useStore((s) => s.encerrarSessaoLeitura);
  const confirmarTroca = useStore((s) => s.confirmarTrocaSessao);
  const cancelarTroca = useStore((s) => s.cancelarTrocaSessao);
  const cancelarEncerrar = useStore((s) => s.cancelarEncerrarSessao);
  const [agora, setAgora] = useState(sessao?.atualizadaEm || 0);
  const obra = useMemo(() => obras.find((item) => item.id === sessao?.obraId), [obras, sessao?.obraId]);

  // ---------- a sessão é da conta, não do aparelho ----------
  // Ela vive no localStorage, e o `logout()` não a alcança: ele limpa o
  // prefixo `cache:` e as chaves de progresso, e a chave daqui é
  // `estante:sessao-leitura:v1`. Sem esta guarda, quem entrasse depois
  // veria a obra de quem saiu — que é justamente o que o cache da
  // estante tem o cuidado de evitar.
  //
  // `usuarioId == null` também encerra, e não é excesso: sessão sem dono
  // é sessão que não dá para provar que é sua. O caso existe — a sessão
  // nasce com `get().user?.id`, que é `undefined` se a obra for aberta
  // antes de a sessão de auth assentar —, e tratá-la como "de todos"
  // deixaria justamente a mais duvidosa atravessar a troca de conta.
  useEffect(() => {
    if (!user?.id || !sessao) return;
    if (sessao.usuarioId !== user.id) encerrar();
  }, [sessao, user?.id, encerrar]);

  useEffect(() => {
    const atualizar = () => {
      const instante = Date.now();
      setAgora(instante);
      reconciliar(instante);
    };
    atualizar();
    const intervalo = setInterval(atualizar, 1000);
    document.addEventListener("visibilitychange", atualizar);
    return () => {
      clearInterval(intervalo);
      document.removeEventListener("visibilitychange", atualizar);
    };
  }, [reconciliar]);

  useEffect(() => {
    if (!evento) return;
    avisarConclusao(evento, comSom);
    limparEvento();
  }, [evento, comSom, limparEvento]);

  if (!sessao) return null;

  return (
    <>
      {!foco && !antiga && !troca && !confirmarEncerrar && (
        <PainelFlutuante obra={obra} agora={agora} />
      )}
      {foco && !antiga && !troca && !confirmarEncerrar && obra && (
        <ModoFoco obra={obra} agora={agora} />
      )}

      {antiga && (
        <Modal onClose={encerrar} className="pequeno" rotulo="Sessão antiga encontrada">
          <h2>Sessão antiga</h2>
          <p>Esta sessão ficou mais de 24 horas sem atualização. Deseja retomá-la neste aparelho?</p>
          <div className="modal-actions">
            <button type="button" className="btn-ghost danger" onClick={encerrar}>Descartar</button>
            <button type="button" className="btn-primary" onClick={aceitarAntiga}>Retomar</button>
          </div>
        </Modal>
      )}

      {troca && (
        <Modal onClose={cancelarTroca} className="pequeno" rotulo="Substituir sessão de leitura">
          <h2>Trocar de obra?</h2>
          <p>Já existe uma sessão ativa. Iniciar “{troca.name}” encerrará a sessão atual.</p>
          <div className="modal-actions">
            <button type="button" className="btn-ghost" onClick={cancelarTroca}>Cancelar</button>
            <button type="button" className="btn-primary" onClick={confirmarTroca}>Substituir</button>
          </div>
        </Modal>
      )}

      {confirmarEncerrar && (
        <Modal onClose={cancelarEncerrar} className="pequeno" rotulo="Encerrar sessão de leitura">
          <h2>Encerrar sessão?</h2>
          <p>Os cronômetros desta sessão serão removidos deste aparelho. O progresso da obra não será alterado.</p>
          <div className="modal-actions">
            <button type="button" className="btn-ghost" onClick={cancelarEncerrar}>Continuar</button>
            <button type="button" className="btn-primary danger" onClick={encerrar}>Encerrar</button>
          </div>
        </Modal>
      )}

      {/* Só depois de a estante ter respondido: ver o comentário do
          `carregando` lá em cima. */}
      {!obra && !antiga && !carregando && (
        <Modal onClose={encerrar} className="pequeno" rotulo="Obra indisponível">
          <h2>Obra indisponível</h2>
          <p>A obra desta sessão não está mais na estante.</p>
          <div className="modal-actions">
            <button type="button" className="btn-primary" onClick={encerrar}>Encerrar sessão</button>
          </div>
        </Modal>
      )}
    </>
  );
}
