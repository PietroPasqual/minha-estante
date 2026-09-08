import { useState } from "react";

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
const classes = (...partes) => partes.filter(Boolean).join(" ");

export default function Capa({
  url,
  nome,
  className = "",
  baseClass = "cover",
  placeholderClassName = "cover-ph display",
  alt,
  onFalha,
  onCarregou,
}) {
  // ---------- o que se guarda é a URL que falhou, e não um booleano ----------
  // O componente fica preso pelo ID da obra, que não muda quando a capa
  // muda. Guardar a URL faz um endereço novo voltar a ser tentado sem
  // depender de desmontar o componente ou recarregar a página.
  const [urlQueFalhou, setUrlQueFalhou] = useState(null);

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
  if (!url || urlQueFalhou === url) {
    return (
      <span
        className={
          baseClass === "cover" && placeholderClassName === "cover-ph display"
            ? `cover cover-ph display ${className}`.trim()
            : classes(baseClass, placeholderClassName, className)
        }
        aria-hidden="true"
      >
        {((nome || "?").trim()[0] || "?").toUpperCase()}
      </span>
    );
  }

  return (
    <img
      className={
        baseClass === "cover" ? `cover ${className}`.trim() : classes(baseClass, className)
      }
      src={url}
      alt={alt !== undefined ? alt : nome ? "Capa de " + nome : ""}
      loading="lazy"
      decoding="async"
      // Uma falha de rede pode ser temporária. Quando a mesma URL volta a
      // carregar (por exemplo, depois de remontar o card), avisa a estante
      // para ela deixar de tratá-la como quebrada.
      onLoad={() => {
        setUrlQueFalhou(null);
        onCarregou?.(url);
      }}
      // Além de trocar o desenho, avisa a estante qual URL falhou. Nada
      // é salvo aqui; o registro apenas torna a capa elegível para a
      // recuperação que a pessoa inicia em Configurações.
      onError={() => {
        setUrlQueFalhou(url);
        onFalha?.(url);
      }}
    />
  );
}
