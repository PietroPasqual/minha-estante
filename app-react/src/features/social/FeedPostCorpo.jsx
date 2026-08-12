import { tempoRel } from "../../lib/helpers";
import { useCampos } from "../../store/useCampos";
import SpoilerBlur from "../../components/SpoilerBlur";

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
  legenda,
  imagem,
  resenhaTrecho,
  resenhaSpoiler,
  souEu,
}) {
  const { abrirPerfilDoPost } = useCampos("abrirPerfilDoPost");
  const trecho = resenhaTrecho && <p className="feed-legenda">"{resenhaTrecho}"</p>;

  // ---------- por que o cabeçalho às vezes não é botão ----------
  // Post antigo, guardado antes de `userId` passar a ser enviado, não
  // tem para onde ir. Um botão que não leva a lugar nenhum é pior do que
  // texto: promete e não cumpre. Sem o id, volta a ser texto.
  const podeAbrir = souEu || !!userId;
  const quem = (
    <>
      <span className="feed-avatar" aria-hidden="true">
        {avatarUrl ? <img src={avatarUrl} alt="" /> : nome.slice(0, 1).toUpperCase()}
      </span>
      <div className="feed-post-quem">
        <span className="feed-post-nome">{nome}</span>
        <span className="feed-post-tempo mono">{tempoRel(quando)}</span>
      </div>
    </>
  );

  return (
    <>
      <header className="feed-post-head">
        {podeAbrir ? (
          <button
            type="button"
            className="feed-post-autor"
            onClick={() => abrirPerfilDoPost(userId, nome, souEu)}
            title={souEu ? "Ver o seu perfil" : `Ver o perfil de ${nome}`}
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
          {comObra && obra ? <span className="feed-obra"> {obra.name}</span> : null}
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
