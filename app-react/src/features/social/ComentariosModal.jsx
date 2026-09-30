import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { useStore } from "../../store/useStore";
import FeedPostCorpo from "./FeedPostCorpo";
import NomeComSelo from "../../components/NomeComSelo";
import { classeDeAcento, estiloDeAcento } from "../../lib/paletaPerfil";
import { tempoRel } from "../../lib/helpers";
import { encontrarPalavrao, censurar } from "../../lib/moderacao";
// O CSS do social viaja no pedaço do social: cada porta adiada da
// feature importa a folha, e o Vite a entrega uma vez só.
import "./social.css";
import Avatar from "../../components/Avatar";
import { insigniasGuardadas } from "../../lib/insignias";

const LIMITE = 280;

// ---------- O post, pinado, com a conversa embaixo ----------
// Como no Twitter: tocar no balão de comentário do FeedCard não abre a
// conversa por dentro da lista, nem num modalzinho por cima da tela —
// leva para uma TELA própria (post no topo, conversa embaixo, campo de
// responder fixo), tanto no celular quanto no PC. Não usa o `Modal`
// compartilhado de propósito: aquele é uma folha (bottom sheet no
// celular, diálogo centralizado no PC) pensada para uma pergunta
// rápida, e uma conversa longa merece a tela inteira — é o que o
// próprio Twitter faz, em vez de encaixar isso num pop-up pequeno.
export default function ComentariosModal() {
  const comentandoEm = useStore((s) => s.comentandoEm);
  const fecharComentarios = useStore((s) => s.fecharComentarios);
  const feedComentarios = useStore((s) => s.feedComentarios);
  const feedCurtidas = useStore((s) => s.feedCurtidas);
  const curtirPost = useStore((s) => s.curtirPost);
  const enviarComentario = useStore((s) => s.enviarComentario);
  const user = useStore((s) => s.user);
  const abrirMiniPerfil = useStore((s) => s.abrirMiniPerfil);
  const perfil = useStore((s) => s.perfil);
  const nomes = useStore((s) => s.nomes);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && fecharComentarios();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fecharComentarios]);

  if (!comentandoEm) return null;
  const { atividadeId } = comentandoEm;
  const comentarios = feedComentarios[atividadeId];
  const curtida = feedCurtidas[atividadeId] || { n: 0, eu: false };

  const nomeDe = (uid) =>
    uid === (user && user.id) ? "Você" : (nomes[uid] && nomes[uid].nome) || "Leitor";
  const avatarDe = (uid) =>
    uid === (user && user.id) ? perfil && perfil.avatar_url : nomes[uid] && nomes[uid].avatarUrl;
  // Mesma dupla do FeedCard, e pela mesma razão: o seu comentário leva o
  // seu selo, o dos outros leva o deles.
  const tituloDe = (uid) =>
    (uid === (user && user.id) ? perfil && perfil.titulo : nomes[uid] && nomes[uid].titulo) || null;
  const corDe = (uid) =>
    (uid === (user && user.id) ? perfil && perfil.cor_destaque : nomes[uid] && nomes[uid].cor) ||
    null;

  const enviar = async () => {
    const limpo = texto.trim();
    if (!limpo || enviando) return;
    const palavrao = encontrarPalavrao(limpo);
    if (palavrao) {
      mostrarToast(`Revise o texto: "${censurar(palavrao)}" não é permitido.`);
      return;
    }
    setEnviando(true);
    await enviarComentario(atividadeId, limpo);
    setTexto("");
    setEnviando(false);
  };

  return (
    <motion.div
      className="tela-comentarios"
      role="dialog"
      aria-modal="true"
      aria-label="Comentários"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 24 }}
      transition={{ type: "spring", stiffness: 420, damping: 36 }}
    >
      <header className="tela-comentarios-head">
        <button
          type="button"
          className="tela-comentarios-voltar"
          onClick={fecharComentarios}
          aria-label="Voltar"
        >
          ←
        </button>
        <span className="display">Comentários</span>
      </header>

      <div className="tela-comentarios-corpo">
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
            comentarios.map((c) => {
              const nome = nomeDe(c.user_id);
              const avatarUrl = avatarDe(c.user_id);
              const cor = corDe(c.user_id);
              return (
                <div
                  className={`feed-comentario ${classeDeAcento(cor)}`}
                  style={estiloDeAcento(cor)}
                  key={c.id}
                >
                  {/* ---------- aqui o avatar VIRA botão (Etapa 9) ----------
                      Ele era decoração, e a única forma de saber quem
                      comentou era fechar a conversa e procurar a pessoa
                      no feed. Com o mini-perfil ancorado nele, a resposta
                      cabe por cima da própria conversa.

                      O `MiniPerfil` é desenhado a partir do `App.jsx`,
                      acima deste modal, então ele não fica preso atrás.

                      O próprio comentário continua sem botão: um
                      mini-perfil de si mesmo não oferece ação nenhuma. */}
                  <Avatar
                    classe="feed-avatar feed-avatar-sm"
                    url={avatarUrl}
                    nome={nome}
                    moldura={(nomes[c.user_id] || {}).moldura}
                    corMoldura={(nomes[c.user_id] || {}).molduraCor}
                    cor={cor}
                    aoClicar={
                      c.user_id && c.user_id !== (user && user.id)
                        ? (e) => abrirMiniPerfil(c.user_id, nome, e && e.currentTarget)
                        : null
                    }
                    rotulo={`Quem é ${nome}`}
                  />
                  <div className="feed-comentario-corpo">
                    <p className="feed-comentario-cabeca">
                      <NomeComSelo
                        nome={nome}
                        titulo={tituloDe(c.user_id)}
                        insignias={insigniasGuardadas((nomes[c.user_id] || {}).insignias)}
                        classeNome="feed-comentario-nome"
                      />
                      <span className="feed-comentario-tempo mono">{tempoRel(c.created_at)}</span>
                    </p>
                    {c.texto && <p className="feed-comentario-texto">{c.texto}</p>}
                    {c.imagem_url && (
                      <img
                        className="feed-comentario-imagem"
                        src={c.imagem_url}
                        alt=""
                        loading="lazy"
                      />
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="comentario-novo">
        <div className="comentario-novo-linha">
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
      </div>
    </motion.div>
  );
}
