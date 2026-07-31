import { useEffect, useRef, useState } from "react";
import { useStore } from "../../store/useStore";
import * as chatService from "../../services/chatService";
import { reconciliarMensagem } from "../../lib/chatMsgs";
import { rolarAteVer } from "../../lib/navegador";
import { IconPerfil, IconLivroFechado } from "../../components/Icons";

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

  const [msgs, setMsgs] = useState([]);
  const [texto, setTexto] = useState("");
  const [carregando, setCarregando] = useState(true);
  const fimRef = useRef(null);

  // guardas: o componente pode ficar montado um instante sem conversa
  const tipo = chatAberto?.tipo;
  const alvoId = chatAberto?.id;
  const nome = chatAberto?.nome;

  // carrega o histórico
  useEffect(() => {
    if (!alvoId) return;
    let vivo = true;
    setCarregando(true);
    const carregar = tipo === "grupo"
      ? chatService.listarMensagensGrupo(alvoId)
      : chatService.listarMensagens(user.id, alvoId);
    carregar
      .then((m) => vivo && setMsgs(m))
      .catch(() => mostrarToast("Erro ao carregar o chat."))
      .finally(() => vivo && setCarregando(false));
    return () => { vivo = false; };
  }, [tipo, alvoId, user?.id, mostrarToast]);

  // tempo real: assina ao abrir e CANCELA ao trocar de conversa
  useEffect(() => {
    if (!alvoId) return;
    return chatService.assinarChat(
      { tipo, meuId: user.id, alvoId },
      (nova) => setMsgs((atuais) => reconciliarMensagem(atuais, nova, user.id))
    );
  }, [tipo, alvoId, user?.id]);

  useEffect(() => { rolarAteVer(fimRef.current); }, [msgs, carregando]);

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
    setTexto("");
    const otimista = { id: "tmp-" + Date.now(), de: user.id, texto: t, created_at: new Date().toISOString() };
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

  return (
    <div className="conversa">
      <div className="conversa-topo">
        {/* no celular a lista some quando a conversa abre: este botão volta */}
        <button className="conversa-voltar" onClick={fecharChat} aria-label="Voltar para a lista">←</button>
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
      </div>

      <div className="chat-msgs">
        {carregando ? (
          <div className="loading mono">carregando…</div>
        ) : msgs.length === 0 ? (
          <p className="con-vazio">Nenhuma mensagem ainda — diga oi! 👋</p>
        ) : (
          msgs.map((m) => {
            const minha = m.de === user.id;
            return (
              <div className={`msg-group ${minha ? "minha" : ""}`} key={m.id}>
                {tipo === "grupo" && !minha && <span className="msg-autor mono">{autorDe(m)}</span>}
                <div className={`msg ${minha ? "minha" : ""}`}>
                  {m.texto}
                  <span className="hora mono">{hora(m.created_at)}</span>
                </div>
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
          onKeyDown={(e) => e.key === "Enter" && enviar()}
          placeholder="Escreva uma mensagem…"
          aria-label="Mensagem"
        />
        <button type="button" className="btn-fetch btn-enviar" onClick={enviar} aria-label="Enviar">➤</button>
      </div>
    </div>
  );
}
