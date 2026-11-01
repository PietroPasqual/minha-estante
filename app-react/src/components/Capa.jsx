import { useState } from "react";
import { capaQueCarrega } from "../lib/sugestoes";

// ---------- A capa, e o quadrinho que fica no lugar dela ----------
// O `<img>` cru tem um estado que ninguém desenha: quando a URL falha, o
// navegador põe o ícone de imagem rasgada — aquele papel dobrado com um
// risco. O dono fotografou seis deles na estante pública, que é
// justamente a tela que estranhos abrem.
//
// A capa vem de servidor de terceiro (AniList, MangaDex, TMDB, ou uma
// URL colada à mão), então falhar não é exceção: é link que expirou,
// host que bloqueou hotlink, ou a pessoa colando um endereço que já não
// existe. O app não controla nenhum desses.
//
// ---------- e por que estado, e não CSS ----------
// Dava para pôr o quadrinho ATRÁS do `<img>` e deixar a imagem cobri-lo
// quando chegasse — sem JavaScript nenhum. Mas aí o quadrinho continua
// no DOM debaixo de toda capa que carregou, e o leitor de tela de quem
// navega por ali passa a ouvir uma letra solta em cada card.
//
// Com `onError` o que sobra na tela é UM elemento só, e é o certo dos
// dois. O custo é um `useState` por card, que é o mesmo custo que o
// resto do card já tem.
// ---------- a capa que não veio vira uma capa tipográfica ----------
// Uma letra gigante sobre pontos deixava toda obra sem imagem igual a
// qualquer outra na grade. Com o `tipo`, o quadrinho vira uma capa de
// livro: tarja na cor do tipo, o nome da obra e o rótulo do tipo. As
// cores são as do app (nenhuma nova). Sem `tipo` o desenho antigo (a
// inicial) continua, para as telas que não sabem o tipo.
const ROTULO_TIPO = {
  manga: "Mangá",
  serie: "Série",
  dorama: "Dorama",
  anime: "Anime",
  filme: "Filme",
  livro: "Livro",
};
const COR_TIPO = {
  manga: "var(--red)",
  serie: "var(--blue)",
  dorama: "var(--purple)",
  anime: "var(--purple)",
  filme: "var(--gold)",
  livro: "var(--green)",
};

const classes = (...partes) => partes.filter(Boolean).join(" ");

export default function Capa({
  url,
  nome,
  className = "",
  baseClass = "cover",
  placeholderClassName = "cover-ph display",
  alt,
  tipo,
  onFalha,
  onCarregou,
}) {
  // ---------- o que se guarda é a URL que falhou, e não um booleano ----------
  // O componente fica preso pelo ID da obra, que não muda quando a capa
  // muda. Guardar a URL faz um endereço novo voltar a ser tentado sem
  // depender de desmontar o componente ou recarregar a página.
  const [urlQueFalhou, setUrlQueFalhou] = useState(null);

  // ---------- a capa do MangaDex nunca chega a ser pedida ----------
  // O `uploads.mangadex.org` não FALHA fora do site dele: responde 200
  // com um cartão escrito "You can read this at MangaDex". O `onError`
  // abaixo não pega isso, e o cartão aparecia no lugar da capa — em
  // 26/09, o Jujutsu Kaisen das "Populares de sempre", vindo do catálogo
  // compartilhado. A regra é a mesma das sugestões (`capaQueCarrega`):
  // pela origem, porque pelo resultado não dá para saber.
  const capa = capaQueCarrega(url);

  // ---------- o quadrinho é um `<span>`, e não um `<div>` ----------
  // Ele nasceu `<div>`, e isso passou a importar quando a descoberta pôs
  // a capa DENTRO de um botão (o cartão que abre a ficha): o modelo de
  // conteúdo do `<button>` aceita conteúdo de frase, e `<div>` é
  // conteúdo de fluxo — a mesma regra que fez o `SpoilerBlur` não ser um
  // botão de verdade.
  //
  // A troca é invisível na tela porque toda classe de quadrinho deste app
  // declara o próprio `display` (`.cover-ph` é `flex`, os da sessão são
  // `grid`), então nada depende do `display: block` que o `<div>` trazia.
  // Quem não tem capa e quem tem uma URL quebrada chegam ao mesmo desenho.
  if (!capa || urlQueFalhou === capa) {
    const nomeLimpo = (nome || "").trim();
    // Só vira capa tipográfica com tipo conhecido E nome: sem nome não há
    // o que escrever, e a inicial "?" já diz isso.
    const tipografica = ROTULO_TIPO[tipo] && nomeLimpo;
    return (
      <span
        className={classes(
          baseClass === "cover" && placeholderClassName === "cover-ph display"
            ? "cover cover-ph display"
            : classes(baseClass, placeholderClassName),
          tipografica && "capa-tipografica",
          className
        )}
        style={tipografica ? { "--cor-tipo": COR_TIPO[tipo] } : undefined}
        aria-hidden="true"
      >
        {tipografica ? (
          <>
            <span className="capa-tarja" />
            <span className="capa-titulo">{nomeLimpo}</span>
            <span className="capa-tipo">{ROTULO_TIPO[tipo]}</span>
          </>
        ) : (
          ((nome || "?").trim()[0] || "?").toUpperCase()
        )}
      </span>
    );
  }

  return (
    <img
      className={
        baseClass === "cover" ? `cover ${className}`.trim() : classes(baseClass, className)
      }
      src={capa}
      alt={alt !== undefined ? alt : nome ? "Capa de " + nome : ""}
      loading="lazy"
      decoding="async"
      // Uma falha de rede pode ser temporária. Quando a mesma URL volta a
      // carregar (por exemplo, depois de remontar o card), avisa a estante
      // para ela deixar de tratá-la como quebrada.
      onLoad={() => {
        setUrlQueFalhou(null);
        onCarregou?.(capa);
      }}
      // Além de trocar o desenho, avisa a estante qual URL falhou. Nada
      // é salvo aqui; o registro apenas torna a capa elegível para a
      // recuperação que a pessoa inicia em Configurações.
      onError={() => {
        setUrlQueFalhou(capa);
        onFalha?.(capa);
      }}
    />
  );
}
