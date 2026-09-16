import { useEffect, useState } from "react";
import { useCampos } from "../../store/useCampos";
import { agruparFeed, fraseDoFeed } from "../../lib/feed";
import { tipoDe } from "../../lib/helpers";
import FeedPostCorpo from "./FeedPostCorpo";
import NomeComSelo from "../../components/NomeComSelo";
import { estiloDeAcento } from "../../lib/paletaPerfil";
import Avatar from "../../components/Avatar";
import { insigniasGuardadas } from "../../lib/insignias";
import { statusEmUso } from "../../lib/status";

const ABAS = [
  { id: "para-voce", label: "Para você" },
  { id: "seguindo", label: "Seguindo" },
];

// ---------- O feed ----------
// Mora em `social/` e não em `perfil/` porque é conteúdo dos OUTROS: o
// Perfil é a sua conta e os seus números, e o feed é o que os seus
// amigos andaram fazendo. Virou a seção padrão do app (ver HomePage.jsx)
// — a "área social" que abre primeiro, no estilo LinkedIn/Twitter.
//
// Cada linha é um EVENTO gravado quando aconteceu, agrupado por
// `lib/feed.js`. Ver supabase/atividades.sql.
//
// ---------- Para você vs. Seguindo ----------
// `carregarFeed` já busca amigos + quem você segue + você mesmo NUMA
// consulta só — dividir isso em duas buscas dobraria as idas ao banco
// por uma coisa que dá para responder com o que já chegou. "Seguindo" é
// um FILTRO sobre a mesma página, não uma paginação própria: mostra só
// quem você segue de propósito (e você mesmo, como no Twitter), contra
// "Para você", que é tudo — amigos e seguidos juntos.
//
// ---------- curtir e comentar: só em post de evento único ----------
// Uma linha agrupada ("adicionou 12 obras") não tem um `atividade_id`
// sozinho para pendurar curtida ou comentário — a mesma fronteira já
// usada pela legenda e pela foto. Comentar abre uma tela própria
// (ComentariosModal), como no Twitter: tocar no balão leva para o post
// pinado no topo com a conversa embaixo, em vez de abrir por dentro da
// lista.
// Qual atividade um botão de curtir/comentar/repostar deve mirar. Numa
// linha `repostou` é a do ORIGINAL, nunca a da linha de repost — a
// mesma função que decide isso no render decide o que falta buscar no
// efeito abaixo, para as duas contas nunca desalinharem.
const idDeEngajamento = (l) =>
  l.tipo === "repostou"
    ? l.eventos[0].original && l.eventos[0].original.id
    : l.n === 1
      ? l.eventos[0].id
      : null;

export default function FeedCard() {
  const {
    feed,
    feedFim,
    feedBuscando,
    carregarFeed,
    feedCurtidas,
    feedReposts,
    feedComentariosContagem,
    carregarCurtidasDoFeed,
    curtirPost,
    repostar,
    desfazerRepost,
    abrirComentarios,
    abrirNovoPost,
    abrirRepostar,
    nomes,
    user,
    perfil,
    amizades,
    seguindo,
  } = useCampos(
    "feed",
    "feedFim",
    "feedBuscando",
    "carregarFeed",
    "feedCurtidas",
    "feedReposts",
    "feedComentariosContagem",
    "carregarCurtidasDoFeed",
    "curtirPost",
    "repostar",
    "desfazerRepost",
    "abrirComentarios",
    "abrirNovoPost",
    "abrirRepostar",
    "nomes",
    "user",
    "perfil",
    "amizades",
    "seguindo"
  );
  const [aba, setAba] = useState("para-voce");

  // `amizades.length` na dependência e não o array: a lista é
  // reconstruída a cada carga do social, e o array como dependência
  // rebuscaria o feed inteiro sem nada ter mudado.
  const quantosAmigos = amizades.filter((a) => a.status === "aceita").length;
  useEffect(() => {
    carregarFeed(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quantosAmigos]);

  const sigo = seguindo instanceof Set ? seguindo : new Set();
  const todasAsLinhas = agruparFeed(feed || []);
  const linhas =
    aba === "seguindo"
      ? todasAsLinhas.filter((l) => l.user_id === user?.id || sigo.has(l.user_id))
      : todasAsLinhas;

  // Busca as curtidas/contagens dos posts que ainda não têm número — só
  // dos de evento único, os únicos que podem ser curtidos. Roda de novo
  // quando `feed` muda (nova página), e o próprio pedido filtra o que
  // falta — reabrir a mesma página não refaz o que já chegou.
  useEffect(() => {
    const faltando = todasAsLinhas.map(idDeEngajamento).filter((id) => id && !(id in feedCurtidas));
    if (faltando.length) carregarCurtidasDoFeed(faltando);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feed]);

  const nomeDe = (uid) =>
    uid === (user && user.id) ? "Você" : (nomes[uid] && nomes[uid].nome) || "Leitor";
  const avatarDe = (uid) =>
    uid === (user && user.id) ? perfil && perfil.avatar_url : nomes[uid] && nomes[uid].avatarUrl;
  // ---------- os SEUS cards também levam o seu selo e a sua cor ----------
  // A fonte muda (o seu perfil está na memória; o dos outros veio pelo
  // `nomesDe`), mas o resultado é o mesmo — e tem de ser: um feed em que
  // todo mundo tem assinatura menos você pareceria defeito. O resto do
  // app continua normal; o que a cor alcança é o anel e o selo deste
  // card.
  const tituloDe = (uid) =>
    (uid === (user && user.id) ? perfil && perfil.titulo : nomes[uid] && nomes[uid].titulo) || null;
  const corDe = (uid) =>
    (uid === (user && user.id) ? perfil && perfil.cor_destaque : nomes[uid] && nomes[uid].cor) ||
    null;
  // ---------- a moldura de OUTRA pessoa não é recalculada ----------
  // Para o seu próprio card dá: as suas obras e as suas leituras estão
  // na loja. Para os outros não — quem visita não lê `leituras` alheia,
  // e é por isso que a `estatisticas_publicas` existe e devolve só
  // números.
  //
  // Então aqui vale o que está GUARDADO. Uma moldura que deixou de
  // valer continua aparecendo no feed até o dono abrir o próprio app,
  // onde o recálculo a derruba. É o mesmo efeito colateral que o item 24
  // já registra para o título.
  const molduraDe = (uid) =>
    (uid === (user && user.id) ? perfil && perfil.moldura : nomes[uid] && nomes[uid].moldura) ||
    null;
  // A cor PRÓPRIA da moldura, quando a pessoa escolheu uma. Mesma
  // costura do `molduraDe` logo acima: o perfil do dono guarda nome de
  // COLUNA (`moldura_cor`), e o dos outros já vem traduzido pelo
  // `nomesDe` (`molduraCor`).
  const corDaMolduraDe = (uid) =>
    (uid === (user && user.id)
      ? perfil && perfil.moldura_cor
      : nomes[uid] && nomes[uid].molduraCor) || null;
  // Guardadas, e não recalculadas, pelo mesmo motivo da moldura: as
  // obras e leituras de outra pessoa não estão aqui.
  // O perfil do dono guarda nome de COLUNA (`status_emoji`); o dos
  // outros já vem traduzido pelo `nomesDe` (`statusEmoji`). Traduzir
  // aqui é mais barato que ensinar o `statusEmUso` a falar as duas.
  const aoContrario = (p) =>
    p && {
      statusEmoji: p.status_emoji,
      statusTexto: p.status_texto,
      statusExpiraEm: p.status_expira_em,
    };
  const statusDe = (uid) =>
    statusEmUso(uid === (user && user.id) ? aoContrario(perfil) : nomes[uid]);
  const insigniasDe = (uid) =>
    insigniasGuardadas(
      uid === (user && user.id) ? perfil && perfil.insignias : nomes[uid] && nomes[uid].insignias
    );

  return (
    <section className="perfil-card feed-card">
      <h3 className="perfil-section-title display">O que anda acontecendo</h3>

      <div className="feed-abas" role="tablist" aria-label="Filtrar o feed">
        {ABAS.map(({ id, label }) => (
          <button
            key={id}
            role="tab"
            aria-selected={aba === id}
            className={`feed-aba ${aba === id ? "active" : ""}`}
            onClick={() => setAba(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* O compositor mora aqui, fora do bloco de baixo, para aparecer
          mesmo com o feed vazio ou ainda carregando — a pessoa não
          precisa esperar nada acontecer para poder publicar algo. */}
      <button type="button" className="feed-compor" onClick={() => abrirNovoPost()}>
        <Avatar
          classe="feed-avatar"
          url={perfil && perfil.avatar_url}
          nome={nomeDe(user && user.id)}
        />
        <span className="feed-compor-texto">No que você está pensando?</span>
      </button>

      {feed === null ? (
        <div className="loading mono">carregando…</div>
      ) : linhas.length === 0 ? (
        <p className="perfil-empty">
          {aba === "seguindo"
            ? "Ninguém que você segue publicou nada ainda."
            : "Nada por aqui ainda. O feed enche sozinho conforme você e seus amigos começam e terminam obras — e você escolhe o que publicar nas Configurações."}
        </p>
      ) : (
        <>
          <div className="feed">
            {linhas.map((l) => {
              const ehRepost = l.tipo === "repostou";
              // Num repost, TUDO que aparece do post em si (autor,
              // frase, legenda, imagem, curtir/comentar) é do ORIGINAL
              // — quem repostou só empresta a linha do tempo. Ver o
              // cabeçalho de supabase/repost.sql.
              const origem = ehRepost ? l.eventos[0].original : l.eventos[0];
              const obra = origem.obras;
              const linhaOrigem = ehRepost ? { tipo: origem.tipo, n: 1, eventos: [origem] } : l;
              const { acao, comObra } = fraseDoFeed(linhaOrigem, tipoDe(obra || {}));
              // Só existe legenda (e foto) em post de um evento só (iniciou
              // ou finalizou, pelo <select> do card) — ver
              // publicarComLegenda. Uma linha agrupada ("adicionou 12
              // obras") não tem como ter uma legenda só sua, então nem olha
              // para `dados` nesse caso.
              const dadosPost = ehRepost || l.n === 1 ? origem.dados : null;
              const legenda = dadosPost && dadosPost.legenda;
              const imagemPost = dadosPost && dadosPost.imagem_url;
              // Só existe em post `resenhou` — o trecho já vem cortado do
              // banco (ver lib/resenhas.js), então é só exibir.
              const resenhaTrecho = origem.tipo === "resenhou" && dadosPost && dadosPost.trecho;
              const resenhaSpoiler = !!(dadosPost && dadosPost.spoiler);
              const souEu = origem.user_id === (user && user.id);
              // A capa da obra NÃO entra mais como imagem do feed — só
              // a frase ("Fulano terminou Nome da Obra") já diz tudo, e
              // a capa competia com ela por atenção. O que resta é a
              // foto de um post antigo (de antes do envio de foto ter
              // saído do ar): continua aparecendo, é dado que já existe.
              const imagem = imagemPost || null;
              const nome = nomeDe(origem.user_id);
              const avatarUrl = avatarDe(origem.user_id);
              const titulo = tituloDe(origem.user_id);
              const cor = corDe(origem.user_id);
              const quando = ehRepost ? origem.created_at : l.quando;
              const atividadeId = idDeEngajamento(l);
              const curtida = atividadeId ? feedCurtidas[atividadeId] || { n: 0, eu: false } : null;
              const repost = atividadeId ? feedReposts[atividadeId] || { n: 0, eu: false } : null;
              // Só para o selo "🔁 Fulano repostou" e a citação — as duas
              // únicas coisas que pertencem a quem REPOSTOU, não ao
              // original.
              const nomeReposter = ehRepost ? nomeDe(l.user_id) : null;
              const legendaDoRepost = ehRepost && l.eventos[0].dados && l.eventos[0].dados.legenda;
              const infoDoPost = {
                atividadeId,
                // quem escreveu, para o cabeçalho levar ao perfil dela —
                // vale tanto na lista quanto na tela de comentários, que
                // espalha este mesmo objeto dentro do FeedPostCorpo
                userId: origem.user_id,
                nome,
                avatarUrl,
                quando,
                acao,
                comObra,
                obra,
                legenda,
                imagem,
                resenhaTrecho,
                resenhaSpoiler,
                souEu,
                // Viajam junto porque o ComentariosModal desenha ESTE
                // mesmo cabeçalho, e é montado por fora do Feed: sem
                // isto, o post pinado lá perderia o selo e a cor que a
                // linha da lista mostra.
                titulo,
                cor,
              };
              const corpo = (
                <FeedPostCorpo
                  moldura={molduraDe(origem.user_id)}
                  corMoldura={corDaMolduraDe(origem.user_id)}
                  insignias={insigniasDe(origem.user_id)}
                  status={statusDe(origem.user_id)}
                  userId={origem.user_id}
                  nome={nome}
                  avatarUrl={avatarUrl}
                  quando={quando}
                  acao={acao}
                  comObra={comObra}
                  obra={obra}
                  legenda={legenda}
                  imagem={imagem}
                  resenhaTrecho={resenhaTrecho}
                  resenhaSpoiler={resenhaSpoiler}
                  souEu={souEu}
                  titulo={titulo}
                  cor={cor}
                />
              );

              return (
                <article className={`feed-post ${l.tipo}`} key={l.id}>
                  {ehRepost && (
                    <p className="feed-repost-selo">
                      🔁 {nomeReposter === "Você" ? "Você repostou" : `${nomeReposter} repostou`}
                    </p>
                  )}
                  {legendaDoRepost && <p className="feed-post-texto">{legendaDoRepost}</p>}

                  {ehRepost ? (
                    <div className="feed-post-aninhado">{corpo}</div>
                  ) : atividadeId ? (
                    corpo
                  ) : (
                    <>
                      <header
                        className={`feed-post-head ${cor ? "tem-acento" : ""}`}
                        style={estiloDeAcento(cor)}
                      >
                        <Avatar
                          classe="feed-avatar"
                          url={avatarUrl}
                          nome={nome}
                          moldura={molduraDe(origem.user_id)}
                          corMoldura={corDaMolduraDe(origem.user_id)}
                          cor={cor}
                        />
                        <div className="feed-post-quem">
                          <NomeComSelo
                            nome={nome}
                            titulo={titulo}
                            cor={cor}
                            insignias={insigniasDe(origem.user_id)}
                            status={statusDe(origem.user_id)}
                            statusSoEmoji
                            classeNome="feed-post-nome"
                          />
                        </div>
                      </header>
                      <p className="feed-post-frase">
                        {acao}
                        {comObra && obra ? <span className="feed-obra"> {obra.name}</span> : null}
                      </p>
                      {/* Na linha agrupada, os nomes das obras vão aqui —
                          "adicionou 12 obras" sem dizer quais é um número
                          sem assunto. */}
                      <p className="feed-obras mono">
                        {l.eventos
                          .slice(0, 4)
                          .map((e) => (e.obras && e.obras.name) || "?")
                          .join(", ")}
                        {l.n > 4 ? ` e mais ${l.n - 4}` : ""}
                      </p>
                    </>
                  )}

                  {atividadeId && (
                    <footer className="feed-post-footer">
                      <button
                        className={`feed-acao ${curtida.eu ? "on" : ""}`}
                        onClick={() => curtirPost(atividadeId)}
                        aria-label={curtida.eu ? "Descurtir" : "Curtir"}
                      >
                        {curtida.eu ? "❤" : "♡"} {curtida.n || 0}
                      </button>
                      <button
                        className="feed-acao"
                        onClick={() => abrirComentarios(infoDoPost)}
                        aria-label="Comentar"
                      >
                        💬 {feedComentariosContagem[atividadeId] || ""}
                      </button>
                      <button
                        className={`feed-acao feed-acao-repost ${repost.eu ? "on" : ""}`}
                        onClick={() =>
                          repost.eu ? desfazerRepost(atividadeId) : repostar(atividadeId)
                        }
                        aria-label={repost.eu ? "Desfazer repost" : "Repostar"}
                      >
                        {/* 🔁 é emoji colorido: sozinho, o CSS de `.on` não
                            muda a cor DELE, só do número ao lado — a
                            mesma razão pela qual curtir troca ♡ por ❤
                            em vez de colorir o coração vazio. Aqui troca
                            por um símbolo neutro (↻) quando ainda não
                            repostou. */}
                        {repost.eu ? "🔁" : "↻"} {repost.n || 0}
                      </button>
                      {/* "Citar" some depois de repostar: um repost por
                          pessoa por original (ver repost.sql) — citar de
                          novo tentaria criar um segundo, que o banco já
                          recusaria sozinho. Desfazer o repost simples
                          traz o botão de volta. */}
                      {!repost.eu && (
                        <button
                          className="feed-acao"
                          onClick={() => abrirRepostar(infoDoPost)}
                          aria-label="Citar"
                        >
                          ❝
                        </button>
                      )}
                    </footer>
                  )}
                </article>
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
