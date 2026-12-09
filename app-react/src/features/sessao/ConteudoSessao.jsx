import { useEffect, useId, useRef, useState } from "react";
import Capa from "../../components/Capa";
import { IconEngrenagem } from "../../components/Icons";
import { fmtChap, hostOf, progressoDe, tipoDe } from "../../lib/helpers";
import { urlDoLink } from "../../lib/linkDaObra";
import { trocarObra } from "../../lib/obras";
import { capTravado } from "../../lib/releitura";
import { NOTA_NAO_SALVA, PENDENTE, RECUSADO, TEMPORARIO } from "../../lib/resultado-gravacao";
import {
  metasDaSessao,
  progressoDaMeta,
  relogioDaSessao,
  resumoDaSessao,
  saltoDaSessao,
} from "../../lib/ritmoDaSessao";
import { decorridoDaSessao, formatarDuracao, restanteDoTimer } from "../../lib/sessaoLeitura";
import { useStore } from "../../store/useStore";
import { avancoDaSessao, timerEmCena } from "./derivados";
import BotaoJanelinha from "./BotaoJanelinha";
import ConfigurarTimer from "./ConfigurarTimer";
import "./sessao.css";

// ---------- o mesmo conteúdo em dois tamanhos ----------
// Modo Foco e painel flutuante mostram a MESMA sessão: obra, estado,
// tempo e os cronômetros. O que muda é quanto cabe — daí o `compacto`, e
// não dois componentes.
//
// Manter um só é o que garante que o tempo no painel e no foco nunca
// discordem: eles leem a mesma linha de código.
const rotuloProgresso = (obra) =>
  `${tipoDe(obra).unidadeLonga} ${obra.chapter || 0}${obra.last_chapter != null ? ` de ${obra.last_chapter}` : ""}`;

const rotuloEstado = (estado, obra) =>
  ({ lendo: obra ? tipoDe(obra).verbo : "Lendo", pausado: "Pausado", intervalo: "Pausa" })[
    estado
  ] || "Sessão";

// "capítulos", "episódios", "páginas", "minutos": as quatro unidades
// longas fazem o plural com um "s".
const plural = (tipo, n) =>
  `${tipo.unidadeLonga.toLowerCase()}${Math.abs(Number(n)) === 1 ? "" : "s"}`;

// ---------- o número que se toca para digitar ----------
// Quem leu cinco capítulos num site e voltou não quer tocar no "+" cinco
// vezes, nem lembrar que existe um campo em outra tela: toca no número e
// digita onde parou. Enter (ou sair do campo) grava; Esc desiste — e só
// desiste do número, sem fechar o Modo Foco junto.
function NumeroDoCapitulo({ obra, tipo }) {
  const definirCap = useStore((s) => s.definirCap);
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState("");
  const botao = useRef(null);
  // ---------- o campo fecha UMA vez ----------
  // Enter fecha o campo, e o campo que some pode ainda disparar o `blur`
  // — e um segundo `gravar` mandaria o mesmo número duas vezes. Pior, o
  // Esc: se o `blur` da saída gravasse, "desistir" salvaria o número que
  // a pessoa acabou de desistir de salvar. A guarda é uma referência, e
  // não estado, porque o `blur` chega antes do próximo desenho.
  const fechado = useRef(true);
  const devolverFoco = useRef(false);
  const atual = Number(obra.chapter) || 0;

  useEffect(() => {
    // Enter e Esc devolvem o foco ao número (o teclado não pode cair no
    // começo da página); sair clicando em outro lugar, não.
    if (!editando && devolverFoco.current) {
      devolverFoco.current = false;
      botao.current?.focus();
    }
  }, [editando]);

  const fechar = (salvar, pelaTecla = false) => {
    if (fechado.current) return;
    fechado.current = true;
    devolverFoco.current = pelaTecla;
    setEditando(false);
    const n = Number(String(valor).replace(",", "."));
    if (!salvar || valor === "" || !Number.isFinite(n) || n < 0 || n === atual) return;
    definirCap(obra.id, n);
  };

  if (editando) {
    return (
      <input
        className="sessao-numero-campo display"
        type="number"
        inputMode="decimal"
        min="0"
        step="any"
        value={valor}
        aria-label={`${tipo.unidadeLonga} em que você está`}
        // O campo só nasce porque a pessoa tocou no número para digitar.
        autoFocus
        onFocus={(e) => e.target.select()}
        onChange={(e) => setValor(e.target.value)}
        onBlur={() => fechar(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            fechar(true, true);
          } else if (e.key === "Escape") {
            // Esc desiste do número, e só dele: sem o `stopPropagation`
            // o mesmo Esc fecharia o Modo Foco inteiro.
            e.preventDefault();
            e.stopPropagation();
            fechar(false, true);
          }
        }}
      />
    );
  }
  return (
    <button
      type="button"
      ref={botao}
      className="sessao-numero display"
      onClick={() => {
        fechado.current = false;
        setValor(String(atual));
        setEditando(true);
      }}
      aria-label={`${tipo.unidadeLonga} ${fmtChap(atual)} — tocar para digitar`}
      title="Toque para digitar onde você parou"
    >
      {fmtChap(atual)}
    </button>
  );
}

// ---------- a meta rápida da sessão ----------
// "+5 nesta sessão": um alvo pequeno, só desta sessão e só deste
// aparelho (ele mora na sessão, e não no banco). Sem meta, três pílulas na
// escala da unidade; com meta, a barra fina "2 / 5 cap." e um jeito de
// tirá-la.
//
// O anúncio de meta batida mora num `role="status"` que existe SEMPRE,
// vazio até a hora: região que nasce já com o texto dentro não é lida por
// todo leitor de tela.
function MetaDaSessao({ sessao, obra, tipo, feito }) {
  const definirMeta = useStore((s) => s.definirMetaSessao);
  const progresso = progressoDaMeta(feito, sessao.metaSessao);
  return (
    <div className={`sessao-meta ${progresso?.batida ? "batida" : ""}`}>
      <div className="sessao-meta-linha">
        {progresso ? (
          <>
            <span className="sessao-meta-rotulo">Meta da sessão</span>
            <span className="sessao-meta-conta mono">
              {fmtChap(progresso.feito)} / {fmtChap(progresso.meta)} {tipo.unidade}
            </span>
            <div className="sessao-meta-barra" aria-hidden="true">
              <span style={{ transform: `scaleX(${progresso.fracao})` }} />
            </div>
            <button
              type="button"
              className="sessao-meta-tirar"
              onClick={() => definirMeta(null)}
              aria-label="Tirar a meta da sessão"
            >
              ×
            </button>
          </>
        ) : (
          <>
            <span className="sessao-meta-rotulo">Meta da sessão</span>
            <div className="sessao-meta-pilulas">
              {metasDaSessao(obra.tipo).map((n) => (
                <button
                  type="button"
                  key={n}
                  className="tagchip"
                  onClick={() => definirMeta(n)}
                  aria-label={`Meta de ${n} ${plural(tipo, n)} nesta sessão`}
                >
                  +{n}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      <p className="sessao-meta-status" role="status">
        {progresso?.batida ? "Meta da sessão batida ✓" : ""}
      </p>
    </div>
  );
}

// ---------- a anotação, sem sair do foco ----------
// "Onde parei", uma teoria, uma citação: é a MESMA anotação privada do
// formulário da obra, aberta aqui num campo que recolhe.
//
// A marca de pública segue a regra do formulário: publicar é um ato sobre
// o texto. Editar uma anotação pública mantém a marca (o texto continua
// existindo); apagá-la apaga a marca junto. Por isso o aviso aparece aqui
// quando ela é pública — quem anota "teoria: o vilão é o pai" no meio da
// leitura precisa saber que aquilo está no perfil.
function Anotacao({ obra, id, aoFechar }) {
  const mostrarToast = useStore((s) => s.mostrarToast);
  const [texto, setTexto] = useState(obra.notes || "");
  const [salvando, setSalvando] = useState(false);
  const mudou = texto.trim() !== (obra.notes || "").trim();

  const salvar = async () => {
    const loja = useStore.getState();
    const antes = loja.obras.find((o) => o.id === obra.id);
    if (!antes) return;
    const limpo = texto.trim();
    const campos = { notes: limpo || null, notes_publica: !!limpo && !!antes.notes_publica };
    const volta = { notes: antes.notes ?? null, notes_publica: !!antes.notes_publica };
    setSalvando(true);
    loja.definirObras(trocarObra(loja.obras, obra.id, campos));
    const resultado = await useStore.getState().salvarCampos(obra.id, campos, "anotação");
    setSalvando(false);
    // A tela não pode mostrar uma anotação que o banco não tem: ela
    // pareceria guardada e sumiria no próximo carregamento. (A recusa
    // inteira já é desfeita pelo `reverterObra` do próprio salvarCampos.)
    if (resultado === NOTA_NAO_SALVA) {
      const loja2 = useStore.getState();
      loja2.definirObras(trocarObra(loja2.obras, obra.id, volta));
      return;
    }
    if (resultado === RECUSADO) return;
    // O aviso diz onde a anotação ficou de verdade: sem conexão ela
    // espera no aparelho, e sem onde guardar ela só vive nesta aba.
    let aviso = limpo ? "Anotação salva." : "Anotação apagada.";
    if (resultado === PENDENTE) aviso = "Sem conexão — anotação guardada no aparelho.";
    if (resultado === TEMPORARIO) aviso = "Anotação guardada só nesta aba.";
    mostrarToast(aviso);
    aoFechar();
  };

  return (
    <div className="sessao-anotacao" id={id}>
      <label className="sr-only" htmlFor={`${id}-campo`}>
        Anotação de {obra.name}
      </label>
      <textarea
        id={`${id}-campo`}
        rows="3"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder="Onde parei, uma teoria, uma citação…"
        // O campo só existe porque a pessoa tocou em "Anotar".
        autoFocus
      />
      {obra.notes_publica && !!texto.trim() && (
        <p className="label-hint">Esta anotação é pública: ela aparece no seu perfil.</p>
      )}
      <div className="sessao-anotacao-acoes">
        <button type="button" className="btn-ghost" onClick={aoFechar}>
          Fechar
        </button>
        <button
          type="button"
          className="btn-primary"
          disabled={!mudou || salvando}
          onClick={salvar}
        >
          Salvar anotação
        </button>
      </div>
    </div>
  );
}

// ---------- as preferências, fora do caminho ----------
// "Som ao terminar" fechava a tela solto no rodapé, como se fosse parte
// dos cronômetros. Ele é uma preferência — muda pouco, e não é o que se
// procura ao abrir o foco —, então mora atrás da engrenagem do cabeçalho,
// junto dos atalhos de teclado, que até aqui ninguém tinha como descobrir.
function Preferencias() {
  const som = useStore((s) => s.somSessaoPermitido);
  const alternarSom = useStore((s) => s.alternarSomSessao);
  const [aberto, setAberto] = useState(false);
  const caixa = useRef(null);
  const botao = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!aberto) return undefined;
    const fora = (e) => {
      if (caixa.current && !caixa.current.contains(e.target)) setAberto(false);
    };
    // Esc fecha a caixa, e só ela. A escuta é do documento porque o Modo
    // Foco escuta o Esc na JANELA (ver `useFocoPreso`), que vem depois do
    // documento no caminho do evento: parar aqui é o que impede o mesmo
    // Esc de fechar o foco inteiro.
    const tecla = (e) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setAberto(false);
      botao.current?.focus();
    };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", tecla);
    };
  }, [aberto]);

  return (
    <div className="sessao-ajustes" ref={caixa}>
      <button
        type="button"
        ref={botao}
        className="sessao-ajustes-botao"
        aria-label="Preferências da sessão"
        aria-expanded={aberto}
        aria-controls={id}
        onClick={() => setAberto((a) => !a)}
      >
        <IconEngrenagem aria-hidden="true" />
      </button>
      {aberto && (
        <div className="sessao-ajustes-caixa" id={id} role="group" aria-label="Preferências">
          <label className="sessao-som">
            <input type="checkbox" checked={som} onChange={alternarSom} /> Som ao terminar
          </label>
          <p className="sessao-teclas">
            No teclado: <kbd>+</kbd> avança 1 e <kbd>−</kbd> volta 1.
          </p>
        </div>
      )}
    </div>
  );
}

// ---------- o painel: a sessão inteira em duas linhas ----------
// Sem cronômetro correndo, o painel mostra o relógio da SESSÃO — antes ele
// ficava sem número nenhum, e a sessão parecia parada. O "+1" mora aqui
// porque o painel é justamente a sessão "fora do foco", enquanto se lê em
// outro lugar.
function Compacto({ sessao, obra, agora }) {
  const mudarCap = useStore((s) => s.mudarCap);
  const tipo = obra && tipoDe(obra);
  const travado = obra && capTravado(obra);
  const cena = timerEmCena(sessao);
  const correndo = cena && !cena.terminou;
  const tempo = correndo
    ? formatarDuracao(restanteDoTimer(cena.timer, agora))
    : relogioDaSessao(decorridoDaSessao(sessao, agora));
  const rotuloTempo = correndo ? (cena.modo === "pausa" ? "Pausa" : "Foco") : "Sessão";
  const progresso = obra && progressoDaMeta(avancoDaSessao(sessao, obra), sessao.metaSessao);
  return (
    <>
      <div className={`sessao-painel-obra ${obra ? "" : "sem-capa"}`}>
        {/* Sem obra a capa não vira um quadrado vazio: ela simplesmente
            não existe, e o nome da sessão ocupa a linha inteira — o
            `sem-capa` tira a coluna dela da grade. */}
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
          <small>
            {rotuloEstado(sessao.estado, obra)}
            {obra ? ` · ${tipo.unidade} ${fmtChap(obra.chapter || 0)}` : ""}
          </small>
        </span>
        {obra && !travado && (
          <button
            type="button"
            className="sessao-painel-mais"
            onClick={() => mudarCap(obra.id, 1)}
            aria-label={`Aumentar ${tipo.unidadeLonga.toLowerCase()}`}
            title="Também com + ou ↑ quando o painel está em foco"
          >
            +1
          </button>
        )}
      </div>
      <div className="sessao-painel-linha">
        <span className="sessao-painel-rotulo">{rotuloTempo}</span>
        <span
          className={`sessao-painel-tempo mono ${correndo ? cena.modo : "relogio"}`}
          role="timer"
          aria-label={`${rotuloTempo}: ${tempo}`}
        >
          {tempo}
        </span>
        {progresso && (
          <span className={`sessao-painel-meta mono ${progresso.batida ? "batida" : ""}`}>
            meta {fmtChap(progresso.feito)}/{fmtChap(progresso.meta)}
            {progresso.batida ? " ✓" : ""}
          </span>
        )}
      </div>
    </>
  );
}

function ConteudoSessao({ obra, agora, compacto = false }) {
  const sessao = useStore((s) => s.sessaoLeitura);
  const mudarCap = useStore((s) => s.mudarCap);
  const reler = useStore((s) => s.reler);
  const alternarPausa = useStore((s) => s.alternarPausaSessao);
  const voltarParaLeitura = useStore((s) => s.voltarParaLeitura);
  const abrirEscolha = useStore((s) => s.abrirEscolhaFoco);
  const [anotando, setAnotando] = useState(false);
  const idAnotacao = useId();
  const obraId = obra?.id;

  // ---------- os atalhos do teclado, só no foco ----------
  // "+" avança e "−" volta, como os dois botões ao lado do número. Fora
  // de campo de texto (lá o "−" é o sinal do número) e só com o foco
  // dentro do Modo Foco: com outro modal por cima, a tecla é dele.
  useEffect(() => {
    if (compacto || !obraId) return undefined;
    const noTeclado = (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const delta = { "+": 1, "-": -1, "−": -1 }[e.key];
      if (!delta) return;
      const alvo = e.target;
      if (alvo?.closest?.("input, textarea, select, [contenteditable='true']")) return;
      if (alvo !== document.body && !alvo?.closest?.(".sessao-foco")) return;
      const atual = useStore.getState().obras.find((o) => o.id === obraId);
      if (!atual || capTravado(atual)) return;
      e.preventDefault();
      mudarCap(obraId, delta);
    };
    window.addEventListener("keydown", noTeclado);
    return () => window.removeEventListener("keydown", noTeclado);
  }, [compacto, obraId, mudarCap]);

  if (!sessao) return null;
  if (compacto) return <Compacto sessao={sessao} obra={obra} agora={agora} />;

  const tipo = obra && tipoDe(obra);
  const travado = obra && capTravado(obra);
  const relogio = relogioDaSessao(decorridoDaSessao(sessao, agora));
  const avanco = avancoDaSessao(sessao, obra);
  const minutos = decorridoDaSessao(sessao, agora) / 60000;
  const ritmo =
    obra &&
    avanco !== null &&
    resumoDaSessao(
      minutos,
      sessao.capituloInicial,
      obra.chapter || 0,
      obra.last_chapter,
      tipo.unidade,
      tipo.unidadeLonga
    );
  const pct = obra ? progressoDe(obra) : null;
  const url = obra ? urlDoLink(obra.link) : null;
  const salto = obra ? saltoDaSessao(obra.tipo) : 5;

  return (
    <>
      {/* ---------- a linha do topo: o estado, o relógio e as preferências ----------
          O relógio da sessão mora no selo do estado ("Lendo · 14:28") e
          corre só enquanto se lê: pausar a sessão ou entrar no intervalo o
          congela. Antes não havia relógio nenhum, e a sessão parecia parada
          até alguém ligar um cronômetro. */}
      <div className="sessao-topo">
        <span className={`sessao-estado mono ${sessao.estado}`}>
          <span className="sessao-estado-rotulo">{rotuloEstado(sessao.estado, obra)}</span>
          <span aria-hidden="true"> · </span>
          <span
            className="sessao-estado-relogio"
            role="timer"
            aria-label={`Tempo de sessão: ${relogio}`}
          >
            {relogio}
          </span>
        </span>
        <Preferencias />
      </div>

      {/* ---------- o cabeçalho depende de haver obra ----------
          A sessão pode ser só o cronômetro ("não precisa colocar uma
          obra em si, pode ser só o timer com o tempo"). Sem obra não há
          capa, nome nem capítulo para mostrar — no lugar entra uma linha
          que diz o que a sessão é e oferece pendurar uma obra. */}
      {obra ? (
        <header className="sessao-foco-cabecalho">
          <Capa
            url={obra.cover_url}
            nome={obra.name}
            baseClass="sessao-foco-capa"
            placeholderClassName="sessao-foco-capa sessao-foco-placeholder display"
          />
          <div className="sessao-foco-obra">
            <h2>{obra.name}</h2>
            <button type="button" className="link-btn sessao-trocar" onClick={abrirEscolha}>
              Trocar obra
            </button>
          </div>

          {/* O número aparece UMA vez: a frase inteira ("Capítulo 12 de
              140") é o rótulo do grupo, para quem lê pela tela, e quem lê
              com os olhos vê o número no lugar onde ele muda — e pode
              tocar nele para digitar.

              `role="group"` não é enfeite: `aria-label` em `div` pelado
              não chega a leitor de tela nenhum. */}
          <div className="sessao-progresso" role="group" aria-label={rotuloProgresso(obra)}>
            <span className="sessao-progresso-rotulo">{tipo.unidadeLonga}</span>
            {!travado && (
              <button
                type="button"
                className="stepper stepper-menos"
                onClick={() => mudarCap(obra.id, -1)}
                aria-label={`Diminuir ${tipo.unidadeLonga.toLowerCase()}`}
              >
                −
              </button>
            )}
            {travado ? (
              <strong className="display">{fmtChap(obra.chapter || 0)}</strong>
            ) : (
              <NumeroDoCapitulo obra={obra} tipo={tipo} />
            )}
            <button
              type="button"
              // O "+" veste o primário do card (`stepper-mais`): é o toque
              // de quase toda sessão.
              className={travado ? "btn-reler" : "stepper stepper-mais"}
              onClick={() => (travado ? reler(obra.id) : mudarCap(obra.id, 1))}
              aria-label={
                travado
                  ? `${tipo.reVerbo} ${obra.name}`
                  : `Aumentar ${tipo.unidadeLonga.toLowerCase()}`
              }
            >
              {travado ? `↺ ${tipo.reVerbo}` : "+"}
            </button>
            {/* O salto: quem leu cinco capítulos fora daqui toca UMA vez.
                Livro (páginas) e filme (minutos) andam de 10. */}
            {!travado && (
              <button
                type="button"
                className="sessao-salto"
                onClick={() => mudarCap(obra.id, salto)}
                aria-label={`Avançar ${salto} ${plural(tipo, salto)}`}
              >
                +{salto}
              </button>
            )}
            {obra.last_chapter != null && (
              <span className="sessao-progresso-total">de {obra.last_chapter}</span>
            )}
          </div>
        </header>
      ) : (
        <header className="sessao-foco-cabecalho sem-obra">
          <div className="sessao-foco-obra">
            <h2>Sessão de leitura</h2>
          </div>
          <button type="button" className="btn-ghost sessao-escolher" onClick={abrirEscolha}>
            Escolher obra
          </button>
        </header>
      )}

      {obra && (
        <div className="sessao-obra-rodape">
          {/* A barra fina da obra: quanto do total já foi. Decorativa — o
              rótulo do grupo acima já diz "12 de 140" em palavras. */}
          {pct != null && (
            <div className="sessao-barra-obra" aria-hidden="true">
              <span style={{ transform: `scaleX(${pct / 100})` }} />
            </div>
          )}

          {/* ---------- o ritmo, vivo ----------
              A conta do `ritmoDaSessao` só aparecia na pergunta de
              encerrar — quando a leitura já tinha acabado e ela não mudava
              mais nada. Aqui ela muda a cada capítulo marcado. */}
          <p className="sessao-ritmo">
            {ritmo || "Nada registrado nesta sessão ainda — o ritmo aparece aqui."}
          </p>

          {!travado && avanco !== null && (
            <MetaDaSessao sessao={sessao} obra={obra} tipo={tipo} feito={Math.max(0, avanco)} />
          )}
        </div>
      )}

      {/* ---------- sair para ler, e voltar ----------
          O link da obra abre onde ela é lida, em outra aba; a janelinha,
          ao lado, acompanha a sessão por cima de tudo. Os dois respondem
          a mesma pergunta — "vou ler agora" — e por isso moram juntos.

          A fileira existe mesmo sem obra, só com a janelinha: o botão dela
          fecha a janelinha ao sair da tela, e ele não pode mudar de lugar
          na árvore quando a obra chega — senão escolher a obra fecharia a
          janelinha que a pessoa acabou de abrir. */}
      <div className="sessao-atalhos">
        {url && (
          <a
            className="sessao-atalho sessao-link"
            href={url}
            target="_blank"
            rel="noopener noreferrer"
          >
            Abrir em {hostOf(url)} ↗
          </a>
        )}
        <BotaoJanelinha />
        {obra && (
          <button
            type="button"
            className={`sessao-atalho ${anotando ? "on" : ""}`}
            aria-expanded={anotando}
            aria-controls={anotando ? idAnotacao : undefined}
            onClick={() => setAnotando((a) => !a)}
          >
            Anotar
          </button>
        )}
      </div>
      {obra && anotando && (
        <Anotacao key={obra.id} obra={obra} id={idAnotacao} aoFechar={() => setAnotando(false)} />
      )}

      <ConfigurarTimer sessao={sessao} agora={agora} />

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
    </>
  );
}

export default ConteudoSessao;
