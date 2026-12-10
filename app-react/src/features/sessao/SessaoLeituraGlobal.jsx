import { useEffect, useMemo, useState } from "react";
import Capa from "../../components/Capa";
import { IconChama } from "../../components/Icons";
import Modal from "../../components/Modal";
import { useStore } from "../../store/useStore";
import { avisarConclusao } from "./avisos";
import ConteudoSessao from "./ConteudoSessao";
import PainelFlutuante from "./PainelFlutuante";
import { avancoDaSessao } from "./derivados";
import { fmtChap, tipoDe } from "../../lib/helpers";
import { nivelDe } from "../../lib/marcos";
import { modoDaMeta, xpDaSemana } from "../../lib/metaXp";
import { capTravado } from "../../lib/releitura";
import { ritmoCurto, ritmoDaSessao, tempoDaSessao } from "../../lib/ritmoDaSessao";
import { decorridoDaSessao } from "../../lib/sessaoLeitura";
import "./sessao.css";

// ---------- A sessão de leitura, e quem manda na tela ----------
// Uma sessão só existe por vez, e ela aparece de dois jeitos: o Modo
// Foco (um modal, que esconde o resto do app) e o painel flutuante (que
// convive com a navegação). Este arquivo decide QUAL dos dois está no ar
// e trata as quatro perguntas que interrompem os dois: sessão antiga,
// troca de obra, encerrar, e obra que saiu da estante.
//
// Ele é adiado por `lazy()` no App.jsx e só é montado quando há sessão —
// quem nunca usa o recurso não baixa nada disto.

function ModoFoco({ obra, agora }) {
  const fechar = useStore((s) => s.fecharModoFoco);
  const pedirEncerrar = useStore((s) => s.pedirEncerrarSessao);
  return (
    // `medio` é o degrau de 720px que o index.css já oferece. Sem ele o
    // `width: min(760px, …)` desta folha era LETRA MORTA: o `.modal` base
    // traz `max-width: 460px`, e max-width vence width. Medido no
    // Chromium com o DOM real — o Modo Foco desenhava 460px, cada coluna
    // de cronômetro ficava com 203 e os três atalhos quebravam 2+1.
    <Modal onClose={fechar} className="sessao-foco medio" rotulo="Modo Foco">
      <ConteudoSessao obra={obra} agora={agora} />
      {/* ---------- uma saída, e não duas com nomes diferentes ----------
          Havia um "Sair do foco" no alto que chamava este MESMO `fechar`.
          Dois botões para o mesmo ato, com duas frases e em pontas opostas
          da tela, fazem quem lê acreditar que fazem coisas diferentes — e
          a dúvida aqui é justamente a cara: "isto encerra a minha sessão?"

          Ficou o do rodapé porque ele responde a pergunta: diz PARA ONDE a
          sessão vai, não o que se está deixando. A faixa é `sticky`, então
          ele está sempre à vista, e o Esc continua fechando. */}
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
  const obra = useMemo(
    () => obras.find((item) => item.id === sessao?.obraId),
    [obras, sessao?.obraId]
  );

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

  // ---------- o fim do tempo também pergunta onde a pessoa parou ----------
  // Quando o limite de leitura apita, a pessoa acabou de parar de ler — é
  // o melhor momento para registrar onde, e não depois, de memória. Só
  // para a leitura (a pausa terminando não tem progresso a registrar) e
  // só com obra que ainda anda.
  // A pergunta mora na loja (`perguntaFimDoTempo`), acesa no mesmo
  // instante em que o limite termina — ver `reconciliarCronometrosSessao`.
  const fimDoTempo = useStore((s) => s.perguntaFimDoTempo);
  const fecharFimDoTempo = useStore((s) => s.fecharPerguntaFimDoTempo);
  useEffect(() => {
    if (!evento) return;
    avisarConclusao(evento, comSom);
    limparEvento();
  }, [evento, comSom, limparEvento]);

  if (!sessao) return null;
  // ---------- os minutos são os da SESSÃO ----------
  // Eram os do relógio da parede desde a criação (`agora - criadaEm`): a
  // hora do almoço com a sessão pausada entrava na conta, e o ritmo do
  // fim saía com metade da velocidade. O relógio da sessão só anda
  // enquanto se lê (ver `decorridoDaSessao`).
  const minutos = Math.max(0, Math.round(decorridoDaSessao(sessao, agora) / 60000));

  return (
    <>
      {!foco && !antiga && !troca && !confirmarEncerrar && (
        <PainelFlutuante obra={obra} agora={agora} />
      )}
      {/* Sem `&& obra`: a sessão pode ser só de cronômetro (ver
          `criarSessaoLeitura`), e nesse caso o foco abre igual — com o
          tempo no lugar da obra. O caso da obra que SUMIU continua
          coberto pelo aviso lá embaixo, que agora distingue os dois. */}
      {foco && !antiga && !troca && !confirmarEncerrar && <ModoFoco obra={obra} agora={agora} />}

      {antiga && (
        <Modal onClose={encerrar} className="pequeno" rotulo="Sessão antiga encontrada">
          <h2>Sessão antiga</h2>
          <p>
            Esta sessão ficou mais de 24 horas sem atualização. Deseja retomá-la neste aparelho?
          </p>
          <div className="modal-actions">
            <button type="button" className="btn-ghost danger" onClick={encerrar}>
              Descartar
            </button>
            <button type="button" className="btn-primary" onClick={aceitarAntiga}>
              Retomar
            </button>
          </div>
        </Modal>
      )}

      {troca && (
        <Modal onClose={cancelarTroca} className="pequeno" rotulo="Substituir sessão de leitura">
          <h2>Trocar de obra?</h2>
          <p>Já existe uma sessão ativa. Iniciar “{troca.name}” encerrará a sessão atual.</p>
          <div className="modal-actions">
            <button type="button" className="btn-ghost" onClick={cancelarTroca}>
              Cancelar
            </button>
            <button type="button" className="btn-primary" onClick={confirmarTroca}>
              Substituir
            </button>
          </div>
        </Modal>
      )}

      {fimDoTempo && !confirmarEncerrar && obra && !capTravado(obra) && (
        <EncerrarSessao
          fimDoTempo
          obra={obra}
          minutos={minutos}
          onContinuar={fecharFimDoTempo}
          onEncerrar={() => {
            fecharFimDoTempo();
            encerrar();
          }}
        />
      )}

      {/* ---------- com avanço, o fim é um recibo; sem ele, a pergunta ----------
          Quem marcou capítulos durante a sessão já disse onde parou: o
          que falta é ver o que a sessão rendeu. Quem não marcou nada
          (ou a sessão é só de cronômetro) recebe a pergunta de sempre. */}
      {confirmarEncerrar &&
        (obra && avancoDaSessao(sessao, obra) > 0 ? (
          <ReciboSessao
            sessao={sessao}
            obra={obra}
            onContinuar={cancelarEncerrar}
            onConcluir={encerrar}
          />
        ) : (
          <EncerrarSessao
            obra={obra}
            minutos={minutos}
            onContinuar={cancelarEncerrar}
            onEncerrar={encerrar}
          />
        ))}

      {/* Só depois de a estante ter respondido: ver o comentário do
          `carregando` lá em cima.

          E só quando a sessão APONTA para uma obra: sessão de cronômetro
          (`obraId: null`) não tem obra para sumir, e mostrar "obra
          indisponível" nela seria acusar a falta de algo que ninguém
          escolheu. */}
      {sessao.obraId && !obra && !antiga && !carregando && (
        <Modal onClose={encerrar} className="pequeno" rotulo="Obra indisponível">
          <h2>Obra indisponível</h2>
          <p>A obra desta sessão não está mais na estante.</p>
          <div className="modal-actions">
            <button type="button" className="btn-primary" onClick={encerrar}>
              Encerrar sessão
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

// ---------- o fim da sessão pergunta onde a pessoa parou ----------
// Encerrar só apagava o cronômetro: a sessão de 25 minutos terminava sem
// deixar rastro na obra, e a pessoa ainda tinha de lembrar de apertar o
// "+" no card — que é exatamente o passo que se esquece ao fechar o
// livro. Aqui a pergunta vem junto, com o capítulo atual já preenchido:
// quem não avançou só encerra, e o número fica como estava.
//
// Sessão só de cronômetro (sem obra) e obra finalizada não têm o que
// perguntar, e o modal volta a ser o de antes.
function EncerrarSessao({ obra, minutos, onContinuar, onEncerrar, fimDoTempo = false }) {
  const definirCap = useStore((s) => s.definirCap);
  const pergunta = obra && !capTravado(obra);
  const atual = Number(obra && obra.chapter) || 0;
  const [valor, setValor] = useState(String(atual));
  const t = obra ? tipoDe(obra) : null;

  const mudou =
    pergunta &&
    valor !== "" &&
    Number.isFinite(Number(valor)) &&
    Number(valor) >= 0 &&
    Number(valor) !== atual;
  // Sem mudança, nada de `await`: encerrar tem de ser imediato (o
  // painel some no mesmo toque).
  const salvar = () => (mudou ? definirCap(obra.id, Number(valor)) : null);
  const encerrar = async () => {
    if (mudou) await salvar();
    onEncerrar();
  };
  const ritmo = pergunta && ritmoDaSessao(minutos, atual, valor, obra.last_chapter, t.unidadeLonga);

  return (
    <Modal
      onClose={onContinuar}
      className="pequeno"
      rotulo={fimDoTempo ? "Tempo de leitura concluído" : "Encerrar sessão de leitura"}
    >
      <h2>{fimDoTempo ? "O tempo de leitura acabou" : "Encerrar sessão?"}</h2>
      {pergunta ? (
        <>
          <p>
            {minutos > 0 ? `Foram ${minutos} min de sessão. ` : ""}
            Em que {t.unidadeLonga.toLowerCase()} de “{obra.name}” você parou?
          </p>
          <div className="encerrar-progresso">
            <input
              className="encerrar-campo"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              aria-label={`${t.unidadeLonga} em que você parou`}
            />
            {[1, 2, 5].map((n) => (
              <button
                key={n}
                type="button"
                className="tagchip"
                onClick={() => setValor(String((Number(valor) || 0) + n))}
              >
                +{n}
              </button>
            ))}
          </div>
          {ritmo && <p className="encerrar-ritmo">{ritmo}</p>}
          <p className="label-hint">
            Estava em {t.unidade} {fmtChap(atual)}
            {obra.last_chapter ? ` de ${fmtChap(obra.last_chapter)}` : ""}. Sem mudar o número, o
            progresso fica como está.
          </p>
        </>
      ) : (
        <p>
          Os cronômetros desta sessão serão removidos deste aparelho. O progresso da obra não será
          alterado.
        </p>
      )}
      {fimDoTempo ? (
        // No fim do tempo, o principal é SALVAR e seguir: a sessão continua
        // (dá para começar uma pausa ou outro limite). Encerrar é a outra
        // porta, e também salva.
        <div className="modal-actions">
          <button type="button" className="btn-ghost" onClick={encerrar}>
            Encerrar sessão
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={async () => {
              if (mudou) await salvar();
              onContinuar();
            }}
          >
            {mudou ? "Salvar e continuar" : "Continuar"}
          </button>
        </div>
      ) : (
        <div className="modal-actions">
          <button type="button" className="btn-ghost" onClick={onContinuar}>
            Continuar
          </button>
          <button type="button" className="btn-primary danger" onClick={encerrar}>
            {mudou ? "Salvar e encerrar" : "Encerrar"}
          </button>
        </div>
      )}
    </Modal>
  );
}

// ---------- o recibo da sessão ----------
// "Encerrar" com capítulos marcados não precisa perguntar nada: a sessão
// já sabe de onde partiu (`capituloInicial`) e onde está. O que faltava
// era mostrar o que ela rendeu, no momento em que isso ainda importa —
// três números grandes, a semana e a sequência, e a porta para a próxima
// coisa (avaliar, se a obra acabou).
//
// O tempo é congelado no instante em que o recibo abre: recibo é de um
// momento, e um número que continua andando enquanto se lê deixa de ser
// recibo. A borda é a de tinta, de 2px, como as notas do app impresso.
function ReciboSessao({ sessao, obra, onContinuar, onConcluir }) {
  const metaGuardada = useStore((s) => s.meta);
  const streak = useStore((s) => s.streak);
  const leituras = useStore((s) => s.leituras);
  const obras = useStore((s) => s.obras);
  const abrirConclusao = useStore((s) => s.abrirConclusao);
  const [instante] = useState(() => Date.now());
  const t = tipoDe(obra);
  const avanco = avancoDaSessao(sessao, obra);
  const decorrido = decorridoDaSessao(sessao, instante);
  const ritmo = ritmoCurto(Math.floor(decorrido / 60000), avanco, t.unidade);
  const terminou = capTravado(obra);

  // A meta da semana no MESMO modo da barra da estante: quem conta em XP
  // lá não pode ver capítulos aqui.
  const emXp = modoDaMeta() === "xp";
  const lidos = emXp ? xpDaSemana(leituras, obras) : Number(metaGuardada?.lidos) || 0;
  const alvo = Number(metaGuardada?.alvo) || 0;
  const dias = Number(streak?.atual) || 0;

  return (
    <Modal onClose={onContinuar} className="pequeno sessao-recibo-modal" rotulo="Recibo da sessão">
      <div className="sessao-recibo">
        <header className="sessao-recibo-topo">
          <Capa
            url={obra.cover_url}
            nome={obra.name}
            baseClass="sessao-recibo-capa"
            placeholderClassName="sessao-recibo-capa sessao-foco-placeholder display"
          />
          <div className="sessao-recibo-obra">
            <span className="sessao-recibo-selo mono">Recibo da sessão</span>
            <h2>{obra.name}</h2>
            <p className="sessao-recibo-avanco mono">
              {t.unidade} {fmtChap(sessao.capituloInicial)} → {t.unidade}{" "}
              {fmtChap(obra.chapter || 0)}
            </p>
          </div>
        </header>

        <dl className="sessao-recibo-numeros">
          <div>
            <dt>Avanço</dt>
            <dd className="mono">
              +{fmtChap(avanco)} {t.unidade}
            </dd>
          </div>
          <div>
            <dt>Tempo</dt>
            <dd className="mono">{tempoDaSessao(decorrido)}</dd>
          </div>
          <div>
            <dt>Ritmo</dt>
            <dd className="mono">{ritmo || "—"}</dd>
          </div>
        </dl>

        {(alvo > 0 || dias > 0) && (
          <div className="sessao-recibo-semana">
            {alvo > 0 && (
              <div className="sessao-recibo-meta">
                <span>Meta da semana</span>
                <span className="mono">
                  {lidos} / {alvo}
                  {emXp ? " XP" : ""}
                </span>
                <div className="sessao-recibo-barra" aria-hidden="true">
                  <span style={{ transform: `scaleX(${Math.min(1, lidos / alvo)})` }} />
                </div>
              </div>
            )}
            {dias > 0 && (
              <p className="sessao-recibo-chama com-chama" data-nivel={nivelDe(dias)}>
                <span className={`chama ${streak?.hojeLido ? "aceso" : ""}`} aria-hidden="true">
                  <IconChama />
                </span>
                <span>
                  <strong className="mono">{dias}</strong>{" "}
                  {dias === 1 ? "dia seguido" : "dias seguidos"}
                </span>
              </p>
            )}
          </div>
        )}
      </div>
      <div className="modal-actions sessao-recibo-acoes">
        {terminou && (
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              onConcluir();
              abrirConclusao(obra);
            }}
          >
            Avaliar / Resenhar
          </button>
        )}
        <button type="button" className="btn-ghost" onClick={onContinuar}>
          Continuar lendo
        </button>
        <button type="button" className="btn-primary" onClick={onConcluir}>
          Concluir sessão
        </button>
      </div>
    </Modal>
  );
}
