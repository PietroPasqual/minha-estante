import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../../store/useStore";
import * as chatService from "../../services/chatService";
import * as socialService from "../../services/socialService";
import { mesclarHistorico, reconciliarMensagem } from "../../lib/chatMsgs";
import { useTempoRealLigado } from "../../hooks/useTempoRealLigado";
import { rolarAteVer } from "../../lib/navegador";
import { encontrarPalavrao, censurar } from "../../lib/moderacao";
import { ehTemporario, idTemporario } from "../../lib/fila";
import { IconPerfil, IconLivroFechado } from "../../components/Icons";
import MenuAcoes from "../../components/MenuAcoes";
import SpoilerBlur from "../../components/SpoilerBlur";
import ClubeDoGrupo from "./ClubeDoGrupo";
import { cobrirSpoiler } from "../../lib/clube";
import { lerRecomendacao } from "../../lib/recomendacao";
import "./recomendacao.css";
import { indiceDaEstante } from "../../lib/vinculoCatalogo";

const hora = (iso) => {
  const d = new Date(iso);
  // data inválida virava um "NaN:NaN" no balão; sem hora é melhor que isso
  if (Number.isNaN(d.getTime())) return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

// ---------- Uma conversa (amigo ou grupo) ----------
// Só o painel de mensagens: a lista de quem está do lado fica em
// Conversas.jsx. Antes isto vivia dentro de um modal que cobria a tela
// inteira; agora é a coluna da direita, como num Discord/WhatsApp Web.
export default function Conversa() {
  const user = useStore((s) => s.user);
  const chatAberto = useStore((s) => s.chatAberto);
  const fecharChat = useStore((s) => s.fecharChat);
  const nomes = useStore((s) => s.nomes);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const abrirPerfilAmigo = useStore((s) => s.abrirPerfilAmigo);
  const abrirEstanteAmigo = useStore((s) => s.abrirEstanteAmigo);
  const abrirDenuncia = useStore((s) => s.abrirDenuncia);
  const grupos = useStore((s) => s.grupos);
  const membrosGrupo = useStore((s) => s.membrosGrupo);
  const carregarSocial = useStore((s) => s.carregarSocial);
  const minhasObras = useStore((s) => s.obras);
  const importarDoAmigo = useStore((s) => s.importarDoAmigo);

  const [lista, setLista] = useState({ chave: null, msgs: [] });
  const [caixa, setCaixa] = useState(null); // { chat, texto }
  const [carregando, setCarregando] = useState(true);
  const [saindo, setSaindo] = useState(false);
  const fimRef = useRef(null);

  // guardas: o componente pode ficar montado um instante sem conversa
  const tipo = chatAberto?.tipo;
  const alvoId = chatAberto?.id;
  const nome = chatAberto?.nome;
  // ---------- a caixa acompanha a conversa aberta ----------
  // O componente NÃO remonta ao trocar de conversa (é a mesma coluna da
  // direita), então o que estava escrito seguia junto para a conversa
  // seguinte — texto endereçado a uma pessoa aparecendo na caixa de
  // outra.
  //
  // O que se guarda é o PAR (conversa, texto), e não o texto solto: aí o
  // que está escrito vale para a conversa em que foi escrito e para
  // nenhuma outra, sem efeito nenhum para sincronizar. Mesmo padrão do
  // `veredito` da tela de cadastro e do `urlQueFalhou` da capa.
  //
  // A comparação é por IDENTIDADE do objeto, de propósito: o `abrirChat`
  // monta um `chatAberto` novo a cada chamada, então cutucar a mesma
  // pessoa duas vezes traz o recado de novo — o que uma comparação por
  // id e texto teria engolido, deixando a caixa vazia no segundo toque.
  const texto = caixa?.chat === chatAberto ? caixa.texto : chatAberto?.rascunho || "";
  const setTexto = (v) =>
    setCaixa({ chat: chatAberto, texto: typeof v === "function" ? v(texto) : v });

  // ---------- e as MENSAGENS também ----------
  // Mesmo defeito da caixa, na lista: o componente não remonta ao trocar
  // de conversa, então `msgs` continuava com as mensagens da conversa
  // anterior. Duas consequências, e a segunda é a que aparecia na tela:
  //
  //   1. enquanto o histórico novo não respondia, o painel mostrava a
  //      conversa de quem se acabou de deixar;
  //   2. quando ele respondia, o `reduce` abaixo MESCLAVA o que estava na
  //      tela com o que chegou — e o que estava na tela era da outra
  //      pessoa. As duas conversas ficavam grudadas até um F5, que é o
  //      único jeito de remontar o componente.
  //
  // O `reduce` não é o erro: ele existe para uma mensagem que chega pelo
  // tempo real ANTES de o histórico responder não sumir (o
  // `conversa-corrida.test.jsx` guarda isso). O erro é ele partir de uma
  // lista que não é desta conversa.
  //
  // A correção é a mesma da caixa, e por isso está escrita do mesmo
  // jeito: guarda-se o PAR (conversa, mensagens). Fora da conversa a que
  // pertencem, elas simplesmente não existem — não há o que limpar, nem
  // efeito nenhum para sincronizar, nem uma terceira ordem de execução
  // para acertar.
  //
  // Aqui a chave é `tipo:id` e não o objeto `chatAberto`, ao contrário da
  // caixa: lá a identidade do objeto é DESEJADA (cutucar a mesma pessoa
  // duas vezes traz o recado de novo); aqui ela apagaria o histórico já
  // carregado a cada nova chamada de `abrirChat` para a mesma pessoa.
  const chave = tipo && alvoId ? `${tipo}:${alvoId}` : null;
  // O `useMemo` não é enfeite: sem ele o `[]` do lado falso nasce novo a
  // cada desenho, e o efeito que rola a conversa até o fim (que depende
  // de `msgs`) passaria a rodar em TODO render.
  const msgs = useMemo(() => (lista.chave === chave ? lista.msgs : []), [lista, chave]);
  const setMsgs = useCallback(
    (fn) => setLista((l) => ({ chave, msgs: fn(l.chave === chave ? l.msgs : []) })),
    [chave]
  );

  // carrega o histórico
  useEffect(() => {
    if (!alvoId) return;
    let vivo = true;
    setCarregando(true);
    const carregar =
      tipo === "grupo"
        ? chatService.listarMensagensGrupo(alvoId)
        : chatService.listarMensagens(user.id, alvoId);
    carregar
      .then((m) => {
        if (!vivo) return;
        // Mescla com o que já estava na tela, e não substitui: o canal
        // de tempo real (efeito abaixo) pode entregar uma mensagem nova
        // ANTES de este histórico responder, e sobrescrever tudo aqui
        // apagaria essa mensagem até o próximo evento chegar.
        setMsgs((atuais) => mesclarHistorico(atuais, m, user.id));
      })
      .catch(() => mostrarToast("Erro ao carregar o chat."))
      .finally(() => vivo && setCarregando(false));
    return () => {
      vivo = false;
    };
  }, [tipo, alvoId, user?.id, mostrarToast, setMsgs]);

  // tempo real: assina ao abrir e CANCELA ao trocar de conversa
  //
  // ---------- e recupera o que chegou com o canal fora do ar ----------
  // Aba escondida por mais de 2 min fecha os canais (lib/tempoReal.js), e
  // o servidor pode recusar o canal quando o projeto passa do limite de
  // conexões. Nos dois casos mensagem chega sem passar pelo tempo real:
  // `aoRecuperar` pede o histórico de novo e mescla com o que está na
  // tela. Só o GRUPO tem canal próprio para fechar — o 1:1 escuta o
  // canal do `useMensagens`, que cuida da própria aba escondida.
  const tempoRealLigado = useTempoRealLigado();
  const canalLigado = tipo !== "grupo" || tempoRealLigado;
  const ultimaAssinatura = useRef(null);
  useEffect(() => {
    if (!alvoId || !canalLigado) return;
    // assinar de novo a MESMA conversa é a aba voltando
    const retomando = ultimaAssinatura.current === chave;
    ultimaAssinatura.current = chave;
    let vivo = true;
    const aoRecuperar = () =>
      (tipo === "grupo"
        ? chatService.listarMensagensGrupo(alvoId)
        : chatService.listarMensagens(user.id, alvoId)
      )
        .then((m) => {
          if (vivo) setMsgs((atuais) => mesclarHistorico(atuais, m, user.id));
        })
        // sem toast: a pessoa não pediu esta busca, e a próxima tentativa
        // (a reserva, ou a volta do canal) pergunta de novo
        .catch(() => {});
    const parar = chatService.assinarChat(
      { tipo, alvoId },
      (nova) => setMsgs((atuais) => reconciliarMensagem(atuais, nova, user.id)),
      { aoRecuperar, retomando }
    );
    return () => {
      vivo = false;
      parar();
    };
  }, [tipo, alvoId, chave, user?.id, setMsgs, canalLigado]);

  useEffect(() => {
    rolarAteVer(fimRef.current);
  }, [msgs, carregando]);

  if (!chatAberto) {
    return (
      <div className="conversa-vazia">
        <div className="kao">(・∀・)</div>
        <p>Escolha alguém na lista para conversar.</p>
      </div>
    );
  }

  const enviar = async () => {
    const t = texto.trim();
    if (!t) return;
    // Mesmo filtro dos outros lugares que publicam texto livre (post,
    // repost, comentário, resenha) — faltava aqui, e o chat é visível
    // para quem está do outro lado sem passar por ninguém.
    const palavrao = encontrarPalavrao(t);
    if (palavrao) {
      mostrarToast(`Revise o texto: "${censurar(palavrao)}" não é permitido.`);
      return;
    }
    setTexto("");
    const otimista = {
      // ---------- `Date.now()` empata ----------
      // Duas mensagens enviadas no mesmo milissegundo — duas teclas
      // rápidas, ou um Enter e um clique — nasciam com o MESMO id. Duas
      // consequências: a chave do React repetia, e o caminho de erro
      // (`filter(x => x.id !== otimista.id)`) apagava as DUAS da tela,
      // inclusive a que tinha chegado ao banco.
      //
      // `idTemporario()` é o mesmo gerador que a fila offline já usa
      // para o id da obra criada sem rede — uuid de verdade, com o
      // sorteio manual de reserva para quem não tem `crypto.randomUUID`.
      id: idTemporario(),
      de: user.id,
      texto: t,
      created_at: new Date().toISOString(),
    };
    setMsgs((m) => [...m, otimista]);
    try {
      if (tipo === "grupo") await chatService.enviarMensagemGrupo(alvoId, t);
      else await chatService.enviarMensagem(alvoId, t);
    } catch (e) {
      setMsgs((m) => m.filter((x) => x.id !== otimista.id));
      mostrarToast(e.message);
    }
  };

  const autorDe = (m) => (nomes[m.de] && nomes[m.de].nome) || "Leitor";

  // dados do grupo: membros e sair/excluir vinham da aba Grupos, que saiu
  const grupo = tipo === "grupo" ? grupos.find((g) => g.id === alvoId) : null;
  const membros = grupo ? membrosGrupo[grupo.id] || [] : [];
  const souDono = grupo && grupo.dono === user.id;
  // Onde EU estou na obra do clube: é contra isso que a marca "[cap. 45]"
  // de cada mensagem é conferida.
  const meuCapNoClube =
    grupo && grupo.obra_nome
      ? indiceDaEstante(minhasObras).obraDe({ name: grupo.obra_nome, tipo: grupo.obra_tipo })
          ?.chapter
      : undefined;

  const sairDoGrupo = async () => {
    if (!saindo) {
      setSaindo(true);
      return;
    } // dois toques: o segundo confirma
    try {
      await socialService.sairDoGrupo(grupo.id, user.id, souDono);
      mostrarToast(souDono ? "Grupo excluído." : "Você saiu do grupo.");
      fecharChat();
      carregarSocial(true);
    } catch (e) {
      mostrarToast("Não foi possível concluir.");
      setSaindo(false);
    }
  };

  return (
    <div className="conversa">
      <div className="conversa-topo">
        {/* no celular a lista some quando a conversa abre: este botão volta */}
        <button className="conversa-voltar" onClick={fecharChat} aria-label="Voltar para a lista">
          ←
        </button>
        <span className="conversa-nome display">{nome}</span>
        {/* ver perfil e ver estante viviam na lista de amigos, repetidos
            em cada linha; aqui já se sabe de quem se trata */}
        {tipo === "amigo" && (
          <span className="conversa-acoes">
            <button className="con-btn" onClick={() => abrirPerfilAmigo(alvoId, nome)}>
              <IconPerfil /> Perfil
            </button>
            <button className="con-btn" onClick={() => abrirEstanteAmigo(alvoId, nome)}>
              <IconLivroFechado /> Estante
            </button>
          </span>
        )}
        {/* do grupo: quantos são e como sair — o resto (criar) fica no
            painel de convites, ao lado da lista */}
        {grupo && (
          <span className="conversa-acoes">
            <span className="conversa-membros mono">
              {membros.length} {membros.length === 1 ? "membro" : "membros"}
            </span>
            <button
              className={`con-btn ${saindo ? "perigo" : ""}`}
              onClick={sairDoGrupo}
              onBlur={() => setSaindo(false)}
            >
              {saindo ? "Confirmar?" : souDono ? "Excluir" : "Sair"}
            </button>
          </span>
        )}
      </div>

      {grupo && <ClubeDoGrupo grupo={grupo} membros={membros} />}

      <div className="chat-msgs">
        {carregando ? (
          <div className="loading mono">carregando…</div>
        ) : msgs.length === 0 ? (
          <p className="con-vazio">Nenhuma mensagem ainda — diga oi! 👋</p>
        ) : (
          msgs.map((m) => {
            const minha = m.de === user.id;
            // ---------- o "⋯" só na mensagem dos OUTROS ----------
            // A função do banco recusa denúncia do próprio conteúdo, e
            // seria uma viagem perdida com uma frase de erro no fim.
            // Também some da mensagem otimista (`tmp-…`), que ainda não
            // existe no banco: o id dela não é o id de linha nenhuma.
            const podeDenunciar = !minha && !ehTemporario(m.id);
            return (
              <div className={`msg-group ${minha ? "minha" : ""}`} key={m.id}>
                {tipo === "grupo" && !minha && <span className="msg-autor mono">{autorDe(m)}</span>}
                <div className={`msg ${minha ? "minha" : ""}`}>
                  {/* A marca de spoiler só vale no grupo com obra do clube,
                      e nunca cobre a mensagem de quem a escreveu. */}
                  {!minha && grupo && grupo.obra_nome && cobrirSpoiler(m.texto, meuCapNoClube) ? (
                    <SpoilerBlur>{m.texto}</SpoilerBlur>
                  ) : (
                    <CorpoDaMensagem
                      texto={m.texto}
                      deOutro={!minha}
                      autor={m.de}
                      minhasObras={minhasObras}
                      importar={importarDoAmigo}
                    />
                  )}
                  <span className="hora mono">{hora(m.created_at)}</span>
                </div>
                {podeDenunciar && (
                  <MenuAcoes
                    rotulo={`Mais ações na mensagem de ${autorDe(m)}`}
                    className="msg-acoes"
                  >
                    <button
                      role="menuitem"
                      className="danger"
                      onClick={() =>
                        abrirDenuncia({
                          // Duas tabelas diferentes no banco, e o tipo
                          // precisa dizer qual: `mensagens` é a conversa
                          // de duas pessoas, `grupo_mensagens` é a do
                          // grupo. Errar aqui vira "conteúdo não está
                          // mais disponível" na cara de quem denuncia.
                          tipo: tipo === "grupo" ? "mensagem_grupo" : "mensagem",
                          alvoId: m.id,
                          titulo: `Mensagem de ${autorDe(m)}`,
                        })
                      }
                    >
                      Denunciar mensagem
                    </button>
                  </MenuAcoes>
                )}
              </div>
            );
          })
        )}
        <div ref={fimRef} />
      </div>

      <div className="name-row conversa-barra">
        <input
          id="chat-input"
          type="text"
          maxLength={500}
          autoComplete="off"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          // ---------- o Enter que confirma o IME não é o de enviar ----
          // Quem escreve em japonês, chinês ou coreano digita em romaji,
          // vê os candidatos e aperta Enter para ESCOLHER um deles.
          // Esse Enter chega aqui como `keydown` igualzinho ao de
          // enviar, e a mensagem saía pela metade — com o texto do
          // candidato ainda em composição. Num app de mangá isso não é
          // hipótese distante.
          //
          // `isComposing` é o que o navegador oferece para separar os
          // dois: ele é `true` enquanto o IME está montando a palavra.
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.isComposing || e.nativeEvent?.isComposing) return;
            enviar();
          }}
          placeholder="Escreva uma mensagem…"
          aria-label="Mensagem"
        />
        <button type="button" className="btn-fetch btn-enviar" onClick={enviar} aria-label="Enviar">
          ➤
        </button>
      </div>
    </div>
  );
}

// ---------- a recomendação vira cartão ----------
// Quem recebia "📚 Recomendo: Berserk" tinha de sair do chat e procurar a
// obra para guardá-la. A mensagem no formato de lib/recomendacao.js vira
// um cartão com o recado em destaque e "＋ Fila" — ou "✓ Na sua estante"
// quando a pessoa já tem. Qualquer outra mensagem continua texto puro.
function CorpoDaMensagem({ texto, deOutro, autor, minhasObras, importar }) {
  const rec = lerRecomendacao(texto);
  if (!rec) return texto;
  const jaTem =
    deOutro && indiceDaEstante(minhasObras).obraDe({ name: rec.name, tipo: rec.tipo || "manga" });
  return (
    <span className="msg-rec">
      <span className="msg-rec-rotulo mono">Recomendação</span>
      <strong className="msg-rec-nome">{rec.name}</strong>
      {rec.nota != null && <span className="msg-rec-nota mono">★ {rec.nota}/10</span>}
      {rec.recado && <span className="msg-rec-recado">“{rec.recado}”</span>}
      {rec.link && (
        <a className="msg-rec-link" href={rec.link} target="_blank" rel="noopener noreferrer">
          Ler ↗
        </a>
      )}
      {deOutro &&
        (jaTem ? (
          <span className="msg-rec-ja mono">✓ Na sua estante</span>
        ) : (
          <button
            type="button"
            className="con-btn msg-rec-add"
            onClick={() =>
              importar({ name: rec.name, tipo: rec.tipo || "manga", link: rec.link }, autor)
            }
          >
            ＋ Fila
          </button>
        ))}
    </span>
  );
}
