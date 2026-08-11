import { useState } from "react";
import { useStore } from "../../store/useStore";
import Modal from "../../components/Modal";
import FeedPostCorpo from "./FeedPostCorpo";

const LIMITE = 280;

// ---------- O post, pinado, com a conversa embaixo ----------
// Como no Twitter: tocar no balão de comentário do FeedCard não abre a
// conversa por dentro da lista — leva para cá, uma tela própria com o
// post no topo (mesmo `FeedPostCorpo` da lista, para os dois nunca
// desalinharem) e o campo de responder fixo no rodapé.
export default function ComentariosModal() {
  const comentandoEm = useStore((s) => s.comentandoEm);
  const fecharComentarios = useStore((s) => s.fecharComentarios);
  const feedComentarios = useStore((s) => s.feedComentarios);
  const feedCurtidas = useStore((s) => s.feedCurtidas);
  const curtirPost = useStore((s) => s.curtirPost);
  const enviarComentario = useStore((s) => s.enviarComentario);
  const user = useStore((s) => s.user);
  const nomes = useStore((s) => s.nomes);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);

  if (!comentandoEm) return null;
  const { atividadeId } = comentandoEm;
  const comentarios = feedComentarios[atividadeId];
  const curtida = feedCurtidas[atividadeId] || { n: 0, eu: false };

  const nomeDe = (uid) =>
    uid === (user && user.id) ? "Você" : (nomes[uid] && nomes[uid].nome) || "Leitor";

  const enviar = async () => {
    const limpo = texto.trim();
    if (!limpo || enviando) return;
    setEnviando(true);
    await enviarComentario(atividadeId, limpo);
    setTexto("");
    setEnviando(false);
  };

  return (
    <Modal onClose={fecharComentarios} rotulo="Comentários">
      <article className="feed-post feed-post-pinado">
        <FeedPostCorpo {...comentandoEm} />
        <footer className="feed-post-footer">
          <button
            className={`feed-acao ${curtida.eu ? "on" : ""}`}
            onClick={() => curtirPost(atividadeId)}
            aria-label={curtida.eu ? "Descurtir" : "Curtir"}
          >
            {curtida.eu ? "❤" : "♡"} {curtida.n || 0}
          </button>
          <span className="feed-acao feed-acao-muda">
            💬 {comentarios ? comentarios.length : ""}
          </span>
        </footer>
      </article>

      <div className="comentarios-lista">
        {comentarios === undefined ? (
          <p className="loading mono">carregando…</p>
        ) : comentarios.length === 0 ? (
          <p className="perfil-empty">Nenhum comentário ainda. Seja o primeiro.</p>
        ) : (
          comentarios.map((c) => (
            <p className="feed-comentario" key={c.id}>
              <span className="feed-comentario-nome">{nomeDe(c.user_id)}</span> {c.texto}
            </p>
          ))
        )}
      </div>

      <div className="comentario-novo">
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && enviar()}
          maxLength={LIMITE}
          placeholder="Escreva um comentário…"
          aria-label="Escrever um comentário"
        />
        <button className="btn-fetch" onClick={enviar} disabled={!texto.trim() || enviando}>
          {enviando ? "…" : "Enviar"}
        </button>
      </div>
    </Modal>
  );
}
