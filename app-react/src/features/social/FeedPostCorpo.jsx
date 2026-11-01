import { tempoRel } from "../../lib/helpers";
import { useCampos } from "../../store/useCampos";
import SpoilerBlur from "../../components/SpoilerBlur";
import NomeComSelo from "../../components/NomeComSelo";
import { classeDeAcento, estiloDeAcento } from "../../lib/paletaPerfil";
import Avatar from "../../components/Avatar";
import ChipDaObra from "./ChipDaObra";

// ---------- O corpo de um post, sozinho ----------
// Cabeçalho (avatar + nome + hora), a frase do que aconteceu, a
// legenda e a imagem — nessa ordem, sempre. Existe separado do
// FeedCard porque o MESMO post aparece em dois lugares: a linha da
// lista e o cabeçalho pinado do ComentariosModal (que é montado por
// FORA do Feed, em App.jsx). Duplicar este bloco nos dois arriscaria
// os dois desenhos se desalinharem com o tempo.
export default function FeedPostCorpo({
  userId,
  nome,
  avatarUrl,
  quando,
  acao,
  comObra,
  obra,
  aoAbrirObra,
  legenda,
  imagem,
  resenhaTrecho,
  resenhaSpoiler,
  souEu,
  titulo,
  cor,
  moldura,
  corMoldura,
  insignias = [],
  status = null,
}) {
  const { abrirPerfilDoPost, abrirMiniPerfil } = useCampos("abrirPerfilDoPost", "abrirMiniPerfil");
  const trecho = resenhaTrecho && <p className="feed-legenda">"{resenhaTrecho}"</p>;
  // ---------- a cor é do AUTOR DESTE post, e mora no cabeçalho dele ----------
  // No cabeçalho, e não no `<article>` inteiro: assim ela alcança o anel
  // do avatar e o selo do título — que é tudo o que a aba Social pinta —
  // e não encosta na legenda, na frase nem no card de baixo. Num repost,
  // este corpo é o do ORIGINAL, então a cor é a de quem escreveu, e não
  // a de quem repostou.
  const destaque = estiloDeAcento(cor);

  // ---------- por que o cabeçalho às vezes não é botão ----------
  // Post antigo, guardado antes de `userId` passar a ser enviado, não
  // tem para onde ir. Um botão que não leva a lugar nenhum é pior do que
  // texto: promete e não cumpre. Sem o id, volta a ser texto.
  const podeAbrir = souEu || !!userId;
  const quem = (
    <>
      <Avatar
        classe="feed-avatar"
        url={avatarUrl}
        nome={nome}
        moldura={moldura}
        cor={cor}
        corMoldura={corMoldura}
      />
      <div className="feed-post-quem">
        <NomeComSelo
          nome={nome}
          titulo={titulo}
          cor={cor}
          insignias={insignias}
          status={status}
          statusSoEmoji
          classeNome="feed-post-nome"
        />
        <span className="feed-post-tempo mono">{tempoRel(quando)}</span>
      </div>
    </>
  );

  return (
    <>
      <header className={`feed-post-head ${classeDeAcento(cor)}`} style={destaque}>
        {podeAbrir ? (
          <button
            type="button"
            className="feed-post-autor"
            onClick={(e) =>
              // ---------- do feed não se NAVEGA mais (Etapa 9) ----------
              // Tocar aqui levava para o perfil inteiro, e voltar não
              // devolvia a rolagem: o gesto mais comum da trilha ("quem é
              // essa pessoa?") custava o lugar em que se estava. Agora
              // abre o mini-perfil, ancorado neste próprio cabeçalho, e o
              // "Ver perfil" de dentro dele continua levando para lá.
              //
              // O PRÓPRIO perfil é a exceção: um mini-perfil de si mesmo
              // não tem ação nenhuma a oferecer (nem adicionar, nem
              // seguir, nem denunciar), então tocar no seu avatar
              // continua abrindo o seu perfil.
              souEu
                ? abrirPerfilDoPost(userId, nome, souEu)
                : abrirMiniPerfil(userId, nome, e.currentTarget)
            }
            title={souEu ? "Ver o seu perfil" : `Quem é ${nome}`}
          >
            {quem}
          </button>
        ) : (
          quem
        )}
      </header>

      {/* Post livre (tipo `postou`): `acao` vem vazia — não há "Fulano
          ___" nenhum para desenhar, e a legenda deixa de ser uma legenda
          (aspas, itálico) para virar o próprio corpo do post. */}
      {acao && (
        <p className="feed-post-frase">
          {acao}
          {comObra && obra ? (
            <>
              {" "}
              <ChipDaObra obra={obra} aoAbrir={aoAbrirObra} />
            </>
          ) : null}
        </p>
      )}

      {legenda &&
        (acao ? (
          <p className="feed-legenda">"{legenda}"</p>
        ) : (
          <p className="feed-post-texto">{legenda}</p>
        ))}
      {trecho && resenhaSpoiler && !souEu ? <SpoilerBlur>{trecho}</SpoilerBlur> : trecho}
      {imagem && <img className="feed-imagem" src={imagem} alt="" loading="lazy" />}
    </>
  );
}
