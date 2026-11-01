import { lazy, Suspense, useEffect, useState } from "react";
import { useCampos } from "../../store/useCampos";
import { agruparFeed, fraseDoFeed, somenteLeituras } from "../../lib/feed";
import { tipoDe } from "../../lib/helpers";
import FeedPostCorpo from "./FeedPostCorpo";
import ChipDaObra from "./ChipDaObra";
import NomeComSelo from "../../components/NomeComSelo";
import { classeDeAcento, estiloDeAcento } from "../../lib/paletaPerfil";
import Avatar from "../../components/Avatar";
import { insigniasGuardadas } from "../../lib/insignias";
import { statusEmUso } from "../../lib/status";
// ---------- a folha do social vem junto ----------
// O FeedCard é uma porta adiada PRÓPRIA (HomePage.jsx): quem abre o Feed
// direto, sem ter passado pelo Social antes, nunca baixava o social.css
// — e o `.feed-avatar` sem os 36px dele desenhava a foto (e a moldura
// por cima) do tamanho original, cobrindo o cartão inteiro.
import "./social.css";

// A ficha só é baixada quando alguém toca num chip de obra.
const FichaDaMidia = lazy(() => import("../alta/FichaDaMidia"));

const ABAS = [
  { id: "tudo", label: "Tudo" },
  { id: "seguindo", label: "Seguindo" },
];

// ---------- O feed ----------
// Mora em `social/` e não em `perfil/` porque é conteúdo dos OUTROS: o
// Perfil é a sua conta e os seus números, e o feed é o que os seus
// amigos andaram lendo e assistindo.
//
// Cada linha é um EVENTO gravado quando aconteceu, agrupado por
// `lib/feed.js`. Ver supabase/atividades.sql.
//
// ---------- ele voltou, e voltou menor ----------
// O feed esteve desligado: a política "atividade publica e publica"
// alcançava qualquer perfil `publico`, e `publico` virou o padrão de
// todo mundo — a linha do tempo chegava a gente que nunca escolheu
// aparecer para estranhos. Quem fechou isso foi o BANCO, não esta tela:
// o supabase/feed-desligado.sql derrubou a política, e `atividades`
// voltou a ser legível só pelo dono, pelos amigos e pelos seguidores. É
// por isso que religar a navegação agora é seguro — a plateia do
// `carregarFeed` (você + amigos + quem você segue) é exatamente o que a
// RLS já permite.
//
// E voltou com uma regra nova, pedida pelo dono: "somente o que cada um
// viu ou tá vendo, sem ter post além disso". Ela está escrita no
// `TIPOS_DO_FEED` do lib/feed.js, com o porquê de cada exclusão. O que
// some daqui junto com ela:
//
//   o compositor ("No que você está pensando?"), porque `postou` não
//     aparece mais — um botão que publica para lugar nenhum é pior que
//     botão nenhum;
//   repostar e citar, pelo mesmo motivo (`repostou` também saiu).
//
// Curtir e comentar FICAM: os dois se penduram num evento que está na
// tela e não acrescentam linha nenhuma à linha do tempo de ninguém.
//
// ---------- Tudo vs. Seguindo ----------
// `carregarFeed` já busca amigos + quem você segue + você mesmo NUMA
// consulta só — dividir isso em duas buscas dobraria as idas ao banco
// por uma coisa que dá para responder com o que já chegou. "Seguindo" é
// um FILTRO sobre a mesma página, não uma paginação própria: mostra só
// quem você segue de propósito (e você mesmo, como no Twitter), contra
// "Tudo", que é amigos e seguidos juntos.
//
// A aba se chamava "Para você". Trocou de nome quando a seção "Em alta"
// virou "For you": duas telas do mesmo app com o mesmo nome, uma em
// português e outra em inglês, é a pior forma de ter dois nomes.
//
// ---------- curtir e comentar: só em post de evento único ----------
// Uma linha agrupada não tem um `atividade_id` sozinho para pendurar
// curtida ou comentário. Na prática o `TIPOS_DO_FEED` não tem nenhum dos
// dois tipos agrupáveis (`adicionou` e `favoritou` ficaram de fora),
// então toda linha é de um evento só — mas a guarda fica: ela é sobre o
// que o agrupamento PODE devolver, e não sobre o que ele devolve hoje.
//
// Comentar abre uma tela própria (ComentariosModal), como no Twitter:
// tocar no balão leva para o post pinado no topo com a conversa embaixo,
// em vez de abrir por dentro da lista.
const idDeEngajamento = (l) => (l.n === 1 ? l.eventos[0].id : null);

export default function FeedCard() {
  const {
    feed,
    feedFim,
    feedBuscando,
    carregarFeed,
    feedCurtidas,
    feedComentariosContagem,
    carregarCurtidasDoFeed,
    curtirPost,
    abrirComentarios,
    nomes,
    user,
    perfil,
    amizades,
    seguindo,
    abrirFicha,
    fichaAberta,
    fecharFicha,
  } = useCampos(
    "feed",
    "feedFim",
    "feedBuscando",
    "carregarFeed",
    "feedCurtidas",
    "feedComentariosContagem",
    "carregarCurtidasDoFeed",
    "curtirPost",
    "abrirComentarios",
    "nomes",
    "user",
    "perfil",
    "amizades",
    "seguindo",
    "abrirFicha",
    "fichaAberta",
    "fecharFicha"
  );
  const [aba, setAba] = useState("tudo");
  const [fichaJaAbriu, setFichaJaAbriu] = useState(false);
  if (fichaAberta && !fichaJaAbriu) setFichaJaAbriu(true);

  // `amizades.length` na dependência e não o array: a lista é
  // reconstruída a cada carga do social, e o array como dependência
  // rebuscaria o feed inteiro sem nada ter mudado.
  const quantosAmigos = amizades.filter((a) => a.status === "aceita").length;
  useEffect(() => {
    carregarFeed(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quantosAmigos]);

  const sigo = seguindo instanceof Set ? seguindo : new Set();
  // O `somenteLeituras` é a segunda tranca: o `paginaDoFeed` já pede ao
  // banco só os tipos do feed, e isto garante que uma página que veio
  // por outro caminho (cache, teste, um serviço novo) não desenhe um
  // post livre que a regra tirou.
  const todasAsLinhas = agruparFeed(somenteLeituras(feed || []));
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
      {/* ---------- `h2`, e não o `h3` que ele era ----------
          Ele era `h3` quando o feed morava DENTRO de outra página, como
          mais um bloco entre vários. Agora ele é a seção inteira, e é o
          único cabeçalho dela: um `h3` logo abaixo do `h1 "Estanty"`
          pula um nível, e quem navega por cabeçalho (o gesto mais comum
          de leitor de tela) não teria onde parar antes dos posts.

          É a mesma correção que o `h2 sr-only "Sua estante"` fez na
          HomePage. Aqui ele não precisa ser `sr-only`: o título já está
          na tela, e é este. A classe não muda — o desenho vem dela, não
          da tag. */}
      <h2 className="perfil-section-title display">O que anda acontecendo</h2>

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

      {feed === null ? (
        <div className="loading mono">carregando…</div>
      ) : linhas.length === 0 ? (
        <p className="perfil-empty">
          {aba === "seguindo"
            ? "Ninguém que você segue começou ou terminou nada ainda."
            : "Nada por aqui ainda. O feed enche sozinho conforme você e seus amigos começam e terminam obras — e você escolhe o que publicar nas Configurações."}
        </p>
      ) : (
        <>
          <div className="feed">
            {linhas.map((l) => {
              const origem = l.eventos[0];
              const obra = origem.obras;
              const { acao, comObra } = fraseDoFeed(l, tipoDe(obra || {}));
              // Só existe legenda (e foto) em post de um evento só — ver
              // publicarComLegenda.
              const dadosPost = l.n === 1 ? origem.dados : null;
              const legenda = dadosPost && dadosPost.legenda;
              const imagemPost = dadosPost && dadosPost.imagem_url;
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
              const quando = l.quando;
              const atividadeId = idDeEngajamento(l);
              const curtida = atividadeId ? feedCurtidas[atividadeId] || { n: 0, eu: false } : null;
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
                souEu,
                // Viajam junto porque o ComentariosModal desenha ESTE
                // mesmo cabeçalho, e é montado por fora do Feed: sem
                // isto, o post pinado lá perderia o selo e a cor que a
                // linha da lista mostra.
                titulo,
                cor,
              };

              return (
                <article className={`feed-post ${l.tipo}`} key={l.id}>
                  {atividadeId ? (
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
                      aoAbrirObra={abrirFicha}
                      legenda={legenda}
                      imagem={imagem}
                      souEu={souEu}
                      titulo={titulo}
                      cor={cor}
                    />
                  ) : (
                    <>
                      <header
                        className={`feed-post-head ${classeDeAcento(cor)}`}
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
                        {comObra && obra ? (
                          <>
                            {" "}
                            <ChipDaObra obra={obra} aoAbrir={abrirFicha} />
                          </>
                        ) : null}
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
      {/* ---------- a ficha do chip da obra ----------
          Montada só depois da primeira abertura, para a saída animada
          funcionar nas seguintes sem baixar a ficha de quem nunca toca. */}
      {(fichaAberta || fichaJaAbriu) && (
        <Suspense fallback={null}>
          <FichaDaMidia aberta={fichaAberta} aoFechar={fecharFicha} />
        </Suspense>
      )}
    </section>
  );
}
