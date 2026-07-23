import { useEffect, useRef, useState } from "react";
import { useStore } from "../../store/useStore";
import * as chatService from "../../services/chatService";

const hora = (iso) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

// ---------- Chat (amigo ou grupo) ----------
// Um componente só para os dois modos: no app antigo eram duas telas
// quase idênticas, com duas funções de render e dois canais na mão.
export default function ChatModal() {
  const { user, chatAberto, fecharChat, nomes, mostrarToast } = useStore();
  const { tipo, id: alvoId, nome } = chatAberto;

  const [msgs, setMsgs] = useState([]);
  const [texto, setTexto] = useState("");
  const [carregando, setCarregando] = useState(true);
  const fimRef = useRef(null);

  const rolarPraBaixo = () => fimRef.current?.scrollIntoView({ block: "end" });

  // carrega o histórico
  useEffect(() => {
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
  }, [tipo, alvoId, user.id, mostrarToast]);

  // tempo real: assina ao abrir e CANCELA ao fechar (o return do useEffect)
  useEffect(() => {
    return chatService.assinarChat(
      { tipo, meuId: user.id, alvoId },
      (nova) => setMsgs((atuais) => (atuais.some((m) => m.id === nova.id) ? atuais : [...atuais, nova]))
    );
  }, [tipo, alvoId, user.id]);

  useEffect(rolarPraBaixo, [msgs, carregando]);

  // fecha com ESC
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && fecharChat();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fecharChat]);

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
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && fecharChat()}>
      <div className="modal chat-modal" role="dialog" aria-modal="true" aria-label={`Chat com ${nome}`}>
        <div className="chat-head">
          <h2 className="display">{nome}</h2>
          <button className="btn-ghost" onClick={fecharChat}>Fechar</button>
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

        <div className="chat-inputbar">
          <input
            className="chat-input"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && enviar()}
            placeholder="Escreva uma mensagem…"
            aria-label="Mensagem"
          />
          <button className="chat-send" onClick={enviar} aria-label="Enviar">➤</button>
        </div>
      </div>
    </div>
  );
}
