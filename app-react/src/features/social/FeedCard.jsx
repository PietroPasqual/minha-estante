import { useEffect } from "react";
import { useStore } from "../../store/useStore";
import { agruparFeed, fraseDoFeed } from "../../lib/feed";
import { tempoRel, tipoDe } from "../../lib/helpers";

// ---------- O feed ----------
// Mora em `social/` e não em `perfil/` porque é conteúdo dos OUTROS: o
// Perfil é a sua conta e os seus números, e o feed é o que os seus
// amigos andaram fazendo. Ficou no Perfil enquanto era um cartão entre
// outros; virou aba própria quando parou de caber lá — estava no fim da
// página, depois de rolar a lista inteira de amigos.
//
// Substitui o cartão "Últimas atualizações", que mostrava uma linha por
// amigo com a última obra que ele mexeu. Aquilo era um retrato, não uma
// linha do tempo: não havia "o que aconteceu na terça", e a data vinha
// do `updated_at`, que anda em toda edição — corrigir a capa de uma
// obra parada há um ano republicava a pessoa no topo.
//
// Aqui cada linha é um EVENTO gravado quando aconteceu. Ver
// supabase/atividades.sql e lib/feed.js.
export default function FeedCard() {
  const { feed, feedFim, feedBuscando, carregarFeed, nomes, user, amizades } = useStore();

  // `amizades.length` na dependência e não o array: a lista é
  // reconstruída a cada carga do social, e o array como dependência
  // rebuscaria o feed inteiro sem nada ter mudado.
  const quantosAmigos = amizades.filter((a) => a.status === "aceita").length;
  useEffect(() => {
    carregarFeed(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quantosAmigos]);

  const linhas = agruparFeed(feed || []);
  const nomeDe = (uid) =>
    uid === (user && user.id) ? "Você" : (nomes[uid] && nomes[uid].nome) || "Leitor";

  return (
    <section className="perfil-card feed-card">
      <span className="perfil-handle alt">Feed</span>
      <h3 className="perfil-section-title display">O que anda acontecendo</h3>

      {feed === null ? (
        <div className="loading mono">carregando…</div>
      ) : linhas.length === 0 ? (
        <p className="perfil-empty">
          Nada por aqui ainda. O feed enche sozinho conforme você e seus amigos começam e terminam
          obras — e você escolhe o que publicar nas Configurações.
        </p>
      ) : (
        <>
          <div className="feed">
            {linhas.map((l) => {
              const obra = l.eventos[0].obras;
              const { acao, comObra } = fraseDoFeed(l, tipoDe(obra || {}));
              // Só existe legenda (e foto) em post de um evento só (iniciou
              // ou finalizou, pelo <select> do card) — ver
              // publicarComLegenda. Uma linha agrupada ("adicionou 12
              // obras") não tem como ter uma legenda só sua, então nem olha
              // para `dados` nesse caso.
              const dadosPost = l.n === 1 ? l.eventos[0].dados : null;
              const legenda = dadosPost && dadosPost.legenda;
              const imagemUrl = dadosPost && dadosPost.imagem_url;
              return (
                <div className={`feed-item ${l.tipo}`} key={l.id}>
                  {obra && obra.cover_url ? (
                    <img className="feed-capa" src={obra.cover_url} alt="" loading="lazy" />
                  ) : (
                    <div className="feed-capa feed-capa-ph display" aria-hidden="true">
                      {((obra && obra.name) || "?").trim()[0]?.toUpperCase()}
                    </div>
                  )}
                  <div className="feed-txt">
                    <p className="feed-frase">
                      <span className="feed-quem">{nomeDe(l.user_id)}</span> {acao}
                      {comObra && obra ? <span className="feed-obra"> {obra.name}</span> : null}
                    </p>
                    {/* Na linha agrupada, os nomes das obras vão aqui —
                        "adicionou 12 obras" sem dizer quais é um número
                        sem assunto. */}
                    {!comObra && (
                      <p className="feed-obras mono">
                        {l.eventos
                          .slice(0, 4)
                          .map((e) => (e.obras && e.obras.name) || "?")
                          .join(", ")}
                        {l.n > 4 ? ` e mais ${l.n - 4}` : ""}
                      </p>
                    )}
                    {legenda && <p className="feed-legenda">"{legenda}"</p>}
                    {imagemUrl && (
                      <img className="feed-imagem" src={imagemUrl} alt="" loading="lazy" />
                    )}
                    <p className="feed-quando mono">{tempoRel(l.quando)}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {!feedFim && (
            <button
              className="diario-mais"
              onClick={() => carregarFeed(true)}
              disabled={feedBuscando}
            >
              {feedBuscando ? "Carregando…" : "Ver mais"}
            </button>
          )}
        </>
      )}
    </section>
  );
}
